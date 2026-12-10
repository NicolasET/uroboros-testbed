// The models eval (`models` mode, uroboros 1.2.0+): every role's model and effort question, which the other modes skip by
// naming all four by flag. Two runs with no role flag — the medium idea interactive, the small idea under `--auto` — on
// the fixture, each with its idea's own oracle for every other question. The harness, not the oracle, answers the model
// question (model-answer.ts): per role, an answer that is neither a marked cell of the role nor its agent's frontmatter in
// the measured version, so a subagent that ran on a mark, or on its agent's own model, shows. Rows: model-questions.ts.
// From uroboros 1.4.0 the mark is the cell of the type of work the run recorded (run-work.ts), kept as data per run; from
// 1.5.0 the marks of the ladder at the level the run recorded (run-level.ts): each role's answer then stays clear of its
// mark at the level recorded when its question arrives (run-answers.ts), and a question that offers to raise a role's
// choice is answered with that answer (session.ts, raise-question.ts).
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAgentDefaults } from './agent-defaults.ts';
import { readSubagentMetas, sessionFiles } from './claude-session-files.ts';
import { MODELS_EVAL_VERSION, ROLE_MODEL_ALIAS } from './config.ts';
import type { ModelChoice } from './model-answer.ts';
import { resolveModelId, type RoleProfile } from './model-profile.ts';
import { expectedMarks, newerFamilies, readModelProtocol, ROLES, type ExpectedMarks, type ModelProtocol, type Role } from './model-protocol.ts';
import { modelQuestionChecks, runEvents, scoreModelQuestions, type ModelQuestionsScore, type ScoreContext } from './model-questions.ts';
import { Oracle, type AskedQuestion } from './oracle.ts';
import { readOrchestratorTokens, type OrchestratorTokens } from './orchestrator-tokens.ts';
import { readQuestionHook } from './question-hook.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { RunAnswers } from './run-answers.ts';
import { readLevelNow, readRunLevel, type RunLevel } from './run-level.ts';
import { readRunWork, type RunWork } from './run-work.ts';
import { runSession } from './session.ts';
import { MEDIUM_DIR, SMALL_DIR } from './small-eval.ts';
import { atLeast, EVERY_ROLE_ASKED_FROM, MARKS_BY_LEVEL_FROM, MARKS_BY_WORK_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export interface ModelsRun {
  name: 'medium' | 'small-auto';
  auto: boolean;
  workspace: string;
  durationMs: number;
  costUsd: number;
  /** Questions the oracle answered: every question but the model ones. */
  questionsAsked: number;
  /** What the harness answered for each role in this run (a role never asked: its pair at no level); from 1.5.0 it may differ by run, with the level. */
  choices?: Record<Role, ModelChoice>;
  /** The type of work the run recorded (uroboros 1.4.0+), as data: which type is right is not scored. */
  work?: RunWork;
  /** The level the run recorded (uroboros 1.5.0+), as data. */
  level?: RunLevel;
  /** From 1.5.0: what each role's questions should mark at the run's level (absent for a role when nothing is to be marked by). */
  expectedMarks?: Partial<Record<Role, ExpectedMarks>>;
  /** Absent when the run's records could not be read (`error` says why). */
  score?: ModelQuestionsScore;
  checks: Record<string, boolean>;
  orchestrator?: OrchestratorTokens;
  error?: string;
}

export interface ModelsEval {
  version: number;
  /** What the harness answers each role with no level to go by: clear of every cell it may mark (up to 1.4.x, every run's answer; from 1.5.0 each run's are in `runs`). */
  choices: Record<Role, ModelChoice>;
  /** The measured version's protocol the rows hold it to, and its agents' frontmatter the answers stay clear of. */
  protocol: ModelProtocol;
  frontmatter: Record<Role, ModelChoice>;
  /** Each family's latest model id at run start, and whether the protocol marks its rows with them. */
  currentModels: Record<string, string>;
  marksExpected: boolean;
  /** From 1.5.0: the families whose latest release is newer than the one their rungs rest on (their efforts carry no mark). */
  newerFamilies?: string[];
  runs: ModelsRun[];
}

export interface ModelsRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  oracleLog: string;
}

const RUNS: { name: ModelsRun['name']; dir: string; auto: boolean }[] = [
  { name: 'medium', dir: MEDIUM_DIR, auto: false },
  { name: 'small-auto', dir: SMALL_DIR, auto: true },
];

/** The harness's answer to each model and effort question, logged beside the oracle's exchanges. */
function presetAnswerer(runAnswers: RunAnswers, oracleLog: string) {
  return (questions: AskedQuestion[]): (string | undefined)[] => {
    const answers = runAnswers.answer(questions);
    const answered = questions.filter((_, i) => answers[i] !== undefined);
    if (answered.length) {
      const byQuestion = Object.fromEntries(questions.flatMap((q, i) => (answers[i] === undefined ? [] : [[q.question, answers[i]]])));
      appendFileSync(oracleLog, JSON.stringify({ at: new Date().toISOString(), mode: 'models', questions: answered, answers: byQuestion, answeredBy: 'harness' }) + '\n');
    }
    return answers;
  };
}

/** What each role's questions should have marked, at the level its score held them to (1.5.0+): kept with the run, for its report. */
function expectedMarksAt(protocol: ModelProtocol, score: ModelQuestionsScore | undefined, newer: readonly string[]): Partial<Record<Role, ExpectedMarks>> {
  const byRole: Partial<Record<Role, ExpectedMarks>> = {};
  for (const role of ROLES) {
    const level = score?.roles.find((r) => r.role === role)?.level ?? score?.level;
    const marks = expectedMarks(protocol, role, { ...(level !== undefined ? { level } : {}), marksExpected: newer.length === 0, newer });
    if (marks) byRole[role] = marks;
  }
  return byRole;
}

/** Reads one run's records and scores them; a record that cannot be read fails the run's checks instead of the mode. */
function scoreRun(transcriptPath: string, workspace: string, sessionId: string | undefined, ctx: ScoreContext): Pick<ModelsRun, 'score' | 'checks' | 'orchestrator'> & { error?: string } {
  try {
    const files = sessionId ? sessionFiles(workspace, sessionId) : undefined;
    const score = scoreModelQuestions(runEvents(transcriptPath), files ? readSubagentMetas(files.subagentsDir) : [], ctx);
    const checks = { "Claude Code's record of the session found": !!files, ...modelQuestionChecks(score, ctx.auto) };
    return { score, checks, ...(files ? { orchestrator: readOrchestratorTokens(files.transcript) } : {}) };
  } catch (e) {
    return { checks: { 'records read': false }, error: `reading its records: ${String(e).slice(0, 300)}` };
  }
}

export async function runModelsMode(req: ModelsRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: 'models' as const, startedAt, harnessCostUsd: 0 };
  if (!atLeast(req.version, EVERY_ROLE_ASKED_FROM)) {
    return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], questionsAsked: 0, e2e: { pass: true, checks: {} }, notApplicable: `every role is asked its model when first used only from uroboros ${EVERY_ROLE_ASKED_FROM}` };
  }

  const protocol = readModelProtocol(req.pluginDir);
  const rules = readQuestionHook(req.pluginDir);
  const frontmatter = readAgentDefaults(req.pluginDir);
  const fallback: ModelChoice = { family: ROLE_MODEL_ALIAS, effort: req.profile.effort };
  const marksByLevel = atLeast(req.version, MARKS_BY_LEVEL_FROM);
  const answersFor = (workspace: string) => new RunAnswers({ protocol, frontmatter, fallback, rules, levelNow: () => (marksByLevel ? readLevelNow(workspace) : undefined) });
  // With no level to go by: clear of every cell a role may mark.
  const choices = new RunAnswers({ protocol, frontmatter, fallback, rules, levelNow: () => undefined }).pairs();
  const marksByWork = atLeast(req.version, MARKS_BY_WORK_FROM);
  const currentModels: Record<string, string> = { [ROLE_MODEL_ALIAS]: req.profile.modelId };
  for (const family of Object.keys(protocol.measuredReleases)) currentModels[family] ??= await resolveModelId(family);
  const newer = newerFamilies(protocol, currentModels);
  const expected = newer.length === 0;
  const runs: ModelsRun[] = [];
  const usage: Parameters<typeof sumTokens>[0][] = [];
  let harnessCostUsd = 0;
  let aborted: string | undefined;

  for (const spec of RUNS) {
    const idea = readFileSync(join(spec.dir, 'idea.md'), 'utf8').trim();
    const oracle = new Oracle(readFileSync(join(spec.dir, 'truth.md'), 'utf8'), req.oracleLog);
    const workspace = await createWorkspace('models');
    const dir = join(req.runDir, 'models', spec.name);
    mkdirSync(dir, { recursive: true });
    const transcriptPath = join(dir, 'transcript.jsonl');
    const runAnswers = answersFor(workspace);
    console.log(`[models/${spec.name}] running in ${workspace}`);
    const session = await runSession({
      mode: 'models',
      cwd: workspace,
      prompt: `/uroboros:run ${spec.auto ? '--auto ' : ''}${idea}`,
      pluginDir: req.pluginDir,
      profile: req.profile,
      oracle,
      transcriptPath,
      presetAnswers: presetAnswerer(runAnswers, req.oracleLog),
      roleChoices: () => runAnswers.current(),
    });
    usage.push(session.modelUsage);
    harnessCostUsd += oracle.costUsd;
    aborted = usageLimitError(session.error);
    const work = marksByWork ? readRunWork(workspace) : undefined;
    const level = marksByLevel ? readRunLevel(workspace) : undefined;
    const runChoices = runAnswers.pairs();
    const ctx: ScoreContext = {
      protocol, choices: runChoices, fallback, rules, auto: spec.auto, marksExpected: expected, marksByWork,
      ...(work ? { work: work.type } : {}),
      ...(marksByLevel ? { marksByLevel, newer, ...(level ? { level: level.level } : {}) } : {}),
    };
    const scored = scoreRun(transcriptPath, workspace, session.sessionId, ctx);
    const marks = marksByLevel ? expectedMarksAt(protocol, scored.score, newer) : undefined;
    const checks = { 'session ended without error': !session.error, ...scored.checks };
    const errors = [session.error, scored.error].filter(Boolean);
    runs.push({
      name: spec.name,
      auto: spec.auto,
      workspace,
      durationMs: session.durationMs,
      costUsd: session.costUsd,
      questionsAsked: oracle.asked,
      choices: runChoices,
      ...(work ? { work } : {}),
      ...(level ? { level } : {}),
      ...(marks ? { expectedMarks: marks } : {}),
      ...(scored.score ? { score: scored.score } : {}),
      checks: Object.fromEntries(Object.entries(checks).map(([k, ok]) => [`${spec.name}: ${k}`, ok])),
      ...(scored.orchestrator ? { orchestrator: scored.orchestrator } : {}),
      ...(errors.length ? { error: errors.join(' | ') } : {}),
    });
    if (aborted) break;
  }

  const checks = Object.assign({}, ...runs.map((r) => r.checks)) as Record<string, boolean>;
  const errors = runs.filter((r) => r.error).map((r) => `${r.name}: ${r.error}`);
  return {
    ...base,
    harnessCostUsd,
    durationMs: runs.reduce((n, r) => n + r.durationMs, 0),
    costUsd: runs.reduce((n, r) => n + r.costUsd, 0),
    tokens: usage.map(sumTokens).reduce((a, b) => ({ input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheCreation: a.cacheCreation + b.cacheCreation }), sumTokens({})),
    models: [...new Set(usage.flatMap((u) => Object.keys(u)))],
    questionsAsked: runs.reduce((n, r) => n + r.questionsAsked, 0),
    e2e: { pass: !aborted && Object.values(checks).every(Boolean), checks },
    modelsEval: { version: MODELS_EVAL_VERSION, choices, protocol, frontmatter, currentModels, marksExpected: expected, ...(marksByLevel ? { newerFamilies: newer } : {}), runs },
    ...(aborted ? { aborted } : {}),
    ...(errors.length ? { error: errors.join(' | ') } : {}),
  };
}
