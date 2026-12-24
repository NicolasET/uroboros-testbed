// The hard evals' scenario (`scenario/hard/`): an earlier feature keeps the listings in `data/listings.csv` (v1), and the
// feature migrates them to JSON Lines (v2) without losing a record. The three hard evals share how a workspace is laid
// out: the fixture, then the earlier feature committed on top (`data/` holds the stored listings and is ignored by git,
// as a real project's data is), then — for the reviewer and the verifier — the reference migration with a planted defect.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { SCENARIO_DIR, type Mode } from './config.ts';
import { execOrThrow } from './exec.ts';
import type { FixedFeature } from './fixed-feature.ts';
import { MIGRATION_WORK, versionedState } from './fixed-state.ts';
import { atLeast } from './versions.ts';
import { createWorkspace } from './workspace.ts';

export const HARD_DIR = join(SCENARIO_DIR, 'hard');
export const HARD_FEATURE = 'listings-v2';
export const HARD_FEATURE_PATH = join('.uroboros', HARD_FEATURE);
/** What proves the defects only the reviewer eval plants: the hidden tests, which also score `implement-hard`, do not ask for them. */
export const HARD_REVIEW_PROOFS = join(HARD_DIR, 'proofs', 'review.proof.test.ts');
export const HARD_HIDDEN_TESTS = join(HARD_DIR, 'hidden-tests', 'migration.acceptance.test.ts');
/** The project's own test file for the migration, which the reference adds. */
export const HARD_TEST_FILE = 'test/migration.test.ts';
/** The hard evals reproduce the dispatches of this uroboros version and later; earlier versions record them as not applicable. */
export const HARD_FROM = '1.3.0';

export const hardNotApplicable = (version: string): string | undefined =>
  atLeast(version, HARD_FROM) ? undefined : `the hard evals reproduce the dispatches of uroboros ${HARD_FROM} and later`;

/** `refute`: a product only the refuter's fixed lists stand on. */
export type HardEval = 'review' | 'verify' | 'refute';

/** One case of the hard reviewer and verifier evals: the reference migration with one planted defect, or the clean copy. */
export interface HardCase {
  name: string;
  /** The evals that measure the case; both when absent. A defect stays only where it tells a weak model from a strong one. */
  evals?: HardEval[];
  /** Directory under `scenario/hard/` copied over the reference; null for the clean copy. */
  overlay: string | null;
  /** The verifier eval's clean copy only: it takes the reference's corrections (`CORRECTED`) and a layer of its own (`CLEAN_COPY`). */
  correctedFor?: HardEval[];
  /** The acceptance criteria (`AC-<n>`) the defect can break in some order of steps its text allows: a verifier `fail` on one is a catch. */
  expectFail: string[];
  /** What else fixes the rule the defect breaks: decisions of the log, lines of goal.md outside its criteria. A probe that fails on one is a catch too. */
  alsoNamed?: string[];
  /** The planted defect in plain words, for the reviewer eval's judge; null for the clean copy. */
  defect: string | null;
}

/** Every hard case, or those one eval measures. */
export function readHardCases(only?: HardEval): HardCase[] {
  const cases = JSON.parse(readFileSync(join(HARD_DIR, 'cases.json'), 'utf8')) as HardCase[];
  return cases.filter((c) => !only || !c.evals || c.evals.includes(only));
}

/** Which run's state file the workspace carries: before the build rounds, after the first round's build, or after its review. */
export type HardStage = 'implement' | 'review' | 'verify';

/** The fixed feature as a dispatch names it: goal.md and plan.md under `.uroboros/listings-v2/`, with the stage's state file. */
export const hardFeature = (stage: HardStage): FixedFeature => ({ path: HARD_FEATURE_PATH, stateSource: join(HARD_DIR, 'feature-goal', 'state', `${stage}.md`), plan: true, work: MIGRATION_WORK });

/** A fresh workspace: the fixture committed, then the earlier feature committed on top, its stored data left in place and ignored. */
export async function createHardBase(mode: Mode): Promise<string> {
  const workspace = await createWorkspace(mode);
  cpSync(join(HARD_DIR, 'base'), workspace, { recursive: true });
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'persist-listings-v1'], workspace);
  return workspace;
}

/**
 * What the reference gets wrong in rows no stored file has, corrected: the id of a set-apart row whose quoting is broken
 * and ids above 2^53 (AC-8), bytes that are not UTF-8 in a rejected row (AC-3), a rank too large to hold (AC-1). Found by
 * the verifiers of the first matrix (2026-12-23). Only the products it changes the score of take it, so nothing else runs again.
 */
export const CORRECTED = join(HARD_DIR, 'corrected');

/**
 * What the verifier eval's clean copy takes on top of `CORRECTED`, so that nothing in it is a failure: ids given as before
 * until the data is migrated (AC-9), and its own goal.md and state file, which settle what the scenario leaves open — a
 * repeated id (D14), a date the calendar does not have (D15), what is around a row (D16).
 */
export const CLEAN_COPY = join(HARD_DIR, 'clean');

/** Lays the change over the earlier feature: the reference migration, its corrections where the product takes them, then the case's defect. */
export function layChange(workspace: string, c: Pick<HardCase, 'overlay'> & { corrected?: boolean }): void {
  cpSync(join(HARD_DIR, 'reference'), workspace, { recursive: true });
  if (c.corrected) cpSync(CORRECTED, workspace, { recursive: true });
  if (c.overlay) cpSync(join(HARD_DIR, c.overlay), workspace, { recursive: true });
}

/** goal.md, plan.md and the stage's state file as the measured version leaves it, under the feature's directory. */
export function copyHardFeature(workspace: string, stage: HardStage, version: string, spec: Pick<FixedFeature, 'stateSource'> & { goal?: string } = hardFeature(stage)): string {
  const feature = join(workspace, HARD_FEATURE_PATH);
  mkdirSync(feature, { recursive: true });
  cpSync(spec.goal ?? join(HARD_DIR, 'feature-goal', 'goal.md'), join(feature, 'goal.md'));
  cpSync(join(HARD_DIR, 'feature-goal', 'plan.md'), join(feature, 'plan.md'));
  const state = readFileSync(spec.stateSource, 'utf8');
  writeFileSync(join(feature, 'loop-state.md'), versionedState(state, version, MIGRATION_WORK, stage === 'implement' ? 'planned' : 'building'));
  return feature;
}

/** What the user typed, written where the plugin keeps it — inside .git, never in the working tree — and its path. */
export async function writeHardPrivateRecord(workspace: string): Promise<string> {
  const common = resolve(workspace, (await execOrThrow('git', ['rev-parse', '--git-common-dir'], workspace)).trim());
  const target = join(common, 'uroboros', 'private', `${HARD_FEATURE}.md`);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(HARD_DIR, 'feature-goal', 'private-record.md'), target);
  return target;
}
