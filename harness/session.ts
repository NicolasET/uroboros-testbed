import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { query, type ModelUsage, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { IDLE_CLOSE_MS, ROOT, SESSION_TIMEOUT_MS, WORKSPACES_ROOT, type Mode } from './config.ts';
import type { ModelChoice } from './model-answer.ts';
import type { RoleProfile } from './model-profile.ts';
import type { Role } from './model-protocol.ts';
import type { AskedQuestion, Oracle } from './oracle.ts';
import { readQuestionHook, type QuestionRules } from './question-hook.ts';
import { raiseAnswers, roleChoicesFromFlags } from './raise-question.ts';
import { killsHarness, outsidePath, type Fence } from './sandbox.ts';

export interface SessionOutcome {
  costUsd: number;
  durationMs: number;
  modelUsage: Record<string, ModelUsage>;
  /** Text of the last result — the Loop Report, or the compat report. */
  finalText: string;
  error?: string;
  /** The session was cut on purpose by `stopWhen`, as a crash would cut it: no error is recorded. */
  stopped?: boolean;
  /** Claude Code's id for the session, which names its own record on disk (claude-session-files.ts). */
  sessionId?: string;
}

export interface SessionRequest {
  mode: Mode;
  cwd: string;
  prompt: string;
  pluginDir: string;
  profile: RoleProfile;
  oracle: Oracle;
  transcriptPath: string;
  /** Kills the session, subagents included, the moment a message makes this true (the resume eval). */
  stopWhen?: (message: unknown) => boolean;
  /** More directories the session may read and write, beside its workspace (the parts eval: a part reads the main checkout). */
  extraAllowed?: string[];
  /** The session's temporary directory, when `<cwd>-tmp` would land inside another session's workspace. */
  tmpDir?: string;
  /** A shorter wall-clock guard than `SESSION_TIMEOUT_MS`. */
  timeoutMs?: number;
  /**
   * Answers the harness gives itself, before the oracle: one per question of an `AskUserQuestion` call, undefined for
   * each question the oracle answers (the models eval: the model and effort question).
   */
  presetAnswers?: (questions: AskedQuestion[]) => (string | undefined)[];
  /**
   * Each role's current model and effort, for the question that offers to raise a role's choice (uroboros 1.5.0+), which
   * the harness answers with the current pair, read when the question arrives (the models eval gives each role its pair
   * when it answers the role's model question). Without it, the role flags of the prompt (`--reviewer=opus:medium`).
   */
  roleChoices?: () => Partial<Record<Role, ModelChoice>>;
}

/** The measured hook's rules, or none when the plugin has no question hook to read. */
function hookRules(pluginDir: string): QuestionRules | undefined {
  try {
    return readQuestionHook(pluginDir);
  } catch {
    return undefined;
  }
}

/**
 * The answers the harness gives itself, one per question, undefined for each the oracle answers: the request's own
 * (`presetAnswers`), then the current pair for a question that offers to raise a role's choice — logged as one.
 */
function harnessAnswers(req: SessionRequest, rules: QuestionRules | undefined, choices: Partial<Record<Role, ModelChoice>>, questions: AskedQuestion[]): (string | undefined)[] {
  const preset = req.presetAnswers?.(questions) ?? [];
  const raised = rules ? raiseAnswers(questions, choices, rules) : [];
  const raisedHere = questions.flatMap((q, i) => (preset[i] === undefined && raised[i] !== undefined ? [{ q, answer: raised[i]! }] : []));
  if (raisedHere.length) {
    req.oracle.logHarnessAnswers(req.mode, raisedHere.map((r) => r.q), Object.fromEntries(raisedHere.map((r) => [r.q.question, r.answer])), 'raise');
    console.log(`[${req.mode}] a question offered to raise a role's choice: answered with the current pair`);
  }
  return questions.map((_, i) => preset[i] ?? raised[i]);
}

/**
 * Runs one uroboros invocation to its real end. Subagents run in the background, so a session yields a
 * result each time a turn ends and starts a new turn when a subagent reports. The input stays open until a
 * result arrives with no background task left and the session stays quiet for `IDLE_CLOSE_MS`: a closed input
 * makes every later permission request fail, and a finished subagent's report can arrive in a turn of its own
 * after such a result, with the orchestrator's next turn after it.
 */
export async function runSession(req: SessionRequest): Promise<SessionOutcome> {
  const started = Date.now();
  const abortController = new AbortController();
  const timeoutMs = req.timeoutMs ?? SESSION_TIMEOUT_MS;
  const timer = setTimeout(() => abortController.abort(), timeoutMs);
  const outcome: SessionOutcome = { costUsd: 0, durationMs: 0, modelUsage: {}, finalText: '' };

  let closeInput!: () => void;
  const inputClosed = new Promise<void>((resolve) => (closeInput = resolve));
  async function* input(): AsyncGenerator<SDKUserMessage> {
    yield { type: 'user', message: { role: 'user', content: req.prompt }, parent_tool_use_id: null, session_id: '' };
    await inputClosed;
  }
  let liveTasks = 0;
  let idleTimer: NodeJS.Timeout | undefined;
  // The session's own temporary directory, so a command that needs one never reaches what other sessions left there.
  const tmp = req.tmpDir ?? `${req.cwd}-tmp`;
  mkdirSync(tmp, { recursive: true });
  const fence: Fence = { allowed: [req.cwd, req.pluginDir, tmp, ...(req.extraAllowed ?? [])], sensitive: [ROOT, WORKSPACES_ROOT, homedir()], cwd: req.cwd };
  const rules = hookRules(req.pluginDir);
  const flagged = roleChoicesFromFlags(req.prompt);
  const choices = (): Partial<Record<Role, ModelChoice>> => ({ ...flagged, ...req.roleChoices?.() });

  try {
    for await (const m of query({
      prompt: input(),
      options: {
        cwd: req.cwd,
        plugins: [{ type: 'local', path: req.pluginDir }],
        model: req.profile.alias,
        effort: req.profile.effort,
        // Project settings only: the workspace's spec-kit skills load; nothing from this machine's user
        // settings, hooks, CLAUDE.md or MCP servers does (the workspace root is checked by workspace.ts).
        settingSources: ['project'],
        // Not bypassPermissions: that mode approves calls before canUseTool runs, and the oracle lives
        // in canUseTool. Every other tool is approved there instead.
        permissionMode: 'default',
        abortController,
        env: { ...process.env, TMP: tmp, TEMP: tmp, TMPDIR: tmp },
        // Reads inside the workspace need no permission; everything else comes here, subagents' calls included.
        canUseTool: async (toolName, toolInput, { blockedPath }) => {
          const outside = outsidePath(toolName, toolInput, fence, blockedPath);
          if (outside) {
            console.log(`[${req.mode}] denied ${toolName} outside the workspace: ${outside}`);
            return { behavior: 'deny', message: `${outside} is outside this project. Work only inside ${req.cwd}.` };
          }
          if (killsHarness(toolName, toolInput)) {
            console.log(`[${req.mode}] denied ${toolName} killing processes by name`);
            return { behavior: 'deny', message: 'Killing processes by name also kills other programs on this machine. Stop only what you started, by its PID, port or job.' };
          }
          if (toolName !== 'AskUserQuestion') return { behavior: 'allow', updatedInput: toolInput };
          const questions = (toolInput as { questions: AskedQuestion[] }).questions;
          const preset = harnessAnswers(req, rules, choices(), questions);
          const rest = questions.filter((_, i) => preset[i] === undefined);
          const answers = rest.length ? await req.oracle.answer(req.mode, rest) : {};
          questions.forEach((q, i) => {
            const fixed = preset[i];
            if (fixed !== undefined) answers[q.question] = fixed;
          });
          return { behavior: 'allow', updatedInput: { questions, answers } };
        },
      },
    })) {
      appendFileSync(req.transcriptPath, JSON.stringify(m) + '\n');
      if (m.type === 'system' && m.subtype === 'init') outcome.sessionId = m.session_id;
      if (req.stopWhen?.(m)) {
        outcome.stopped = true;
        abortController.abort();
        break;
      }
      // A turn's own messages mean the session is not over: a pending close waits for the next idle result.
      // Anything else (a task summary, a status line) only restarts the quiet period.
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = m.type === 'assistant' || m.type === 'user' ? undefined : setTimeout(closeInput, IDLE_CLOSE_MS);
      }
      // Tasks reaching zero is not the end: the SDK then opens a turn to deliver the subagent's report.
      if (m.type === 'system' && m.subtype === 'background_tasks_changed') liveTasks = m.tasks.filter((t) => !t.ambient).length;
      if (m.type === 'result') {
        // Each result carries the running total: keep the latest, never sum.
        outcome.costUsd = m.total_cost_usd;
        outcome.modelUsage = m.modelUsage ?? {};
        if (m.subtype === 'success') {
          outcome.finalText = m.result;
          outcome.error = undefined;
        } else {
          outcome.error = m.subtype;
        }
        if (liveTasks === 0) idleTimer = setTimeout(closeInput, IDLE_CLOSE_MS);
      }
    }
  } catch (e) {
    if (!outcome.stopped) outcome.error = abortController.signal.aborted ? `timeout after ${timeoutMs} ms` : String(e);
  } finally {
    clearTimeout(idleTimer);
    closeInput();
    clearTimeout(timer);
    outcome.durationMs = Date.now() - started;
  }
  return outcome;
}
