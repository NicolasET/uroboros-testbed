// The implement eval (`implement` mode): uroboros's implement phase alone. Each session resumes a run whose analyze has
// just closed, on a fixed feature (`scenario/implement/`) whose three user stories share no file — the case in which
// uroboros 0.25.0, under `--parallel=N`, runs one implementer per story at the same time (its implement protocol, "Waves").
// It measures what the pipeline modes cannot show, since their `tasks.md` puts every story's tests in one file: how long
// implement takes from the first implementer to the session's end, what the session costs, and how many implementers ran
// at once. From 0.25.0 the plugin is measured twice: as it runs by default, and with `--parallel=3`, one implementer per story.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { everyTaskChecked } from './checks.ts';
import { readGroupDispatches } from './group-dispatches.ts';
import { IMPLEMENT_EVAL_RUNS, IMPLEMENT_EVAL_VERSION, SCENARIO_DIR, type Mode } from './config.ts';
import { execOrThrow } from './exec.ts';
import { implementPlan } from './implement-pilot.ts';
import { readImplementerTimeline, summarizeImplementers, type ImplementerSummary } from './implementers.ts';
import { modelFlags, type RoleProfile } from './model-profile.ts';
import { Oracle } from './oracle.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { markerFields } from './run-marker.ts';
import { runSession, type SessionOutcome } from './session.ts';
import { classifiedState, type StateClassification } from './state-classification.ts';
import { runGate, runHiddenTestFile, type HiddenTestsResult } from './verify.ts';
import { atLeast, MARKS_BY_LEVEL_FROM, SINGLE_FLOW_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export const IMPLEMENT_DIR = join(SCENARIO_DIR, 'implement');
export const FEATURE = '001-order-lifecycle';
const FEATURE_PATH = join('specs', FEATURE);
/** From uroboros 1.0.0 the fixed feature is a goal.md with a reviewed plan of four groups, and the run is resumed at its build rounds. */
export const goalForm = (version: string): boolean => atLeast(version, SINGLE_FLOW_FROM);
export const GOAL_FEATURE = 'order-lifecycle';
export const featurePath = (version: string): string => (goalForm(version) ? join('.uroboros', GOAL_FEATURE) : FEATURE_PATH);
/** The session the marker names: one that no longer exists, so the resume takes the run over. */
export const EARLIER_SESSION = '5b0f2c1e-8d4a-4c7e-9a3b-2f6d1e7c4a90';
const HIDDEN_TESTS = join(IMPLEMENT_DIR, 'hidden-tests', 'orders.acceptance.test.ts');
/** The fixed state file has the shape a 0.24.0 run leaves after analyze. */
export const FIRST_VERSION = '0.24.0';
/** From this version `--parallel=N` (N ≥ 2) runs one implementer per user story that shares no file with another (Waves). */
export const PARALLEL_FROM = '0.25.0';
/** The cap the parallel variant passes: the fixed feature has three independent user stories. */
const PARALLEL_CAP = 3;
/** The type of work the maintainer fixed for the orders feature (uroboros 1.5.0+): a feature, at level 3 as large. */
const ORDERS_WORK = 'WORK: feature — no signal of the list (set by the run; confirmed at the shared-understanding check)';
/** The plan's groups (`- G<n> — ` lines of its Work order): a very large run dispatches one implementer per group. */
export const planGroups = (plan: string): number => plan.split(/\r?\n/).filter((line) => /^- G\d+ — /.test(line)).length;

export interface ImplementVariant {
  /** `single`: before 0.25.0, the one way implement runs; `default`: the plugin with no flag; `parallel=<N>`: with `--parallel=N`. */
  name: string;
  /** The flags the variant adds to the resume. */
  flags: string[];
  /** A size the user gave in the state file the run resumes (`very-large`, uroboros 1.5.0+: the group-by-group route). */
  userSize?: 'very large';
}

export interface ImplementRun extends ImplementerSummary {
  costUsd: number;
  durationMs: number;
  tokens: ModeResult['tokens'];
  questionsAsked: number;
  gateGreen: boolean;
  everyTaskChecked: boolean;
  hidden: HiddenTestsResult;
  /** The `### Waves` section the run wrote in `loop-state.md` (0.25.0+); undefined when it wrote none. */
  waves?: string;
  /** A run of a variant with a size the user gave: the implementer dispatches whose prompt carries a `GROUP:` line. */
  groupDispatches?: number;
  error?: string;
}

export interface ImplementEval {
  version: number;
  variants: Array<ImplementVariant & { runs: ImplementRun[] }>;
}

/**
 * Before 0.25.0 implement has one implementer and no `--parallel`; from it, the default and `--parallel=3`; from 1.5.0
 * also `very-large`, the default on a state file whose size the user gave as very large — its first round group by group.
 */
export function variantsFor(version: string): ImplementVariant[] {
  if (!atLeast(version, PARALLEL_FROM)) return [{ name: 'single', flags: [] }];
  return [
    { name: 'default', flags: [] },
    { name: `parallel=${PARALLEL_CAP}`, flags: [`--parallel=${PARALLEL_CAP}`] },
    ...(atLeast(version, MARKS_BY_LEVEL_FROM) ? [{ name: 'very-large', flags: [], userSize: 'very large' as const }] : []),
  ];
}

/** The type of work, and a size the user gave, that a variant's state file records. */
export const classificationOf = (workLine: string, variant?: ImplementVariant): StateClassification => ({
  work: /^WORK: hard\b/.test(workLine) ? 'hard' : 'feature',
  workLine,
  ...(variant?.userSize ? { userSize: variant.userSize } : {}),
});

/** The resume: no idea, the role model flags (so no model question), and the variant's flags. */
export function promptFor(version: string, profile: RoleProfile, variant: ImplementVariant, implementer: RoleProfile = profile): string {
  return ['/uroboros:run', modelFlags(version, profile, implementer), ...variant.flags].join(' ');
}

/**
 * The state file of a run whose implementer is a variant: its `Implementer` line names that model and effort, so the
 * resume finds the choice its flag gives already recorded. The fixed template is left as it is.
 */
export function withImplementer(state: string, implementer: RoleProfile): string {
  const line = /^- Implementer: .*$/m;
  if (!line.test(state)) throw new Error('the state file records no implementer choice to replace');
  return state.replace(line, `- Implementer: ${implementer.alias} / ${implementer.effort} (user-given via flag) → ${implementer.modelId}.`);
}

/** The state file as the resumed run finds it: the template filled, and a variant's implementer recorded. */
export function recordedState(template: string, values: { UROBOROS_VERSION: string } & Record<string, string>, profile: RoleProfile, implementer: RoleProfile): string {
  const state = fillState(template, { ...values, FLAGS: modelFlags(values.UROBOROS_VERSION, profile, implementer), ALIAS: profile.alias, EFFORT: profile.effort, MODEL_ID: profile.modelId });
  return implementer === profile ? state : withImplementer(state, implementer);
}

/** Fills every `{{KEY}}` of the state file's template; a placeholder with no value is an error. */
export function fillState(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (placeholder, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`no value for ${placeholder}`);
    return value;
  });
}

/**
 * The fixture committed on `main`, then the feature branch with the artifacts, the state file, `.specify/feature.json`
 * and the run's marker left uncommitted, as a run interrupted after analyze leaves them. The state file records the
 * measured version and the role model, so the resume sees neither a version change nor a model to ask about.
 */
export async function prepareWorkspace(version: string, profile: RoleProfile, implementer: RoleProfile = profile, variant?: ImplementVariant): Promise<string> {
  if (goalForm(version)) return prepareGoalWorkspace(version, profile, implementer, variant);
  const workspace = await createWorkspace('implement');
  const base = await execOrThrow('git', ['rev-parse', 'HEAD'], workspace);
  await execOrThrow('git', ['checkout', '--quiet', '-b', FEATURE], workspace);
  const feature = join(workspace, FEATURE_PATH);
  cpSync(join(IMPLEMENT_DIR, 'feature'), feature, { recursive: true });
  const state = recordedState(readFileSync(join(feature, 'loop-state.md'), 'utf8'), { BASE_SHA: base, UROBOROS_VERSION: version }, profile, implementer);
  writeFileSync(join(feature, 'loop-state.md'), state);
  writeFileSync(join(workspace, '.specify', 'feature.json'), `${JSON.stringify({ feature_directory: `specs/${FEATURE}` }, null, 2)}\n`);
  const marker = { mode: 'sdd', feature: FEATURE, dir: `specs/${FEATURE}`, state_file: `specs/${FEATURE}/loop-state.md`, session_id: /^SESSION: (\S+)$/m.exec(state)?.[1], status: 'active' };
  mkdirSync(join(workspace, '.uroboros'), { recursive: true });
  writeFileSync(join(workspace, '.uroboros', 'active-run.json'), `${JSON.stringify(marker)}\n`);
  return workspace;
}

/**
 * The same for uroboros 1.0.0+: the fixture committed on `main`, then the feature branch with goal.md, the reviewed plan and the
 * state file left uncommitted under `.uroboros/`, what the user typed inside `.git`, and the marker of a session that is gone —
 * a large run interrupted once its plan was CLEAN, before the first implementer. From 1.5.0 the state file also records
 * the type of work and the level, and the `very-large` variant records the size as the user's.
 */
async function prepareGoalWorkspace(version: string, profile: RoleProfile, implementer: RoleProfile, variant?: ImplementVariant): Promise<string> {
  const workspace = await createWorkspace('implement');
  const base = await execOrThrow('git', ['rev-parse', 'HEAD'], workspace);
  await execOrThrow('git', ['checkout', '--quiet', '-b', `goal/${GOAL_FEATURE}`], workspace);
  const source = join(IMPLEMENT_DIR, 'feature-goal');
  const feature = join(workspace, featurePath(version));
  cpSync(source, feature, { recursive: true, filter: (path) => !path.endsWith('private-record.md') });
  const common = resolve(workspace, (await execOrThrow('git', ['rev-parse', '--git-common-dir'], workspace)).trim());
  const privateRecord = join(common, 'uroboros', 'private', `${GOAL_FEATURE}.md`);
  mkdirSync(dirname(privateRecord), { recursive: true });
  cpSync(join(source, 'private-record.md'), privateRecord);
  const values = { BASE_SHA: base, UROBOROS_VERSION: version, PRIVATE_RECORD: privateRecord.replace(/\\/g, '/') };
  const state = recordedState(readFileSync(join(feature, 'loop-state.md'), 'utf8'), values, profile, implementer);
  writeFileSync(join(feature, 'loop-state.md'), classifiedState(state, version, classificationOf(ORDERS_WORK, variant)));
  const dir = `.uroboros/${GOAL_FEATURE}`;
  const marker = { mode: 'goal', feature: GOAL_FEATURE, dir, state_file: `${dir}/loop-state.md`, session_id: EARLIER_SESSION, status: 'active', rounds_used: 0, relaunches: 0, rounds_max: 3 };
  writeFileSync(join(workspace, '.uroboros', 'active-run.json'), `${JSON.stringify(marker)}\n`);
  return workspace;
}

/** Whether the run's marker closed as complete, read as the version's hooks read it. */
export function markerComplete(workspace: string, version: string): boolean {
  return markerFields(workspace, version)?.status === 'complete';
}

/** The body of a state file's `### Waves` section, up to the next heading; undefined when there is none. */
export function wavesSection(state: string): string | undefined {
  const lines = state.split(/\r?\n/);
  const start = lines.findIndex((line) => /^#{2,4} Waves\s*$/.test(line));
  if (start < 0) return undefined;
  const end = lines.findIndex((line, i) => i > start && /^#{1,4} /.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

const readIfThere = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');

/** What one session left: the gate, the tasks, the hidden tests (copied in after the gate ran) and the implementers' timeline. */
async function measureRun(suite: ImplementSuite, workspace: string, transcriptPath: string, session: SessionOutcome, questionsAsked: number, version: string, variant: ImplementVariant): Promise<ImplementRun> {
  const feature = join(workspace, suite.featurePath(version));
  const gate = await runGate(workspace);
  return {
    ...summarizeImplementers(readImplementerTimeline(transcriptPath)),
    costUsd: session.costUsd,
    durationMs: session.durationMs,
    tokens: sumTokens(session.modelUsage),
    questionsAsked,
    gateGreen: gate.test && gate.typecheck && gate.lint,
    // From 1.0.0 there is no task list: the run is whole when its marker closed as complete.
    everyTaskChecked: goalForm(version) ? markerComplete(workspace, version) : everyTaskChecked(readIfThere(join(feature, 'tasks.md'))),
    hidden: await runHiddenTestFile(workspace, suite.hiddenTests),
    waves: wavesSection(readIfThere(join(feature, 'loop-state.md'))),
    ...(variant.userSize ? { groupDispatches: readGroupDispatches(transcriptPath) } : {}),
    error: session.error,
  };
}

export interface ImplementModeRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  /** A variant's implementer; without it the implementer runs on the role model. */
  implementer?: RoleProfile;
  /** The run's oracle log: this mode's oracle answers from its own truth file and logs there. */
  oracleLog: string;
  /** Pilot only: the variants to run, once each (`--cases default`). */
  cases?: string[];
}

/**
 * One implement eval: its mode, version, the truth its oracle answers from, its variants, the workspace a run resumes,
 * where the feature sits and the hidden tests run after it.
 */
export interface ImplementSuite {
  mode: Mode;
  evalVersion: number;
  /** Why the eval does not apply to this uroboros version, or undefined when it does. */
  notApplicable(version: string): string | undefined;
  truth: string;
  variants(version: string): ImplementVariant[];
  prepare(version: string, profile: RoleProfile, implementer?: RoleProfile, variant?: ImplementVariant): Promise<string>;
  featurePath(version: string): string;
  hiddenTests: string;
  /** How many groups the plan the run resumes has: a very large run dispatches one implementer per group. */
  planGroups?: number;
}

/** The implement eval on the order-lifecycle feature (`implement` mode). */
export const ORDER_IMPLEMENT: ImplementSuite = {
  mode: 'implement',
  evalVersion: IMPLEMENT_EVAL_VERSION,
  notApplicable: (version) => (atLeast(version, FIRST_VERSION) ? undefined : `the implement eval's state file has the shape of uroboros ${FIRST_VERSION}`),
  truth: join(IMPLEMENT_DIR, 'truth.md'),
  variants: variantsFor,
  prepare: prepareWorkspace,
  featurePath,
  hiddenTests: HIDDEN_TESTS,
  planGroups: planGroups(readFileSync(join(IMPLEMENT_DIR, 'feature-goal', 'plan.md'), 'utf8')),
};

/** Runs the `implement` mode. */
export const runImplementMode = (req: ImplementModeRequest): Promise<ModeResult> => runImplementEval(ORDER_IMPLEMENT, req);

/**
 * The implement eval's end-to-end checks over its measured runs, `expected` of them planned. A run of a variant with a
 * size the user gave as very large (1.5.0+) also builds group by group: at least one `GROUP:` dispatch per plan group.
 */
export function implementChecks(runs: ImplementRun[], expected: number, version: string, groups = ORDER_IMPLEMENT.planGroups ?? 0): Record<string, boolean> {
  const grouped = runs.filter((r) => r.groupDispatches !== undefined);
  return {
    'every run measured': runs.length === expected,
    'an implementer ran in every run': runs.every((r) => r.dispatches > 0),
    'gate green in every run': runs.every((r) => r.gateGreen),
    [goalForm(version) ? 'the marker closed as complete in every run' : 'every task checked in every run']: runs.every((r) => r.everyTaskChecked),
    'no session error': runs.every((r) => !r.error),
    ...(grouped.length ? { [`a very large run dispatches an implementer per group (${groups}, \`GROUP:\`)`]: grouped.every((r) => r.groupDispatches! >= groups) } : {}),
  };
}

/** Runs every variant of an implement eval `IMPLEMENT_EVAL_RUNS` times (a pilot: the named variants once), sequentially, and measures each run. */
export async function runImplementEval(suite: ImplementSuite, req: ImplementModeRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: suite.mode, startedAt, harnessCostUsd: 0, questionsAsked: 0 };
  const notApplicable = suite.notApplicable(req.version);
  if (notApplicable) return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], e2e: { pass: true, checks: {} }, notApplicable };

  const oracle = new Oracle(readFileSync(suite.truth, 'utf8'), req.oracleLog);
  const plan = implementPlan(suite.variants(req.version), IMPLEMENT_EVAL_RUNS, req.cases);
  const evaluation: ImplementEval = { version: suite.evalVersion, variants: plan.variants.map((v) => ({ ...v, runs: [] })) };
  const usage: Record<string, ModelUsage>[] = [];
  const failures: string[] = [];
  let costUsd = 0;
  let durationMs = 0;
  let aborted: string | undefined;

  // The variants alternate run by run, so a slower hour of the API weighs on each of them alike.
  for (let i = 1; i <= plan.runs && !aborted; i++) {
    for (const variant of evaluation.variants) {
      const workspace = await suite.prepare(req.version, req.profile, req.implementer, variant);
      const dir = join(req.runDir, suite.mode, `${variant.name}-${i}`);
      mkdirSync(dir, { recursive: true });
      console.log(`[${suite.mode}] ${variant.name} ${i}/${plan.runs} in ${workspace}`);
      const askedBefore = oracle.asked;
      const transcriptPath = join(dir, 'transcript.jsonl');
      const session = await runSession({ mode: suite.mode, cwd: workspace, prompt: promptFor(req.version, req.profile, variant, req.implementer), pluginDir: req.pluginDir, profile: req.profile, oracle, transcriptPath });
      costUsd += session.costUsd;
      durationMs += session.durationMs;
      usage.push(session.modelUsage);
      aborted = usageLimitError(session.error);
      if (aborted) break;
      // Measuring must never crash the run: a run that could not be measured is recorded as a failure.
      try {
        variant.runs.push(await measureRun(suite, workspace, transcriptPath, session, oracle.asked - askedBefore, req.version, variant));
      } catch (e) {
        failures.push(`${variant.name}-${i}: measuring: ${String(e).slice(0, 300)}`);
      }
      if (session.error) failures.push(`${variant.name}-${i}: ${session.error}`);
    }
  }

  const runs = evaluation.variants.flatMap((v) => v.runs);
  const merged: Record<string, ModelUsage> = {};
  usage.forEach((u, i) => Object.entries(u).forEach(([model, mu]) => (merged[`${model}#${i}`] = mu)));
  const checks = implementChecks(runs, plan.runs * evaluation.variants.length, req.version, suite.planGroups);
  return {
    ...base,
    durationMs,
    costUsd,
    harnessCostUsd: oracle.costUsd,
    questionsAsked: oracle.asked,
    tokens: sumTokens(merged),
    models: [...new Set(usage.flatMap((u) => Object.keys(u)))],
    e2e: { pass: Object.values(checks).every(Boolean), checks },
    implementEval: evaluation,
    error: failures.length ? failures.join(' | ') : undefined,
    aborted,
  };
}
