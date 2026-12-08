import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { reviewChecks, reviewRun, scoreReviewReport, type RefuterOutcome, type ReviewItem, type ReviewScorer } from './review-scoring.ts';

const REPORT = ['LOOP-REVIEW-FINDINGS', 'status: FINDINGS', 'findings:', '  - id: F1', '    weight: decision', '    what: the rerun guard reads the rejects file', '  - id: F2', '    weight: proof', '    what: no test of AC-6', 'risks:', '  - id: R1', '    what: a second run loses listings'].join('\n');
const refuted = (lines: string[]): RefuterOutcome => ({ result: ['LOOP-REFUTER-RESULTS', 'results:', ...lines].join('\n'), costUsd: 0.5, durationMs: 10, modelUsage: {} });

/** A scorer that records what it was asked and answers as told. */
function scorer(verdict: { caught: boolean; ids: string[] } | Error | undefined, refuter: RefuterOutcome): ReviewScorer & { judged: number; sent: ReviewItem[][] } {
  const s = {
    judged: 0,
    sent: [] as ReviewItem[][],
    async judge() {
      s.judged++;
      if (verdict instanceof Error) throw verdict;
      return verdict && { ...verdict, evidence: 'F1 names it', costUsd: 0.01 };
    },
    async refute(items: ReviewItem[]) {
      s.sent.push(items);
      return refuter;
    },
  };
  return s;
}

describe('scoring one reviewer report', () => {
  it('a missing report is not reported, and asks neither the judge nor the refuter', async () => {
    const s = scorer({ caught: true, ids: ['F1'] }, refuted([]));
    const scored = await scoreReviewReport('the defect', undefined, true, s);
    assert.deepEqual(scored.score, { reported: false, findings: 0, risks: 0 });
    assert.equal(s.judged + s.sent.length, 0);
  });

  it('judges a defect case, sends every item but a proof one to the refuter, and keeps the catch when its item survives', async () => {
    const s = scorer({ caught: true, ids: ['F1'] }, refuted(['  - id: F1', '    outcome: corroborated', '  - id: R1', '    outcome: refuted', '    reason: no-outcome']));
    const scored = await scoreReviewReport('the defect', REPORT, true, s);
    assert.deepEqual(s.sent.map((items) => items.map((i) => i.id)), [['F1', 'R1']]);
    assert.deepEqual(scored.score, { reported: true, status: 'FINDINGS', findings: 2, risks: 1, caught: true, judgeEvidence: 'F1 names it', judgeIds: ['F1'], refuterReported: true, surviving: 2, caughtAfterRefuter: true });
    assert.equal(scored.judgeCostUsd, 0.01);
    assert.equal(scored.refuter?.costUsd, 0.5);
  });

  it('loses the catch when the refuter drops the item that names the defect', async () => {
    const scored = await scoreReviewReport('the defect', REPORT, true, scorer({ caught: true, ids: ['F1'] }, refuted(['  - id: F1', '    outcome: refuted', '    reason: unreachable'])));
    assert.equal(scored.score.caughtAfterRefuter, false);
    assert.equal(scored.score.surviving, 2);
  });

  it('records a judge that fails, and a refuter with no results, as failures', async () => {
    const scored = await scoreReviewReport('the defect', REPORT, true, scorer(new Error('overloaded'), { costUsd: 0, durationMs: 0, modelUsage: {}, error: 'error_during_execution' }));
    assert.equal(scored.score.caught, undefined);
    assert.equal(scored.score.refuterReported, false);
    assert.deepEqual(scored.failures, ['judge: Error: overloaded', 'refuter: error_during_execution']);
  });

  it('a clean copy asks no judge; before the refuter existed nothing is sent to it', async () => {
    const s = scorer({ caught: true, ids: ['F1'] }, refuted([]));
    const scored = await scoreReviewReport(null, REPORT, false, s);
    assert.equal(s.judged + s.sent.length, 0);
    assert.equal(scored.score.refuterReported, undefined);
  });

  it('a judge with nothing to record leaves the run unjudged', async () => {
    const scored = await scoreReviewReport('the defect', REPORT, false, scorer(undefined, refuted([])));
    assert.equal('caught' in scored.score, false);
  });
});

describe('a stored reviewer run', () => {
  it('lists its fields in the order results have always had', async () => {
    const scored = await scoreReviewReport('the defect', REPORT, true, scorer({ caught: true, ids: ['F1'] }, refuted(['  - id: F1', '    outcome: corroborated'])));
    const run = reviewRun(scored.score, { gateGreen: true, touched: false, costUsd: 1, durationMs: 2, error: undefined });
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(run))), ['reported', 'status', 'findings', 'risks', 'gateGreen', 'touched', 'costUsd', 'durationMs', 'caught', 'judgeEvidence', 'judgeIds', 'refuterReported', 'surviving', 'caughtAfterRefuter']);
  });

  it('passes the checks only when every run reported and every refuter returned', () => {
    const run = { reported: true, findings: 1, risks: 0, gateGreen: true, touched: false, costUsd: 0, durationMs: 0, refuterReported: true };
    assert.equal(Object.values(reviewChecks([run], true)).every(Boolean), true);
    assert.equal(reviewChecks([{ ...run, refuterReported: false }], true)['every refuter returned its results'], false);
    assert.equal('every refuter returned its results' in reviewChecks([run], false), false);
    assert.equal(reviewChecks([], true)['every run returned a report'], false);
  });
});
