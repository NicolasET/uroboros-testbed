// The implement eval (`implement` mode): uroboros's implement phase alone. Each session resumes a run whose analyze has
// just closed, on a fixed feature (`scenario/implement/`) whose three user stories share no file — the case in which
// uroboros 0.25.0, under `--parallel=N`, runs one implementer per story at the same time (its implement protocol, "Waves").
// It measures what the pipeline modes cannot show, since their `tasks.md` puts every story's tests in one file: how long
// implement takes from the first implementer to the session's end, what the session costs, and how many implementers ran
// at once. From 0.25.0 the plugin is measured twice: as it runs by default, and with `--parallel=3`, one implementer per story.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { everyTaskChecked } from './checks.ts';
import { IMPLEMENT_EVAL_RUNS, IMPLEMENT_EVAL_VERSION, SCENARIO_DIR, type Mode } from './config.ts';
import { execOrThrow } from './exec.ts';
import { keepFirstBuild, scoreFirstBuild, type FirstBuild } from './first-build.ts';
import { ORDERS_WORK, versionedState } from './fixed-state.ts';
import { implementPlan } from './implement-pilot.ts';
import { readImplementerTimeline, summarizeImplementers, type ImplementerSummary } from './implementers.ts';
import { modelFlags, type RoleProfile } from './model-profile.ts';
import { emptyRun, EvalTally, type OneRun } from './one-run.ts';
import { Oracle } from './oracle.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { markerFields } from './run-marker.ts';
import { runSession, type SessionOutcome } from './session.ts';
import { runGate, runHiddenTestFile, type HiddenTestsResult } from './verify.ts';
import { atLeast, SINGLE_FLOW_FROM } from './versions.ts';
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

export interface ImplementVariant {
  /** `single`: before 0.25.0, the one way implement runs; `default`: the plugin with no flag; `parallel=<N>`: with `--parallel=N`. */
  name: string;
  /** The flags the variant adds to the resume. */
  flags: string[];
}

export interface ImplementRun extends ImplementerSummary {
  costUsd: number;
  durationMs: number;
  tokens: ModeResult['tokens'];
  questionsAsked: number;
  gateGreen: boolean;
  everyTaskChecked: boolean;
  hidden: HiddenTestsResult;
  /** The matrix only: the code as the first implementer that built left it, before any review. */
  firstBuild?: FirstBuild;
  /** The `### Waves` section the run wrote in `loop-state.md` (0.25.0+); undefined when it wrote none. */
  waves?: string;
  error?: string;
}

export interface ImplementEval {
  version: number;
  variants: Array<ImplementVariant & { runs: ImplementRun[] }>;
}

/** Before 0.25.0 implement has one implementer and no `--parallel`; from it, the default and `--parallel=3`. */
export function variantsFor(version: string): ImplementVariant[] {
  return atLeast(version, PARALLEL_FROM)
    ? [
        { name: 'default', flags: [] },
        { name: `parallel=${PARALLEL_CAP}`, flags: [`--parallel=${PARALLEL_CAP}`] },
      ]
    : [{ name: 'single', flags: [] }];
}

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
export async function prepareWorkspace(version: string, profile: RoleProfile, implementer: RoleProfile = profile): Promise<string> {
  if (goalForm(version)) return prepareGoalWorkspace(version, profile, implementer);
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
 * a large run interrupted once its plan was CLEAN, before the first implementer.
 */
async function prepareGoalWorkspace(version: string, profile: RoleProfile, implementer: RoleProfile): Promise<string> {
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
  writeFileSync(join(feature, 'loop-state.md'), versionedState(state, version, ORDERS_WORK, 'planned'));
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
async function measureRun(suite: ImplementSuite, workspace: string, transcriptPath: string, session: SessionOutcome, questionsAsked: number, version: string): Promise<ImplementRun> {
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
    error: session.error,
  };
}

export interface ImplementModeRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  /** The model of the session itself, when `profile` only names the roles (the matrix: the support model by its exact id). */
  session?: RoleProfile;
  /** A variant's implementer; without it the implementer runs on the role model. */
  implementer?: RoleProfile;
  /** The run's oracle log: this mode's oracle answers from its own truth file and logs there. */
  oracleLog: string;
  /** Pilot only: the variants to run, once each (`--cases default`). */
  cases?: string[];
  /** The matrix only: also keep and score what the implementer built before any review (first-build.ts). */
  firstBuild?: boolean;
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
  prepare(version: string, profile: RoleProfile, implementer?: RoleProfile): Promise<string>;
  featurePath(version: string): string;
  hiddenTests: string;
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
};

/** Runs the `implement` mode. */
export const runImplementMode = (req: ImplementModeRequest): Promise<ModeResult> => runImplementEval(ORDER_IMPLEMENT, req);

/** The implement eval's end-to-end checks over its measured runs, `expected` of them planned. */
export function implementChecks(runs: ImplementRun[], expected: number, version: string): Record<string, boolean> {
  return {
    'every run measured': runs.length === expected,
    'an implementer ran in every run': runs.every((r) => r.dispatches > 0),
    'gate green in every run': runs.every((r) => r.gateGreen),
    [goalForm(version) ? 'the marker closed as complete in every run' : 'every task checked in every run']: runs.every((r) => r.everyTaskChecked),
    'no session error': runs.every((r) => !r.error),
  };
}

/** Runs one variant of an implement eval once and measures it, its transcript under `dir`. */
export async function implementOnce(suite: ImplementSuite, req: ImplementModeRequest, variant: ImplementVariant, dir: string): Promise<OneRun<ImplementRun>> {
  const one = emptyRun<ImplementRun>();
  const oracle = new Oracle(readFileSync(suite.truth, 'utf8'), req.oracleLog);
  const workspace = await suite.prepare(req.version, req.profile, req.implementer);
  mkdirSync(dir, { recursive: true });
  console.log(`[${suite.mode}] ${basename(dir)} in ${workspace}`);
  const transcriptPath = join(dir, 'transcript.jsonl');
  const firstBuild = join(dir, 'first-build');
  const hooks = req.firstBuild ? keepFirstBuild(workspace, firstBuild) : undefined;
  const session = await runSession({ mode: suite.mode, cwd: workspace, prompt: promptFor(req.version, req.profile, variant, req.implementer), pluginDir: req.pluginDir, profile: req.session ?? req.profile, oracle, transcriptPath, hooks });
  one.costUsd = session.costUsd;
  one.durationMs = session.durationMs;
  one.usage.push(session.modelUsage);
  one.questionsAsked = oracle.asked;
  one.harnessCostUsd = oracle.costUsd;
  one.aborted = usageLimitError(session.error);
  if (one.aborted) return one;
  // Measuring must never crash the run: a run that could not be measured is recorded as a failure.
  try {
    one.run = await measureRun(suite, workspace, transcriptPath, session, oracle.asked, req.version);
    if (req.firstBuild) one.run.firstBuild = await scoreFirstBuild(firstBuild, workspace, suite.hiddenTests);
  } catch (e) {
    one.failures.push(`measuring: ${String(e).slice(0, 300)}`);
  }
  if (session.error) one.failures.push(session.error);
  return one;
}

/** Runs every variant of an implement eval `IMPLEMENT_EVAL_RUNS` times (a pilot: the named variants once), sequentially, and measures each run. */
export async function runImplementEval(suite: ImplementSuite, req: ImplementModeRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: suite.mode, startedAt, harnessCostUsd: 0, questionsAsked: 0 };
  const notApplicable = suite.notApplicable(req.version);
  if (notApplicable) return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], e2e: { pass: true, checks: {} }, notApplicable };

  const tally = new EvalTally();
  const plan = implementPlan(suite.variants(req.version), IMPLEMENT_EVAL_RUNS, req.cases);
  const evaluation: ImplementEval = { version: suite.evalVersion, variants: plan.variants.map((v) => ({ ...v, runs: [] })) };
  // The variants alternate run by run, so a slower hour of the API weighs on each of them alike.
  for (let i = 1; i <= plan.runs && !tally.aborted; i++) {
    for (const variant of evaluation.variants) {
      if (tally.aborted) break;
      const name = `${variant.name}-${i}`;
      const run = tally.add(name, await implementOnce(suite, req, variant, join(req.runDir, suite.mode, name)));
      if (run) variant.runs.push(run);
    }
  }

  const checks = implementChecks(evaluation.variants.flatMap((v) => v.runs), plan.runs * evaluation.variants.length, req.version);
  return { ...base, ...tally.result(checks), implementEval: evaluation };
}
