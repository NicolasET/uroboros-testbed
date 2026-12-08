// One stored result (`metrics.json`) scored again: each reviewer and verifier eval mode it holds, from the transcripts
// of the run that measured it, under the eval versions of today's code.
import type { Mode } from './config.ts';
import type { RoleProfile } from './model-profile.ts';
import type { ModeResult, RunResult } from './results.ts';
import { PAUSE_REVIEW, REFUTER_FROM, type ReviewSuite } from './review-eval.ts';
import { HARD_REVIEW } from './review-hard-eval.ts';
import { rescoreReviewMode, type FirstReading, type Rescored } from './rescore-review.ts';
import { rescoreVerifyMode } from './rescore-verify.ts';
import { PAUSE_VERIFY, type VerifySuite } from './verify-eval.ts';
import { HARD_VERIFY } from './verify-hard-eval.ts';
import { atLeast } from './versions.ts';

type VersionField = 'reviewEvalVersion' | 'reviewHardEvalVersion' | 'verifyEvalVersion' | 'verifyHardEvalVersion';

/** The modes a rescore covers: the evals that read a subagent's report, and where each records its version. */
const REVIEWERS: ReadonlyMap<Mode, { suite: ReviewSuite; field: VersionField }> = new Map([
  ['review', { suite: PAUSE_REVIEW, field: 'reviewEvalVersion' }],
  ['review-hard', { suite: HARD_REVIEW, field: 'reviewHardEvalVersion' }],
]);
const VERIFIERS: ReadonlyMap<Mode, { suite: VerifySuite; field: VersionField }> = new Map([
  ['verify', { suite: PAUSE_VERIFY, field: 'verifyEvalVersion' }],
  ['verify-hard', { suite: HARD_VERIFY, field: 'verifyHardEvalVersion' }],
]);

/** The roles a stored result's sessions ran on: the role model, and a variant's one role on its own model and effort. */
export interface StoredRoles {
  session: RoleProfile;
  reviewer: RoleProfile;
  refuter: RoleProfile;
}

export function storedRoles(run: RunResult): StoredRoles {
  const variant = run.variant && { ...run.profile, alias: run.variant.alias, modelId: run.variant.modelId, effort: run.variant.effort };
  const reviewer = run.variant?.role === 'reviewer' && variant ? variant : run.profile;
  return { session: run.profile, reviewer, refuter: run.variant?.role === 'refuter' && variant ? variant : reviewer };
}

export interface RescoreDeps {
  /** The run directory holding a stored mode's transcripts. */
  runDirOf(mode: ModeResult): string;
  /** The model calls a first reading may make in that run directory, for this mode's suite. */
  firstReading(mode: ModeResult, runDir: string, suite: ReviewSuite): FirstReading;
}

export interface ResultChange {
  mode: Mode;
  runDir: string;
  /** `<case>-<run>` of every run whose stored fields changed. */
  changed: string[];
  version: { from?: number; to: number };
}

const measured = (m: ModeResult): boolean => !m.notApplicable && !m.aborted;

/** Scores every reviewer and verifier eval mode of `run` again; returns the new result and what changed in each mode. */
export async function rescoreResult(run: RunResult, deps: RescoreDeps): Promise<{ run: RunResult; changes: ResultChange[] }> {
  const version = run.uroboros.version;
  const modes: ModeResult[] = [];
  const changes: ResultChange[] = [];
  const next: RunResult = { ...run };
  for (const stored of run.modes) {
    const reviewer = REVIEWERS.get(stored.mode);
    const verifier = VERIFIERS.get(stored.mode);
    const entry = reviewer ?? verifier;
    if (!entry || !measured(stored)) {
      modes.push(stored);
      continue;
    }
    // A spliced mode's runs live in more than one run directory: rescore before splicing, never after.
    if (stored.replaced?.length) throw new Error(`${stored.mode} was spliced (${stored.replaced.map((r) => r.what).join(', ')}): its runs are no longer all in one run directory, so it cannot be rescored`);
    const runDir = deps.runDirOf(stored);
    const rescored: Rescored = reviewer
      ? await rescoreReviewMode(stored, runDir, reviewer.suite.cases(), reviewer.suite.evalVersion, atLeast(version, REFUTER_FROM), deps.firstReading(stored, runDir, reviewer.suite))
      : rescoreVerifyMode(stored, runDir, verifier!.suite.cases(version), verifier!.suite.evalVersion);
    modes.push(rescored.result);
    const to = reviewer ? reviewer.suite.evalVersion : verifier!.suite.evalVersion;
    changes.push({ mode: stored.mode, runDir, changed: rescored.changed, version: { from: stored.reviewerEval?.version ?? stored.verifierEval?.version, to } });
    next[entry.field] = to;
  }
  next.modes = modes;
  return { run: next, changes };
}
