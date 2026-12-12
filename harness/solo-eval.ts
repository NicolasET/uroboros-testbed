// The solo eval (`solo` mode, uroboros 1.0.0+): what the loop buys on work of small and medium size. Each of the two sized
// ideas (`scenario/small/`, `scenario/medium/`) is run two ways, on the same fixture, with the same user and on the same
// model and effort:
// - `loop`: the plugin, invoked exactly as the `small` and `medium` modes invoke it.
// - `solo`: one session of Claude Code with no plugin and no project settings, whose whole prompt is the idea. It may ask
//   through `AskUserQuestion` (the oracle answers) or by ending its turn on a question (`solo-user.ts` answers), and it may
//   use Claude Code's own subagents, which are counted.
// Both sides are measured alike, the sides alternating run by run: the gate, the hidden tests, cost, time, questions,
// subagents, the size of the change, and what each did with the points the idea leaves open (`scenario/solo/points.json`).
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { SCENARIO_DIR, SOLO_EVAL_RUNS, SOLO_EVAL_VERSION } from './config.ts';
import { readFlow, type FlowShape } from './flow.ts';
import type { RoleProfile } from './model-profile.ts';
import { Oracle } from './oracle.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { runSession, type SessionOutcome } from './session.ts';
import { SIZED, sizedPrompt, type SizedMode } from './small-eval.ts';
import { measureChanges, type ChangeSize } from './solo-changes.ts';
import { judgeOpenPoints, type OpenPoint, type PointJudgement, type PointVerdict } from './solo-judge.ts';
import { addedProcess, conversation, exchangesSince, loadedAtStart, logLength, subagentCount, testsByName, turnTexts, type Loaded } from './solo-measure.ts';
import { SoloUser } from './solo-user.ts';
import { hiddenTestTap, parseTap, runGate, type GateResult, type HiddenTestsResult } from './verify.ts';
import { atLeast, SINGLE_FLOW_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export const SOLO_ARMS = ['loop', 'solo'] as const;
export type SoloArm = (typeof SOLO_ARMS)[number];
export const SOLO_IDEAS: readonly SizedMode[] = ['small', 'medium'];
export const SOLO_POINTS_FILE = join(SCENARIO_DIR, 'solo', 'points.json');

export interface OpenPointResult {
  id: string;
  verdict: PointVerdict;
  evidence: string;
  /** The point's hidden tests: how many passed, of how many. */
  tests: { passed: number; total: number };
}

export interface SoloRun {
  costUsd: number;
  durationMs: number;
  tokens: ModeResult['tokens'];
  /** Questions put through `AskUserQuestion`, answered by the oracle. */
  questionsAsked: number;
  /** Turns that ended waiting on the user and got a reply (the solo side only: the loop's turns are not answered). */
  turnReplies: number;
  /** Subagents dispatched, whatever their kind. */
  subagents: number;
  gate?: GateResult;
  hidden?: HiddenTestsResult;
  changes?: ChangeSize;
  /** One entry per point the idea leaves open; empty for an idea that leaves none. */
  points: OpenPointResult[];
  /** The loop side only: the size the run recorded and the roles it dispatched. */
  flow?: FlowShape;
  /** What the session had loaded when it started. */
  loaded?: Loaded;
  error?: string;
}

export interface SoloEval {
  version: number;
  ideas: Array<{ idea: SizedMode; arms: Array<{ arm: SoloArm; runs: SoloRun[] }> }>;
}

/** The points each idea leaves open, from `scenario/solo/points.json`. */
export function readOpenPoints(file = SOLO_POINTS_FILE): Record<SizedMode, OpenPoint[]> {
  const points = JSON.parse(readFileSync(file, 'utf8')) as Partial<Record<SizedMode, OpenPoint[]>>;
  return { small: points.small ?? [], medium: points.medium ?? [] };
}

/**
 * A full run measures both ideas `fullRuns` times on each side. A pilot (`--cases small`) names the ideas it wants and
 * runs each once per side: the cheapest check that a session of each kind runs and is read, kept in the run directory.
 * A pilot that names no idea of the eval is refused rather than measuring nothing.
 */
export function soloPlan(fullRuns: number, cases?: string[]): { ideas: SizedMode[]; runs: number } {
  if (!cases) return { ideas: [...SOLO_IDEAS], runs: fullRuns };
  const named = SOLO_IDEAS.filter((idea) => cases.includes(idea));
  if (!named.length) throw new Error(`--cases names no idea of the solo eval (${SOLO_IDEAS.join(', ')}): ${cases.join(', ')}`);
  return { ideas: named, runs: 1 };
}

/** Each open point with the judge's verdict and its own hidden tests; a point the judge gave no verdict on is left out. */
export function pointResults(points: OpenPoint[], judged: PointJudgement[], tests: Record<string, boolean>): OpenPointResult[] {
  return points.flatMap((point) => {
    const verdict = judged.find((j) => j.id === point.id);
    if (!verdict) return [];
    return [{ id: point.id, verdict: verdict.verdict, evidence: verdict.evidence, tests: { passed: point.tests.filter((name) => tests[name]).length, total: point.tests.length } }];
  });
}

/** The solo eval's end-to-end checks: that every planned run was measured, and that each side ran as what it is. */
/** The check that the solo side started with no process of its own: what `addedProcess` finds fails it, and so does a run whose start was not read. */
export const NOTHING_ADDED_CHECK = "no plugin but Claude Code's own and no spec-kit skill loaded in any solo run";

/**
 * Why the eval must not start, read from the fixture's own gate on a fresh workspace: a workspace that does not pass
 * it before any session (the fixture's dependencies not installed, mostly) may be repaired by a session of the loop on
 * its way and is not by the session with no plugin, and the gate and the hidden tests then measure the workspace, not the change.
 */
export function fixtureGateError(gate: GateResult): string | undefined {
  const failed = (['test', 'typecheck', 'lint'] as const).filter((script) => !gate[script]);
  if (!failed.length) return undefined;
  return `the fixture does not pass its own gate in a fresh workspace (${failed.join(', ')} failed) before any session ran. Install its dependencies with "cd fixture && npm ci" and check "npm run typecheck" and "npm run lint" there; the solo eval starts no session until that gate is green.`;
}

export function soloChecks(evaluation: SoloEval, expected: number): Record<string, boolean> {
  const of = (arm: SoloArm): SoloRun[] => evaluation.ideas.flatMap((i) => i.arms.filter((a) => a.arm === arm).flatMap((a) => a.runs));
  const all = [...of('loop'), ...of('solo')];
  return {
    'every run measured': all.length === expected,
    'no error in any run': all.every((r) => !r.error),
    'the loop recorded a size in every loop run': of('loop').every((r) => !!r.flow?.size),
    [NOTHING_ADDED_CHECK]: of('solo').every((r) => !!r.loaded && !addedProcess(r.loaded).length),
  };
}

export interface SoloRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  oracleLog: string;
  /** Pilot only: the ideas to run, once per side (`--cases small`). */
  cases?: string[];
}

interface Measured {
  run: SoloRun;
  judgeCostUsd: number;
  failures: string[];
}

/** What one session left. The change is read first: the gate and the hidden tests add files of their own. */
async function measureRun(arm: SoloArm, idea: SizedMode, workspace: string, transcriptPath: string, session: SessionOutcome, asked: { questions: number; turnReplies: number; turnErrors: string[]; logFrom: number; log: string }, points: OpenPoint[]): Promise<Measured> {
  // Measuring must never crash the eval: a failed step is recorded on its run and the next run still starts.
  const failures: string[] = [...(session.error ? [session.error] : []), ...asked.turnErrors];
  const measure = async <T>(step: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await fn();
    } catch (e) {
      failures.push(`${step}: ${String(e).slice(0, 300)}`);
      return undefined;
    }
  };
  const changes = await measure('change size', () => measureChanges(workspace));
  const gate = await measure('gate', () => runGate(workspace));
  const tap = await measure('hidden tests', () => hiddenTestTap(workspace, SIZED[idea].hiddenTests));
  const flow = arm === 'loop' ? await measure('flow', async () => readFlow(workspace, transcriptPath)) : undefined;
  const subagents = (await measure('subagents', async () => subagentCount(transcriptPath))) ?? 0;
  const loaded = await measure('loaded at start', async () => loadedAtStart(transcriptPath));
  const judged = points.length ? await measure('judge', () => judgeOpenPoints(points, conversation(exchangesSince(asked.log, asked.logFrom), turnTexts(transcriptPath)))) : undefined;
  const run: SoloRun = {
    costUsd: session.costUsd,
    durationMs: session.durationMs,
    tokens: sumTokens(session.modelUsage),
    questionsAsked: asked.questions,
    turnReplies: asked.turnReplies,
    subagents,
    gate,
    hidden: tap === undefined ? undefined : parseTap(tap),
    changes,
    points: pointResults(points, judged?.verdicts ?? [], testsByName(tap ?? '')),
    flow,
    loaded,
    error: failures.length ? failures.join(' | ') : undefined,
  };
  return { run, judgeCostUsd: judged?.costUsd ?? 0, failures };
}

/** Runs each idea on each side `SOLO_EVAL_RUNS` times (a pilot: the named ideas once per side), sequentially, and measures each run. */
export async function runSoloMode(req: SoloRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: 'solo' as const, startedAt, harnessCostUsd: 0, questionsAsked: 0 };
  if (!atLeast(req.version, SINGLE_FLOW_FROM)) {
    return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], e2e: { pass: true, checks: {} }, notApplicable: `the loop the solo eval compares with is the single flow of uroboros ${SINGLE_FLOW_FROM}` };
  }

  const plan = soloPlan(SOLO_EVAL_RUNS, req.cases);
  // Before any session, so a broken workspace costs nothing: both sides must start from a fixture that passes its gate.
  const broken = fixtureGateError(await runGate(await createWorkspace(plan.ideas[0]!)));
  if (broken) throw new Error(broken);
  const openPoints = readOpenPoints();
  // One user per idea, as in the sized modes: each knows its own idea, whichever side asks.
  const users = Object.fromEntries(
    plan.ideas.map((idea) => {
      const truth = readFileSync(join(SIZED[idea].dir, 'truth.md'), 'utf8');
      return [idea, { text: readFileSync(join(SIZED[idea].dir, 'idea.md'), 'utf8').trim(), oracle: new Oracle(truth, req.oracleLog), turns: new SoloUser(truth, req.oracleLog) }];
    }),
  );
  const evaluation: SoloEval = { version: SOLO_EVAL_VERSION, ideas: plan.ideas.map((idea) => ({ idea, arms: SOLO_ARMS.map((arm) => ({ arm, runs: [] })) })) };
  const usage: Record<string, ModelUsage>[] = [];
  const failures: string[] = [];
  let costUsd = 0;
  let durationMs = 0;
  let judgeCostUsd = 0;
  let aborted: string | undefined;

  // The sides alternate run by run, so a slower hour of the API weighs on both alike.
  runs: for (let i = 1; i <= plan.runs; i++) {
    for (const { idea, arms } of evaluation.ideas) {
      for (const { arm, runs } of arms) {
        const user = users[idea]!;
        // Named for the idea, as a sized run's workspace is: neither side reads which side it is from its path.
        const workspace = await createWorkspace(idea);
        const name = `${idea}-${arm}-${i}`;
        const dir = join(req.runDir, 'solo', name);
        mkdirSync(dir, { recursive: true });
        console.log(`[solo] ${idea} ${arm} ${i}/${plan.runs} in ${workspace}`);
        const transcriptPath = join(dir, 'transcript.jsonl');
        const askedBefore = user.oracle.asked;
        const logFrom = logLength(req.oracleLog);
        user.turns.startSession();
        // A reply that could not be written leaves the turn unanswered and is recorded on the run: the session still ends by itself.
        const turnErrors: string[] = [];
        const followUp = async (finalText: string): Promise<string | undefined> => {
          try {
            return await user.turns.reply(finalText);
          } catch (e) {
            turnErrors.push(`reply to a turn: ${String(e).slice(0, 300)}`);
            return undefined;
          }
        };
        const common = { mode: 'solo' as const, cwd: workspace, profile: req.profile, oracle: user.oracle, transcriptPath };
        const session = await runSession(
          arm === 'loop'
            ? { ...common, prompt: sizedPrompt(req.version, req.profile, user.text), pluginDir: req.pluginDir }
            : { ...common, prompt: user.text, settingSources: [], followUp },
        );
        costUsd += session.costUsd;
        durationMs += session.durationMs;
        usage.push(session.modelUsage);
        aborted = usageLimitError(session.error);
        if (aborted) break runs;
        const asked = { questions: user.oracle.asked - askedBefore, turnReplies: arm === 'solo' ? user.turns.replies : 0, turnErrors, logFrom, log: req.oracleLog };
        const measured = await measureRun(arm, idea, workspace, transcriptPath, session, asked, openPoints[idea]);
        runs.push(measured.run);
        judgeCostUsd += measured.judgeCostUsd;
        failures.push(...measured.failures.map((f) => `${name}: ${f}`));
      }
    }
  }

  const merged: Record<string, ModelUsage> = {};
  usage.forEach((u, i) => Object.entries(u).forEach(([model, mu]) => (merged[`${model}#${i}`] = mu)));
  const checks = soloChecks(evaluation, plan.runs * plan.ideas.length * SOLO_ARMS.length);
  const people = Object.values(users);
  return {
    ...base,
    durationMs,
    costUsd,
    harnessCostUsd: people.reduce((n, u) => n + u.oracle.costUsd + u.turns.costUsd, 0) + judgeCostUsd,
    questionsAsked: people.reduce((n, u) => n + u.oracle.asked, 0),
    tokens: sumTokens(merged),
    models: [...new Set(usage.flatMap((u) => Object.keys(u)))],
    e2e: { pass: Object.values(checks).every(Boolean), checks },
    soloEval: evaluation,
    error: failures.length ? failures.join(' | ') : undefined,
    aborted,
  };
}
