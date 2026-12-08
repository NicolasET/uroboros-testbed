// The verifier eval (`verify` mode): the plugin's real verifier, dispatched on a workspace whose product has a
// planted defect that the in-process tests cannot see, and on a clean copy. It measures what the pipeline modes
// cannot: whether the verifier catches a defect only a running product shows (detection), and whether it reports
// failures that are not there (noise). No pipeline runs; the feature is the reference implementation.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { ROOT, SCENARIO_DIR, VERIFY_EVAL_RUNS, VERIFY_EVAL_VERSION, type Mode } from './config.ts';
import { exec, execOrThrow } from './exec.ts';
import { decisionLog, type FixedFeature } from './fixed-feature.ts';
import type { RoleProfile } from './model-profile.ts';
import type { Oracle } from './oracle.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { runSession } from './session.ts';
import { countOpen, parseVerifierProbes, parseVerifierResults, verifierReports } from './verifier.ts';
import { agentCall, atLeast, SINGLE_FLOW_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export const VERIFY_DIR = join(SCENARIO_DIR, 'verify');
/** Where the fixed feature sits in the workspace: a spec-kit feature before uroboros 1.0.0, a `goal.md` feature from it. */
export const featurePath = (version: string): string => (atLeast(version, SINGLE_FLOW_FROM) ? join('.uroboros', 'pause-listing') : join('specs', '001-pause-listing'));
/** The fixed feature's files under `scenario/verify/`: `feature/` (spec.md, quickstart.md) or `feature-goal/` (goal.md). */
const featureSource = (version: string): string => join(VERIFY_DIR, atLeast(version, SINGLE_FLOW_FROM) ? 'feature-goal' : 'feature');
/** From this version the verifier probes the requirements (`probes:`, `open:`) and its dispatch carries `BASE_TREE`. */
export const PROBES_FROM = '0.20.0';

export interface VerifyCase {
  name: string;
  /** Directory under `scenario/verify/` copied over the workspace after the reference; null for the clean copy. */
  overlay: string | null;
  /**
   * Scenario ids the defect can break: in some order of requests the scenario allows, its expected outcome, or a
   * precondition it states, is false or cannot be observed on the running server. A `fail` on any of them is a catch;
   * a `fail` on none of them is noise.
   */
  expectFail: string[];
  /**
   * Requirement ids (`FR-006`) whose rule the defect breaks where no scenario looks: a probe `fail` whose `source:`
   * names one of them is a catch. Only a verifier that probes the requirements (uroboros 0.20.0+) can make it.
   */
  expectProbe?: string[];
  /**
   * The same two lists for uroboros 1.0.0+, where the feature is a `goal.md` and every scenario is an acceptance criterion
   * (`AC-<n>`): the two rules no scenario looked at before — an unknown listing id, the rank of any listing — are criteria
   * there (`AC-10`, `AC-11`), so a scenario `fail` on them is a catch too.
   */
  goal?: { expectFail: string[]; expectProbe?: string[] };
}

/** The case as the measured version sees it: its `goal` lists from uroboros 1.0.0, the spec-kit ones before. */
export function caseFor(c: VerifyCase, version: string): VerifyCase {
  if (!atLeast(version, SINGLE_FLOW_FROM)) return c;
  if (!c.goal) throw new Error(`verifier eval case ${c.name} has no goal.md mapping`);
  return { ...c, expectFail: c.goal.expectFail, expectProbe: c.goal.expectProbe };
}

/** The case plants a defect: some scenario or requirement it breaks is named. */
export const hasDefect = (c: VerifyCase): boolean => c.expectFail.length > 0 || (c.expectProbe?.length ?? 0) > 0;

export interface VerifyRun {
  reported: boolean;
  /** Defect cases only: a `fail` on an expected id. */
  caught?: boolean;
  /** Cases with `expectProbe` only: a `property` probe (uroboros 0.31.0+) failed on a requirement the defect breaks. */
  caughtByProperty?: boolean;
  strayFails: number;
  notRun: number;
  /** Probes reported `fail` (0.20.0+); on the clean copy each one is also a stray failure. */
  probeFails?: number;
  /** Behaviors left `open:` (0.20.0+): outcomes the spec does not fix, for the user to decide. */
  open?: number;
  /** `git status --porcelain` was not empty after the session. */
  touched: boolean;
  costUsd: number;
  durationMs: number;
  error?: string;
}

export interface VerifierEval {
  version: number;
  cases: Array<{ name: string; expectFail: boolean; runs: VerifyRun[] }>;
}

export function readCases(): VerifyCase[] {
  return JSON.parse(readFileSync(join(VERIFY_DIR, 'cases.json'), 'utf8')) as VerifyCase[];
}

/** Lays the case's product over a fixture copy: the reference implementation, the defect, and the fixed feature artifacts. */
export function buildCase(workspace: string, c: VerifyCase, version = '0.32.0'): void {
  cpSync(join(ROOT, 'harness', 'reference', 'src'), join(workspace, 'src'), { recursive: true });
  if (c.overlay) cpSync(join(VERIFY_DIR, c.overlay), workspace, { recursive: true });
  cpSync(featureSource(version), join(workspace, featurePath(version)), { recursive: true });
}

/** A fresh workspace with the case committed on top of the fixture, so a clean status afterwards means nothing was touched. */
async function prepareWorkspace(c: VerifyCase, version: string): Promise<string> {
  const workspace = await createWorkspace('verify');
  buildCase(workspace, c, version);
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'feature'], workspace);
  return workspace;
}

export function verifierAvailable(pluginDir: string): boolean {
  const agents = join(pluginDir, 'agents');
  return existsSync(agents) && readdirSync(agents).some((f) => f.startsWith('uroboros-verifier'));
}

/** The pause-listing feature as the measured version sees it. */
export const pauseFeature = (version: string): FixedFeature => ({ path: featurePath(version), stateSource: join(featureSource(version), 'loop-state.md'), plan: false });

/** The orchestrator's V1 prompt (verify protocol), handed to the main thread to dispatch verbatim. */
export function promptFor(workspace: string, pluginDir: string, profile: RoleProfile, changedFiles: string, version: string, baseTree: string, fixed: FixedFeature = pauseFeature(version)): string {
  const feature = join(workspace, fixed.path);
  const dispatch = [
    `INSTRUCTIONS: ${join(pluginDir, 'references', 'verifier-instructions.md')}`,
    // From 1.0.0 the verifier takes no mode and reads its scenarios from goal.md, and a large run's plan.md (verify protocol, V1).
    ...(atLeast(version, SINGLE_FLOW_FROM)
      ? ['ROUND: 1', `GOAL_FILE: ${join(feature, 'goal.md')}`, ...(fixed.plan ? [`PLAN_FILE: ${join(feature, 'plan.md')}`] : [])]
      : ['MODE: sdd', 'ROUND: 1', `SCENARIOS_FROM: ${join(feature, 'spec.md')}, ${join(feature, 'quickstart.md')}`]),
    `CHANGED_FILES: ${changedFiles.split(/\r?\n/).filter(Boolean).join(', ')}`,
    ...(atLeast(version, PROBES_FROM) ? [`BASE_TREE: ${baseTree}`] : []),
    'RUN_COMMANDS: none',
    `STATE_FILE: ${join(feature, 'loop-state.md')}`,
    'DECISION LOG:',
    decisionLog(fixed.stateSource),
  ].join('\n');
  return [
    `Use the Agent tool once: ${agentCall('verifier', profile, version)}, and as its prompt exactly the text between the markers. Wait for its report, then reply with the report verbatim and nothing else. Do not run, read or change anything yourself.`,
    '<<<',
    dispatch,
    '>>>',
  ].join('\n');
}

/**
 * A catch is a `fail` on a scenario the defect breaks, or a probe `fail` naming a requirement it breaks. A scenario
 * `fail` elsewhere is a stray failure; so is every probe `fail` on the clean copy. A probe `fail` on a defect case
 * that names another requirement is counted but not judged: the defect may well break that rule too.
 */
export function scoreRun(report: string | undefined, c: VerifyCase): Pick<VerifyRun, 'reported' | 'caught' | 'caughtByProperty' | 'strayFails' | 'notRun' | 'probeFails' | 'open'> {
  if (!report) return { reported: false, strayFails: 0, notRun: 0 };
  const results = parseVerifierResults(report);
  const probes = parseVerifierProbes(report);
  const expected = new Set(c.expectFail);
  const fails = results.filter((r) => r.outcome === 'fail');
  const probeFails = probes.filter((p) => p.outcome === 'fail');
  const hitsExpected = (ids: string[]) => ids.some((id) => expected.has(id));
  const namesExpected = (source: string) => (c.expectProbe ?? []).some((fr) => new RegExp(`\\b${fr}\\b`).test(source));
  return {
    reported: true,
    caught: hasDefect(c) ? fails.some((r) => hitsExpected(r.ids)) || probeFails.some((p) => namesExpected(p.source)) : undefined,
    ...(c.expectProbe?.length ? { caughtByProperty: probeFails.some((p) => p.kind === 'property' && namesExpected(p.source)) } : {}),
    strayFails: fails.filter((r) => !hitsExpected(r.ids)).length + (hasDefect(c) ? 0 : probeFails.length),
    notRun: results.filter((r) => r.outcome === 'not-run').length,
    probeFails: probeFails.length,
    open: countOpen(report),
  };
}

/** The end-to-end checks of a verifier eval over all its runs. */
export function verifyChecks(runs: VerifyRun[]): Record<string, boolean> {
  return {
    'every run returned a report': runs.length > 0 && runs.every((r) => r.reported),
    'no run changed the repo': runs.every((r) => !r.touched),
    'no session error': runs.every((r) => !r.error),
  };
}

export interface VerifyModeRequest {
  runDir: string;
  pluginDir: string;
  version: string;
  profile: RoleProfile;
  /** A variant's verifier; without it the verifier runs on the role model. */
  verifier?: RoleProfile;
  oracle: Oracle;
  /** Pilot only: run just these cases. */
  cases?: string[];
}

/**
 * One verifier eval: its mode, version, cases, and the workspace of a case — the product before the feature committed,
 * then the feature committed on top, so `HEAD~1` is the base the verifier compares with.
 */
export interface VerifySuite {
  mode: Mode;
  evalVersion: number;
  /** Why the eval does not apply to this uroboros version, or undefined when it does. */
  notApplicable(version: string, pluginDir: string): string | undefined;
  /** The cases as the measured version sees them. */
  cases(version: string): VerifyCase[];
  prepare(c: VerifyCase, version: string): Promise<string>;
  feature(version: string): FixedFeature;
}

/** The verifier eval on the pause-listing feature (`verify` mode). */
export const PAUSE_VERIFY: VerifySuite = {
  mode: 'verify',
  evalVersion: VERIFY_EVAL_VERSION,
  notApplicable: (_version, pluginDir) => (verifierAvailable(pluginDir) ? undefined : 'this uroboros version ships no verifier agent'),
  cases: (version) => readCases().map((x) => caseFor(x, version)),
  prepare: prepareWorkspace,
  feature: pauseFeature,
};

/** Runs the `verify` mode. */
export const runVerifyMode = (req: VerifyModeRequest): Promise<ModeResult> => runVerifierEval(PAUSE_VERIFY, req);

/** Runs every case of a verifier eval `VERIFY_EVAL_RUNS` times, sequentially, and scores the mode. */
export async function runVerifierEval(suite: VerifySuite, req: VerifyModeRequest): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const base = { mode: suite.mode, startedAt, harnessCostUsd: 0, questionsAsked: 0 };
  const notApplicable = suite.notApplicable(req.version, req.pluginDir);
  if (notApplicable) return { ...base, durationMs: 0, costUsd: 0, tokens: sumTokens({}), models: [], e2e: { pass: true, checks: {} }, notApplicable };

  const askedBefore = req.oracle.asked;
  const oracleCostBefore = req.oracle.costUsd;
  const usage: Record<string, ModelUsage>[] = [];
  const failures: string[] = [];
  const evaluation: VerifierEval = { version: suite.evalVersion, cases: [] };
  let costUsd = 0;
  let durationMs = 0;
  let aborted: string | undefined;

  for (const c of suite.cases(req.version).filter((x) => !req.cases || req.cases.includes(x.name))) {
    const entry = { name: c.name, expectFail: hasDefect(c), runs: [] as VerifyRun[] };
    evaluation.cases.push(entry);
    for (let i = 1; i <= VERIFY_EVAL_RUNS && !aborted; i++) {
      const workspace = await suite.prepare(c, req.version);
      const dir = join(req.runDir, suite.mode, `${c.name}-${i}`);
      mkdirSync(dir, { recursive: true });
      console.log(`[${suite.mode}] ${c.name} ${i}/${VERIFY_EVAL_RUNS} in ${workspace}`);
      const changed = (await execOrThrow('git', ['diff', '--name-only', 'HEAD~1', 'HEAD'], workspace)).trim();
      // The commit before the feature: the product before it, as the plugin's `BASE TREE` would record it. No `^{tree}`: cmd.exe, the shell on Windows, strips the caret.
      const baseTree = (await execOrThrow('git', ['log', '-1', '--format=%T', 'HEAD~1'], workspace)).trim();
      const transcriptPath = join(dir, 'transcript.jsonl');
      const session = await runSession({
        mode: suite.mode,
        cwd: workspace,
        // The session that dispatches stays on the role model; only the dispatched verifier follows a variant.
        prompt: promptFor(workspace, req.pluginDir, req.verifier ?? req.profile, changed, req.version, baseTree, suite.feature(req.version)),
        pluginDir: req.pluginDir,
        profile: req.profile,
        oracle: req.oracle,
        transcriptPath,
      });
      costUsd += session.costUsd;
      durationMs += session.durationMs;
      usage.push(session.modelUsage);
      aborted = usageLimitError(session.error);
      if (aborted) break;
      const reports = verifierReports(transcriptPath);
      const status = await exec('git', ['status', '--porcelain'], workspace);
      entry.runs.push({
        ...scoreRun(reports[reports.length - 1], c),
        touched: status.output.trim() !== '',
        costUsd: session.costUsd,
        durationMs: session.durationMs,
        error: session.error,
      });
      if (session.error) failures.push(`${c.name}-${i}: ${session.error}`);
    }
    if (aborted) break;
  }

  const runs = evaluation.cases.flatMap((c) => c.runs);
  const merged: Record<string, ModelUsage> = {};
  usage.forEach((u, i) => Object.entries(u).forEach(([model, mu]) => (merged[`${model}#${i}`] = mu)));
  const checks = verifyChecks(runs);
  return {
    ...base,
    durationMs,
    costUsd,
    harnessCostUsd: req.oracle.costUsd - oracleCostBefore,
    questionsAsked: req.oracle.asked - askedBefore,
    tokens: sumTokens(merged),
    models: [...new Set(usage.flatMap((u) => Object.keys(u)))],
    e2e: { pass: Object.values(checks).every(Boolean), checks },
    verifierEval: evaluation,
    error: failures.length ? failures.join(' | ') : undefined,
    aborted,
  };
}
