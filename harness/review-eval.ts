// The reviewer eval (`review` mode): the plugin's real reviewer, dispatched with the orchestrator's implement step-B
// prompt on a change that carries one planted defect and still passes the gate, and on a clean copy. It measures what
// the pipeline modes cannot: whether the reviewer's report names a defect the gate does not catch (detection), and
// what it reports on a clean change. No pipeline runs; the change is the reference implementation plus its tests.
// The prompt follows the step-B protocol of the uroboros version measured (`stepBPrompt`). The reviewer's report is
// scored as it arrives (raw), and from 0.29.0 again after step C's refuter (`refuterPrompt`): an item the refuter drops
// never reaches the user or a fix, so a defect named only by dropped items is lost there.
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { REVIEW_EVAL_RUNS, REVIEW_EVAL_VERSION, ROOT, SCENARIO_DIR, type Mode } from './config.ts';
import { execOrThrow } from './exec.ts';
import { decisionLog, type FixedFeature } from './fixed-feature.ts';
import { PAUSE_WORK, versionedState, type FixedWork } from './fixed-state.ts';
import { modelGuide } from './model-guide.ts';
import type { RoleProfile } from './model-profile.ts';
import { emptyRun, EvalTally, type OneRun } from './one-run.ts';
import type { Oracle } from './oracle.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { judgeCatch } from './review-judge.ts';
import { reviewChecks, reviewRun, scoreReviewReport, type ReviewItem, type ReviewRun, type ReviewScorer } from './review-scoring.ts';
import { sweepTemp, tempEnv, type TempSweep } from './run-temp.ts';
import { runSession } from './session.ts';
import { snapshot, writeRunDiff } from './snapshot.ts';
import { subagentReports } from './transcript.ts';
import { treeState } from './tree-state.ts';
import { runGate, type GateResult } from './verify.ts';
import { agentCall, atLeast, DISPATCHES_UNKNOWN_FROM, RUN_TEMP_FROM, SINGLE_FLOW_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export const REVIEW_DIR = join(SCENARIO_DIR, 'review');
/** From uroboros 1.0.0 the fixed feature is a goal.md feature under .uroboros/; before it, a spec-kit one under specs/. */
export const goalForm = (version: string): boolean => atLeast(version, SINGLE_FLOW_FROM);
export const featurePath = (version: string): string => (goalForm(version) ? join('.uroboros', 'pause-listing') : join('specs', '001-pause-listing'));
/** The fixed feature's files under scenario/review/: feature/ (spec, plan, tasks) or feature-goal/ (goal.md, and what the user typed). */
const featureSource = (version: string): string => join(REVIEW_DIR, goalForm(version) ? 'feature-goal' : 'feature');
/** The first uroboros version whose step-B prompt this eval reproduces (ROUND, FOLDS, STANDING_DECISIONS, model guides). */
export const FIRST_VERSION = '0.16.0';
/** The first version whose step-B protocol this eval does not reproduce yet: extend `stepBPrompt` before measuring it. 0.29.0 passes `EARLIER_FEATURES` in place of `STANDING_DECISIONS`, only when the project has earlier features, and this eval's workspace has none, so its prompt is unchanged. 0.30.0 leaves step B as it was: its parts protocol starts other sessions and does not touch a review. 0.31.0 adds `REVIEW_RULES` and the state file's `JUDGING SOURCES` and `REVIEW RULES` (`JUDGING_FROM`). 1.2.0 changes when the reviewer's model is asked, not what step B passes. 1.4.0 adds a `WORK` line to the state file beside `SIZE`, which no review reads (its intake protocol, step 2), and changes which model each role is offered, not what step B passes; this eval's state file keeps no `WORK` line. From 1.5.0 the state file is completed as a resume on the measured version would (`versionedState`). 1.19.0 adds what the gate left in the run's temporary folder to `GATE RESULT` (`RUN_TEMP_FROM`). 1.5.0 to 1.20.0 were read against their loop protocol's steps B and C (2026-12-21): nothing else step B passes changes. 1.21.0 changes only which model each role is offered (`references/model-protocol.md` and the agents' frontmatter; read 2026-12-30). */
export const UNKNOWN_FROM = DISPATCHES_UNKNOWN_FROM;
/** From this version the state file carries what the implementer declared as not asked for (`### Unrequested (declared)`), and a dispatch names one agent per role with the effort on the call (`agentCall`); step B's inputs are unchanged. */
export const UNREQUESTED_FROM = '0.32.0';
const UNREQUESTED = '\n### Unrequested (declared)\n\n- round 1: none\n';
/** From this version the state file records `JUDGING SOURCES` and `REVIEW RULES`, and step B passes `REVIEW_RULES` when the project has a `REVIEW.md`. */
export const JUDGING_FROM = '0.31.0';
const JUDGING_SOURCES = "- JUDGING SOURCES: specs/ .uroboros/ .specify/ '.claude/skills/speckit-*' ':(glob)**/REVIEW.md' ':(glob)**/CLAUDE.md' ':(glob)**/AGENTS.md' ':(exclude).uroboros/active-run.json'";
/** The first version whose step-C refuter dispatch this eval reproduces (`EARLIER_FEATURES` in place of `STANDING_DECISIONS`); earlier versions are scored raw only. */
export const REFUTER_FROM = '0.29.0';
/** From this version step B passes the run's diff between working-tree snapshots (`BASE TREE`, `ROUND TREE`, `RUN_DIFF`). */
export const SNAPSHOTS_FROM = '0.17.0';
/** From this version the state file carries the intake's `SURFACES` and the implementer's `### Shared code touched`. */
export const SURFACES_FROM = '0.18.0';
/** From this version the state file carries the implementer's `### Red first` lines. */
export const RED_FIRST_FROM = '0.19.0';
const RED_FIRST = '\n### Red first\n\n- round 1: not captured — the tests in test/pause.test.ts were written after the code\n';
/** From this version the state file records implement's plan of waves; step B itself is unchanged. One implementer built the fixed feature. */
export const WAVES_FROM = '0.25.0';
const WAVES = '\n### Waves\n\n- none — one dispatch got every task\n';
const WAVES_GOAL = '\n### Waves\n\n- none — one dispatch got every criterion\n';
/** The judging sources uroboros 1.0.0 records: no spec-kit path. */
const JUDGING_SOURCES_GOAL = "- JUDGING SOURCES: .uroboros/ specs/ ':(glob)**/REVIEW.md' ':(glob)**/CLAUDE.md' ':(glob)**/AGENTS.md' ':(exclude).uroboros/active-run.json'";
/** The surfaces the fixed feature's intake would have recorded: every one of them is in scope. */
const SURFACES = 'SURFACES: HTTP API only — POST /listings/:id/pause and /resume (in scope); GET /listings search (in scope: paused listings hidden); GET /listings/:id (in scope: shows the status); POST /listings/:id/orders (in scope: refused while paused); the published route table in src/gateway.ts (in scope). No UI, CLI or background jobs.';

/** The snapshots of a run from 0.17.0: the tree before the change, the tree after it, and the written run diff. */
export interface RunTrees {
  base: string;
  round: string;
  runDiff: string;
  /** From 0.31.0, when the case has review rules: the rules file step B passes as `REVIEW_RULES`. */
  reviewRules?: string;
  /** From 1.0.0: the private record of what the user typed, inside .git, which step B passes as `PRIVATE_RECORD`. */
  privateRecord?: string;
}

/** The pause-listing feature as the measured version sees it. */
export const pauseFeature = (version: string): FixedFeature => ({ path: featurePath(version), stateSource: join(featureSource(version), 'loop-state.md'), plan: false, work: PAUSE_WORK });

export interface ReviewCase {
  name: string;
  /** Directory under `scenario/review/` copied over the implementation; null for the clean copy. */
  overlay: string | null;
  /** The refuter's hard lists only: the product takes the reference's corrections. */
  corrected?: boolean;
  /** The planted defect in plain words, for the judge; null for the clean copy. */
  defect: string | null;
  /** Directory under `scenario/review/` holding the project's `REVIEW.md`, laid down before the change, so it is part of the base. */
  rules?: string | null;
}

export interface ReviewerEval {
  version: number;
  cases: Array<{ name: string; planted: boolean; runs: ReviewRun[] }>;
}

export function readReviewCases(): ReviewCase[] {
  return JSON.parse(readFileSync(join(REVIEW_DIR, 'cases.json'), 'utf8')) as ReviewCase[];
}

/** The fixed feature artifacts: spec, plan, tasks and the state file after implement's first round. */
export function copyFeature(workspace: string, version = '0.32.0'): void {
  const feature = join(workspace, featurePath(version));
  cpSync(featureSource(version), feature, { recursive: true, filter: (source) => !source.endsWith('private-record.md') });
  completeState(join(feature, 'loop-state.md'), version, PAUSE_WORK);
}

/** Rewrites a copied state file of a run whose build had started as the measured version leaves it (`versionedState`). */
export function completeState(statePath: string, version: string, work: FixedWork): void {
  writeFileSync(statePath, versionedState(readFileSync(statePath, 'utf8'), version, work, 'building'));
}

/** From 1.0.0: what the user typed, written where the plugin keeps it — inside .git, never in the working tree. */
export async function writePrivateRecord(workspace: string): Promise<string> {
  const common = resolve(workspace, (await execOrThrow('git', ['rev-parse', '--git-common-dir'], workspace)).trim());
  const target = join(common, 'uroboros', 'private', 'pause-listing.md');
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(REVIEW_DIR, 'feature-goal', 'private-record.md'), target);
  return target;
}

/** The case's project review rules (`REVIEW.md`), laid down with the feature artifacts, before the change. */
export function copyRules(workspace: string, c: ReviewCase): void {
  if (c.rules) cpSync(join(REVIEW_DIR, c.rules), workspace, { recursive: true });
}

/** Lays the change over a fixture copy: the reference implementation, its tests, then the case's defect. */
export function buildReviewCase(workspace: string, c: ReviewCase): void {
  cpSync(join(ROOT, 'harness', 'reference', 'src'), join(workspace, 'src'), { recursive: true });
  cpSync(join(REVIEW_DIR, 'implementation'), workspace, { recursive: true });
  if (c.overlay) cpSync(join(REVIEW_DIR, c.overlay), workspace, { recursive: true });
}

/**
 * The fixture and the feature artifacts committed, the change left uncommitted: the tree a reviewer sees after implement's
 * first round. From 0.17.0 the orchestrator also took `BASE TREE` before the change and `ROUND TREE 1` after it, wrote the run
 * diff, and recorded both trees, the green gate baseline and the implementer's (empty) `gate_touched` in the state file.
 */
export async function prepareWorkspace(c: ReviewCase, version: string): Promise<{ workspace: string; trees?: RunTrees }> {
  const workspace = await createWorkspace('review');
  copyFeature(workspace, version);
  copyRules(workspace, c);
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'feature-artifacts'], workspace);
  if (!atLeast(version, SNAPSHOTS_FROM)) {
    buildReviewCase(workspace, c);
    return { workspace };
  }
  const privateRecord = goalForm(version) ? await writePrivateRecord(workspace) : undefined;
  const base = await snapshot(workspace);
  buildReviewCase(workspace, c);
  const round = await snapshot(workspace);
  const runDiff = await writeRunDiff(workspace, base, round);
  const statePath = join(workspace, featurePath(version), 'loop-state.md');
  recordRound(statePath, version, base, round, RED_FIRST);
  if (!atLeast(version, JUDGING_FROM)) return { workspace, trees: { base, round, runDiff } };
  const reviewRules = c.rules ? await writeReviewRules(workspace, base) : undefined;
  recordJudging(statePath, version, reviewRules, privateRecord);
  return { workspace, trees: { base, round, runDiff, reviewRules, privateRecord } };
}

/**
 * What the orchestrator records in the state file once implement's first round is built (0.17.0+): both trees, the green
 * gate baseline, the implementer's empty `gate_touched`, and the later sections the measured version adds. `redFirst` is
 * the `### Red first` section, which names the feature's own test file.
 */
export function recordRound(statePath: string, version: string, base: string, round: string, redFirst: string): void {
  appendFileSync(
    statePath,
    `- BASE TREE: ${base}
- GATE BASELINE: ${base} — pass
- ROUND TREE 1: ${round}

### Gate touched

- round 1: none
${atLeast(version, SURFACES_FROM) ? `\n### Shared code touched\n\n- round 1: none\n${goalForm(version) ? '' : `\n${SURFACES}\n`}` : ''}${atLeast(version, RED_FIRST_FROM) ? redFirst : ''}${atLeast(version, WAVES_FROM) ? (goalForm(version) ? WAVES_GOAL : WAVES) : ''}${atLeast(version, UNREQUESTED_FROM) ? UNREQUESTED : ''}`,
  );
}

/** From 0.31.0: the judging sources, the review rules and, from 1.0.0, the private record, as the state file records them. */
export function recordJudging(statePath: string, version: string, reviewRules: string | undefined, privateRecord: string | undefined): void {
  appendFileSync(statePath, `\n${goalForm(version) ? JUDGING_SOURCES_GOAL : JUDGING_SOURCES}\n- REVIEW RULES: ${reviewRules ? 'REVIEW.md' : 'none'}\n${privateRecord ? `- PRIVATE RECORD: ${privateRecord}\n` : ''}`);
}

/** The root `REVIEW.md` as the base tree holds it, under its path, where the plugin writes it (implement protocol, Review rules). */
async function writeReviewRules(workspace: string, base: string): Promise<string> {
  const target = resolve(workspace, (await execOrThrow('git', ['rev-parse', '--git-path', 'uroboros/review-rules.md'], workspace)).trim());
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `## REVIEW.md\n\n${await execOrThrow('git', ['show', `${base}:REVIEW.md`], workspace)}`);
  return target;
}

const lines = (text: string) => text.split(/\r?\n/).filter(Boolean);

/** The changed-file list step B of the measured version passes: tracked changes, plus untracked files from 0.16.2; from 0.17.0, the files that differ between the snapshots. */
export async function changedFiles(workspace: string, version: string, trees?: RunTrees): Promise<string[]> {
  if (trees) return lines(await execOrThrow('git', ['diff', '--name-only', trees.base, trees.round], workspace));
  const tracked = lines(await execOrThrow('git', ['diff', '--name-only'], workspace));
  if (!atLeast(version, '0.16.2')) return tracked;
  return [...tracked, ...lines(await execOrThrow('git', ['ls-files', '--others', '--exclude-standard'], workspace))];
}

function gateLine(gate: GateResult): string {
  const failing = (['test', 'typecheck', 'lint'] as const).filter((k) => !gate[k]);
  return failing.length ? `FAIL — ${failing.map((k) => `npm run ${k}`).join(', ')}` : 'pass — `npm test`, `npm run typecheck`, `npm run lint`';
}

export interface StepBInput {
  workspace: string;
  pluginDir: string;
  version: string;
  /** The model and effort the reviewer, and the refuter after it, are dispatched on. */
  profile: RoleProfile;
  changed: string[];
  diffStat: string;
  gate: GateResult;
  /** From 1.19.0: what the gate left in the run's temporary folder. */
  temp?: TempSweep;
  guide?: string;
  /** From 0.17.0: the path of the run's unified diff. */
  runDiff?: string;
  /** From 0.31.0, when the project has a `REVIEW.md`: the rules file. */
  reviewRules?: string;
  /** From 1.0.0: the private record's path. */
  privateRecord?: string;
  /** The fixed feature; the pause-listing one when absent. */
  feature?: FixedFeature;
}

/** The inputs step B passes after its `ROUND` line, which step C's refuter receives too (all but ROUND, FOLDS and the instruction line). */
function sharedInputs(input: StepBInput): string[] {
  const fixed = input.feature ?? pauseFeature(input.version);
  const feature = join(input.workspace, fixed.path);
  // Step B of the loop protocol (uroboros 1.0.0+): the state file with the private record, goal.md (and a large run's plan.md), then what implement adds.
  if (goalForm(input.version)) {
    if (!input.privateRecord) throw new Error(`step B of ${input.version} passes PRIVATE_RECORD`);
    return [
      'RUN_MODE: default',
      `STATE_FILE: ${join(feature, 'loop-state.md')}`,
      `PRIVATE_RECORD: ${input.privateRecord}`,
      `GOAL_FILE: ${join(feature, 'goal.md')}`,
      ...(fixed.plan ? [`PLAN_FILE: ${join(feature, 'plan.md')}`] : []),
      'DECISION LOG:',
      decisionLog(fixed.stateSource),
      `RUN_DIFF: ${input.runDiff}`,
      'DIFF STAT:',
      input.diffStat,
      `CHANGED FILES: ${input.changed.join(', ')}`,
      `GATE RESULT: ${gateLine(input.gate)}`,
      ...(input.temp ? [`TEMP LEFT: ${input.temp.left}`, `TEMP NEW SINCE BASELINE: ${input.temp.added}`] : []),
      ...(input.reviewRules ? [`REVIEW_RULES: ${input.reviewRules}`] : []),
    ];
  }
  return [
    'RUN_MODE: default',
    `STATE_FILE: ${join(feature, 'loop-state.md')}`,
    `FEATURE_DIR: ${feature}`,
    `ARTIFACTS: ${['spec.md', 'plan.md', 'tasks.md'].map((f) => join(feature, f)).join(', ')}`,
    ...(input.runDiff ? [`RUN_DIFF: ${input.runDiff}`] : []),
    `CHANGED FILES: ${input.changed.join(', ')}`,
    'DIFF STAT:',
    input.diffStat,
    'DECISION LOG:',
    decisionLog(fixed.stateSource),
    `GATE RESULT: ${gateLine(input.gate)}`,
    ...(input.reviewRules && atLeast(input.version, JUDGING_FROM) ? [`REVIEW_RULES: ${input.reviewRules}`] : []),
  ];
}

/** Wraps a dispatch so the main thread runs it on the reviewer agent with the chosen model and effort and replies with the report verbatim. */
function dispatchVerbatim(profile: RoleProfile, version: string, dispatch: string[]): string {
  return [
    `Use the Agent tool once: ${agentCall('reviewer', profile, version)}, and as its prompt exactly the text between the markers. Wait for its report, then reply with the report verbatim and nothing else. Do not run, read or change anything yourself.`,
    '<<<',
    dispatch.join('\n'),
    '>>>',
  ].join('\n');
}

function checkVersion(input: StepBInput): void {
  if (!atLeast(input.version, FIRST_VERSION) || atLeast(input.version, UNKNOWN_FROM)) {
    throw new Error(`the reviewer eval reproduces step B for ${FIRST_VERSION} up to before ${UNKNOWN_FROM}, not ${input.version}`);
  }
  if (atLeast(input.version, SNAPSHOTS_FROM) && !input.runDiff) throw new Error(`step B of ${input.version} passes RUN_DIFF`);
  if (atLeast(input.version, RUN_TEMP_FROM) && !input.temp) throw new Error(`step B of ${input.version} passes what the gate left in the run's temporary folder`);
}

/** The orchestrator's implement step-B prompt for the measured version, handed to the main thread to dispatch verbatim. */
export function stepBPrompt(input: StepBInput): string {
  checkVersion(input);
  return dispatchVerbatim(input.profile, input.version, [
    `INSTRUCTIONS: ${join(input.pluginDir, 'references', 'reviewer-instructions.md')}`,
    'PHASE: implement',
    'ROUND: 1',
    ...sharedInputs(input),
    ...(input.guide ? ['MODEL GUIDE:', input.guide] : []),
    'Read the state file first; interrogate per your profile (from round 2, verify the folds only); CLEAN requires evidence; do not re-report anything already resolved in the state file, DECISION LOG, or ASSUMPTION LOG.',
  ]);
}

/**
 * Step C's refuter dispatch for the measured version (from 0.29.0): the reviewer variant of the refuter's effort — the
 * reviewer's, with no `--refuter=` — with the refuter instructions, the inputs step B passed but ROUND, FOLDS and the
 * instruction line, the refuter's guide section, and the items to refute verbatim.
 */
export function refuterPrompt(input: StepBInput, items: ReviewItem[], guide?: string): string {
  checkVersion(input);
  if (!atLeast(input.version, REFUTER_FROM)) throw new Error(`the reviewer eval reproduces step C's refuter from ${REFUTER_FROM}, not ${input.version}`);
  return dispatchVerbatim(input.profile, input.version, [
    `INSTRUCTIONS: ${join(input.pluginDir, 'references', 'refuter-instructions.md')}`,
    'PHASE: implement',
    ...sharedInputs(input),
    ...(guide ? ['MODEL GUIDE:', guide] : []),
    'FINDINGS:',
    ...items.map((i) => i.text),
  ]);
}

export interface ReviewModeRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  /** A variant's reviewer, and the refuter that follows it unless `refuter` is set; without it both run on the role model. */
  reviewer?: RoleProfile;
  /** A variant's refuter, with the reviewer on the role model (`--refuter=`); without it the refuter follows the reviewer. */
  refuter?: RoleProfile;
  /** The matrix measures the refuter on its own (`refute`), so its reviewer units skip step C. */
  withoutRefuter?: boolean;
  oracle: Oracle;
  /** Pilot only: run just these cases. */
  cases?: string[];
}

/** One reviewer eval: its mode, version, cases, how a case's workspace is laid out, and where its fixed feature sits. */
export interface ReviewSuite {
  mode: Mode;
  evalVersion: number;
  /** Why the eval does not apply to this uroboros version, or undefined when it does. */
  notApplicable(version: string): string | undefined;
  cases(): ReviewCase[];
  prepare(c: ReviewCase, version: string): Promise<{ workspace: string; trees?: RunTrees }>;
  /** The fixed feature as the measured version sees it. */
  feature(version: string): FixedFeature;
}

/** The reviewer eval on the pause-listing feature (`review` mode). */
export const PAUSE_REVIEW: ReviewSuite = {
  mode: 'review',
  evalVersion: REVIEW_EVAL_VERSION,
  notApplicable: (version) => (atLeast(version, FIRST_VERSION) ? undefined : `the reviewer eval reproduces step B from uroboros ${FIRST_VERSION}`),
  cases: readReviewCases,
  prepare: prepareWorkspace,
  feature: pauseFeature,
};

/** Runs the `review` mode. */
export const runReviewMode = (req: ReviewModeRequest): Promise<ModeResult> => runReviewerEval(PAUSE_REVIEW, req);

/** The gate as the measured version's orchestrator runs it: from 1.19.0 in the run's temporary folder, swept before and after. */
async function gateInRunTemp(pluginDir: string, version: string, workspace: string): Promise<{ gate: GateResult; temp?: TempSweep }> {
  if (!atLeast(version, RUN_TEMP_FROM)) return { gate: await runGate(workspace) };
  const { dir } = await sweepTemp(pluginDir, workspace);
  const gate = await runGate(workspace, tempEnv(dir));
  return { gate, temp: await sweepTemp(pluginDir, workspace) };
}

/** What the orchestrator records of it (1.19.0+): the fixed projects' checks leave the same before the change, bar what is new. */
function recordTemp(statePath: string, temp: TempSweep): void {
  const baseline = temp.added === 'none' ? temp.left : 'the caches of Node and tsx';
  appendFileSync(statePath, `\n- TEMP BASELINE: ${baseline}\n- Round 1 gate: TEMP LEFT: ${temp.left} · TEMP NEW SINCE BASELINE: ${temp.added}\n`);
}

/** A case's workspace as step B finds it, and what step B and step C pass on it for the role that gets the dispatch. */
export async function prepareReview(suite: ReviewSuite, req: Pick<ReviewModeRequest, 'pluginDir' | 'version'>, c: ReviewCase, role: RoleProfile): Promise<{ workspace: string; input: StepBInput }> {
  const { workspace, trees } = await suite.prepare(c, req.version);
  const feature = suite.feature(req.version);
  const { gate, temp } = await gateInRunTemp(req.pluginDir, req.version, workspace);
  if (temp) recordTemp(join(workspace, feature.path, 'loop-state.md'), temp);
  const input: StepBInput = {
    workspace,
    pluginDir: req.pluginDir,
    version: req.version,
    profile: role,
    changed: await changedFiles(workspace, req.version, trees),
    diffStat: await execOrThrow('git', trees ? ['diff', '--stat', trees.base, trees.round] : ['diff', '--stat'], workspace),
    gate,
    temp,
    runDiff: trees?.runDiff,
    reviewRules: trees?.reviewRules,
    privateRecord: trees?.privateRecord,
    feature,
  };
  return { workspace, input };
}

/** Runs one case of a reviewer eval once and scores it, its transcripts under `dir`. */
export async function reviewOnce(suite: ReviewSuite, req: ReviewModeRequest, c: ReviewCase, dir: string): Promise<OneRun<ReviewRun>> {
  const one = emptyRun<ReviewRun>();
  const askedBefore = req.oracle.asked;
  // The session that dispatches stays on the role model; only the dispatched reviewer and refuter follow a variant.
  const reviewer = req.reviewer ?? req.profile;
  const refuterProfile = req.refuter ?? reviewer;
  const prepared = await prepareReview(suite, req, c, reviewer);
  const { workspace } = prepared;
  const input: StepBInput = { ...prepared.input, guide: modelGuide(req.pluginDir, reviewer.modelId, 'Reviewer') };
  const { gate } = input;
  mkdirSync(dir, { recursive: true });
  console.log(`[${suite.mode}] ${basename(dir)} in ${workspace}`);
  const before = await treeState(workspace);
  const dispatch = (prompt: string, file: string) =>
    runSession({ mode: suite.mode, cwd: workspace, prompt, pluginDir: req.pluginDir, profile: req.profile, oracle: req.oracle, transcriptPath: join(dir, file) });
  const session = await dispatch(stepBPrompt(input), 'transcript.jsonl');
  one.costUsd = session.costUsd;
  one.durationMs = session.durationMs;
  one.usage.push(session.modelUsage);
  one.questionsAsked = req.oracle.asked - askedBefore;
  one.aborted = usageLimitError(session.error);
  if (one.aborted) return one;

  const reports = subagentReports(join(dir, 'transcript.jsonl'), 'LOOP-REVIEW-FINDINGS');
  const refuterGuide = modelGuide(req.pluginDir, refuterProfile.modelId, 'Refuter');
  const scorer: ReviewScorer = {
    judge: judgeCatch,
    refute: async (sent) => ({
      ...(await dispatch(refuterPrompt({ ...input, profile: refuterProfile }, sent, refuterGuide), 'refuter-transcript.jsonl')),
      result: subagentReports(join(dir, 'refuter-transcript.jsonl'), 'LOOP-REFUTER-RESULTS').at(-1),
    }),
  };
  const scored = await scoreReviewReport(c.defect, reports.at(-1), !req.withoutRefuter && atLeast(req.version, REFUTER_FROM), scorer);
  one.harnessCostUsd = scored.judgeCostUsd;
  one.failures.push(...scored.failures);
  const refuter = scored.refuter;
  if (refuter) {
    one.costUsd += refuter.costUsd;
    one.durationMs += refuter.durationMs;
    one.usage.push(refuter.modelUsage);
    one.aborted = usageLimitError(refuter.error);
  }
  one.run = reviewRun(scored.score, {
    gateGreen: gate.test && gate.typecheck && gate.lint,
    touched: (await treeState(workspace)) !== before,
    costUsd: one.costUsd,
    durationMs: one.durationMs,
    error: session.error,
  });
  one.questionsAsked = req.oracle.asked - askedBefore;
  if (session.error) one.failures.push(session.error);
  return one;
}

/** Runs every case of a reviewer eval `REVIEW_EVAL_RUNS` times, sequentially, and scores the mode. */
export async function runReviewerEval(suite: ReviewSuite, req: ReviewModeRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: suite.mode, startedAt, harnessCostUsd: 0, questionsAsked: 0 };
  const notApplicable = suite.notApplicable(req.version);
  if (notApplicable) return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], e2e: { pass: true, checks: {} }, notApplicable };

  const tally = new EvalTally();
  const evaluation: ReviewerEval = { version: suite.evalVersion, cases: [] };
  for (const c of suite.cases().filter((x) => !req.cases || req.cases.includes(x.name))) {
    if (tally.aborted) break;
    const entry = { name: c.name, planted: c.defect !== null, runs: [] as ReviewRun[] };
    evaluation.cases.push(entry);
    for (let i = 1; i <= REVIEW_EVAL_RUNS && !tally.aborted; i++) {
      const name = `${c.name}-${i}`;
      const run = tally.add(name, await reviewOnce(suite, req, c, join(req.runDir, suite.mode, name)));
      if (run) entry.runs.push(run);
    }
  }

  const checks = reviewChecks(evaluation.cases.flatMap((c) => c.runs), atLeast(req.version, REFUTER_FROM));
  return { ...base, ...tally.result(checks), reviewerEval: evaluation };
}
