import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { query, type ModelUsage, type Options, type SettingSource } from '@anthropic-ai/claude-agent-sdk';
import { IDLE_CLOSE_MS, ROOT, SESSION_TIMEOUT_MS, WORKSPACES_ROOT, type Mode } from './config.ts';
import type { RoleProfile } from './model-profile.ts';
import type { AskedQuestion, Oracle } from './oracle.ts';
import { readQuestionHook, type QuestionRules } from './question-hook.ts';
import { redact } from './redact.ts';
import { raiseAnswers, roleChoicesFromFlags } from './raise-question.ts';
import { sessionTmp, tempEnv } from './run-temp.ts';
import { asSessionUser, giveTo, sessionUser } from './session-user.ts';
import { killsHarness, outsidePath, type Fence } from './sandbox.ts';
import { heldBackTexts } from './held-back.ts';
import { userTurns } from './user-turns.ts';

export interface SessionOutcome {
  costUsd: number;
  durationMs: number;
  modelUsage: Record<string, ModelUsage>;
  /** Text of the last result — the Loop Report, or the compat report. */
  finalText: string;
  /** The message each Stop hook sent back, oldest first: a run whose closing record needs a fix reports before the fix. */
  heldBack?: string[];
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
  /** The uroboros checkout the session loads as a plugin. Without it no plugin loads (the solo eval's session of Claude Code alone). */
  pluginDir?: string;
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
  /** The settings the session loads from disk. Without it, project settings only: the workspace's spec-kit skills. */
  settingSources?: SettingSource[];
  /**
   * What the user says when a turn ends with no subagent left running: called with the turn's last text, it returns the
   * user's next message, or undefined when the user has nothing to say and the session may end (the solo eval: a
   * session with no plugin may end a turn on a question written in its text, which no tool call carries to the oracle).
   */
  followUp?: (finalText: string) => Promise<string | undefined>;
  /** Hooks of the harness itself, which the session neither sees nor hears from (the matrix's copy of the first build). */
  hooks?: Options['hooks'];
}

/** The measured hook's rules, or none when no plugin loads or it has no question hook to read. */
function hookRules(pluginDir: string | undefined): QuestionRules | undefined {
  if (!pluginDir || !existsSync(join(pluginDir, 'hooks', 'no-recommended.js'))) return undefined;
  return readQuestionHook(pluginDir);
}

/**
 * The answers the harness gives itself, one per question, undefined for each the oracle answers: the request's own
 * (`presetAnswers`), then, for a question that offers to raise a role's choice, the pair the prompt's flags gave it — so a
 * run keeps the models it is measured on.
 */
function harnessAnswers(req: SessionRequest, rules: QuestionRules | undefined, questions: AskedQuestion[]): (string | undefined)[] {
  const preset = req.presetAnswers?.(questions) ?? [];
  const raised = rules ? raiseAnswers(questions, roleChoicesFromFlags(req.prompt), rules) : [];
  const logged = questions.filter((_, i) => preset[i] === undefined && raised[i] !== undefined);
  if (logged.length) {
    req.oracle.logHarnessAnswers(req.mode, logged, Object.fromEntries(logged.map((q) => [q.question, raised[questions.indexOf(q)]!])));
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

  const turns = userTurns(req.prompt);
  const closeInput = (): void => turns.close();
  const held = heldBackTexts();
  let liveTasks = 0;
  let idleTimer: NodeJS.Timeout | undefined;
  // The session's own temporary directory, so a command that needs one never reaches what other sessions left there.
  const tmp = req.tmpDir ?? sessionTmp(req.cwd);
  mkdirSync(tmp, { recursive: true });
  const fence: Fence = { allowed: [req.cwd, ...(req.pluginDir ? [req.pluginDir] : []), tmp, ...(req.extraAllowed ?? [])], sensitive: [ROOT, WORKSPACES_ROOT, homedir()], cwd: req.cwd };
  const rules = hookRules(req.pluginDir);
  const user = sessionUser();
  await giveTo(user, [req.cwd, tmp]);

  try {
    for await (const m of query({
      prompt: turns.input(),
      options: {
        cwd: req.cwd,
        ...asSessionUser(user),
        ...(req.pluginDir ? { plugins: [{ type: 'local' as const, path: req.pluginDir }] } : {}),
        model: req.profile.alias,
        effort: req.profile.effort,
        // Project settings only: the workspace's spec-kit skills load; nothing from this machine's user
        // settings, hooks, CLAUDE.md or MCP servers does (the workspace root is checked by workspace.ts).
        // The solo eval's plugin-free session loads none, so those skills do not give it a process of its own.
        settingSources: req.settingSources ?? ['project'],
        // Not bypassPermissions: that mode approves calls before canUseTool runs, and the oracle lives
        // in canUseTool. Every other tool is approved there instead.
        permissionMode: 'default',
        ...(req.hooks ? { hooks: req.hooks } : {}),
        abortController,
        // The model a session runs a command with can read this environment: `redact` keeps the credential out of what is written.
        env: { ...process.env, ...tempEnv(tmp) },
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
          const preset = harnessAnswers(req, rules, questions);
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
      appendFileSync(req.transcriptPath, redact(JSON.stringify(m)) + '\n');
      const sentBack = held.read(m);
      if (sentBack !== undefined) (outcome.heldBack ??= []).push(sentBack);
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
        if (liveTasks === 0) {
          // The user answers a turn that ended on a question; with nothing to answer, the quiet period starts.
          let next: string | undefined;
          if (req.followUp && m.subtype === 'success') {
            // No quiet period runs while the user reads the turn, nor once they answer it.
            clearTimeout(idleTimer);
            idleTimer = undefined;
            next = await req.followUp(m.result);
          }
          if (next !== undefined) turns.send(next);
          else idleTimer = setTimeout(closeInput, IDLE_CLOSE_MS);
        }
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
