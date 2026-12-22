// The hard reviewer eval (`review-hard` mode): the review eval's measure on the hard scenario. The reviewer is dispatched
// with the step-B prompt of a large run (goal.md and plan.md) on the reference migration with one planted defect, left
// uncommitted over the earlier feature as implement's first round leaves it, and on a clean copy; then step C's refuter.
import { join } from 'node:path';
import { REVIEW_HARD_EVAL_VERSION } from './config.ts';
import { execOrThrow } from './exec.ts';
import { copyHardFeature, createHardBase, hardFeature, hardNotApplicable, HARD_TEST_FILE, layChange, readHardCases, writeHardPrivateRecord, type HardCase } from './hard-scenario.ts';
import type { ModeResult } from './results.ts';
import { recordJudging, recordRound, runReviewerEval, type ReviewCase, type ReviewModeRequest, type ReviewSuite, type RunTrees } from './review-eval.ts';
import { snapshot, writeRunDiff } from './snapshot.ts';

const RED_FIRST = `\n### Red first\n\n- round 1: not captured — the tests in ${HARD_TEST_FILE} were written after the code\n`;

/**
 * The earlier feature and the feature artifacts committed, the change left uncommitted, and the state file recording the
 * round as the orchestrator does: both snapshots, the run diff, the green gate baseline, the judging sources and the
 * private record.
 */
export async function prepareReviewHard(c: ReviewCase, version: string): Promise<{ workspace: string; trees: RunTrees }> {
  const workspace = await createHardBase('review-hard');
  const feature = copyHardFeature(workspace, 'review', version);
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'feature-artifacts'], workspace);
  const privateRecord = await writeHardPrivateRecord(workspace);
  const base = await snapshot(workspace);
  layChange(workspace, c);
  const round = await snapshot(workspace);
  const runDiff = await writeRunDiff(workspace, base, round);
  const statePath = join(feature, 'loop-state.md');
  recordRound(statePath, version, base, round, RED_FIRST);
  recordJudging(statePath, version, undefined, privateRecord);
  return { workspace, trees: { base, round, runDiff, privateRecord } };
}

export const asReviewCase = ({ name, overlay, defect }: HardCase): ReviewCase => ({ name, overlay, defect });

export const HARD_REVIEW: ReviewSuite = {
  mode: 'review-hard',
  evalVersion: REVIEW_HARD_EVAL_VERSION,
  notApplicable: hardNotApplicable,
  cases: () => readHardCases('review').map(asReviewCase),
  prepare: prepareReviewHard,
  feature: () => hardFeature('review'),
};

/** Runs the `review-hard` mode. */
export const runReviewHardMode = (req: ReviewModeRequest): Promise<ModeResult> => runReviewerEval(HARD_REVIEW, req);
