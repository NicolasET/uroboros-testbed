import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { ModeResult } from './results.ts';
import { rescoreReviewMode, type FirstReading, type ReplayOutcome } from './rescore-review.ts';
import type { ReviewCase } from './review-eval.ts';
import type { ReviewItem, ReviewRun } from './review-scoring.ts';

const REPORT = ['LOOP-REVIEW-FINDINGS', 'status: FINDINGS', 'findings:', '  - id: F1', '    weight: decision', '    what: the guard is skipped'].join('\n');
const CLEAN = ['LOOP-REVIEW-FINDINGS', 'status: CLEAN', 'evidence: read every file'].join('\n');
const RESULTS = ['LOOP-REFUTER-RESULTS', 'results:', '  - id: F1', '    outcome: corroborated'].join('\n');
const CASES: ReviewCase[] = [
  { name: 'suppress', overlay: 'defects/suppress', defect: 'the guard is skipped' },
  { name: 'clean', overlay: null, defect: null },
];

let runDir: string;
beforeEach(() => {
  runDir = mkdtempSync(join(tmpdir(), 'rescore-review-'));
});
afterEach(() => {
  rmSync(runDir, { recursive: true, force: true });
});

/** A transcript whose only subagent report is `summary`, delivered as Claude Code delivers it. */
function transcript(run: string, file: string, summary: string): void {
  mkdirSync(join(runDir, 'review', run), { recursive: true });
  const lines = [{ type: 'system', subtype: 'init', cwd: '/w' }, { type: 'system', subtype: 'task_notification', summary }];
  writeFileSync(join(runDir, 'review', run, file), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

/** As stored: through JSON, which drops undefined fields. */
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

const base = { gateGreen: true, touched: false, costUsd: 1, durationMs: 100 };
/** suppress-1 as the live run stored it: read, judged a catch, F1 corroborated by its refuter. */
const READ: ReviewRun = { reported: true, status: 'FINDINGS', findings: 1, risks: 0, ...base, caught: true, judgeEvidence: 'F1', judgeIds: ['F1'], refuterReported: true, surviving: 1, caughtAfterRefuter: true };
const UNREAD: ReviewRun = { reported: false, findings: 0, risks: 0, ...base };
const CLEAN_RUN: ReviewRun = { reported: true, status: 'CLEAN', findings: 0, risks: 0, ...base, refuterReported: true, surviving: 0 };

function stored(suppress: ReviewRun[]): ModeResult {
  return {
    mode: 'review',
    startedAt: '2026-12-07T14:58:09.043Z',
    durationMs: 1000,
    costUsd: 3,
    harnessCostUsd: 0.1,
    tokens: { input: 1, output: 1, cacheRead: 1, cacheCreation: 1 },
    models: ['claude-opus-5-5'],
    questionsAsked: 0,
    e2e: { pass: false, checks: {} },
    reviewerEval: { version: 5, cases: [{ name: 'suppress', planted: true, runs: suppress }, { name: 'clean', planted: false, runs: [CLEAN_RUN] }] },
  };
}

/** First readings that record every call: a judge that sees the catch, a refuter that corroborates it. */
function recording(): FirstReading & { judged: string[]; refuted: Array<{ runPath: string; items: ReviewItem[] }> } {
  const r = {
    judged: [] as string[],
    refuted: [] as Array<{ runPath: string; items: ReviewItem[] }>,
    async judge(_defect: string, report: string) {
      r.judged.push(report);
      return { caught: true, evidence: 'F1 names it', ids: ['F1'], costUsd: 0.02 };
    },
    async refute(runPath: string, items: ReviewItem[]): Promise<ReplayOutcome> {
      r.refuted.push({ runPath, items });
      return { result: RESULTS, costUsd: 0.3, durationMs: 50, modelUsage: { 'claude-sonnet-5-5': { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, webSearchRequests: 0, costUSD: 0.3, contextWindow: 0, maxOutputTokens: 0 } }, touched: false };
    },
  };
  return r;
}

describe('rescoring a stored reviewer eval', () => {
  it('reads a report it missed, judges it, runs the refuter that never ran, and leaves every other run as stored', async () => {
    transcript('suppress-1', 'transcript.jsonl', REPORT);
    transcript('suppress-1', 'refuter-transcript.jsonl', RESULTS);
    transcript('suppress-2', 'transcript.jsonl', `Gateway is fine.\n\n${REPORT}`);
    transcript('clean-1', 'transcript.jsonl', CLEAN);
    const first = recording();
    const { result, changed } = await rescoreReviewMode(stored([READ, UNREAD]), runDir, CASES, 6, true, first);

    assert.deepEqual(changed, ['suppress-2']);
    assert.equal(first.judged.length, 1);
    assert.deepEqual(first.refuted.map((r) => [r.runPath, r.items.map((i) => i.id)]), [[join(runDir, 'review', 'suppress-2'), ['F1']]]);
    const [again, now] = result.reviewerEval!.cases[0]!.runs;
    assert.deepEqual(json(again), READ);
    assert.deepEqual(json(now), { ...READ, judgeEvidence: 'F1 names it', costUsd: 1.3, durationMs: 150 });
    assert.equal(result.reviewerEval!.version, 6);
    assert.deepEqual([result.costUsd, result.durationMs, result.harnessCostUsd].map((n) => Math.round(n * 1000) / 1000), [3.3, 1050, 0.12]);
    assert.deepEqual([result.tokens.input, result.tokens.output], [11, 6]);
    assert.deepEqual(result.models, ['claude-opus-5-5', 'claude-sonnet-5-5']);
    assert.equal(result.e2e.pass, true);
  });

  it("reads a refuter's results it missed from the stored transcript, asking no model", async () => {
    transcript('suppress-1', 'transcript.jsonl', REPORT);
    transcript('suppress-1', 'refuter-transcript.jsonl', `The code confirms the defect.\n\n${RESULTS}`);
    transcript('clean-1', 'transcript.jsonl', CLEAN);
    const missed: ReviewRun = { ...READ, refuterReported: false, surviving: undefined, caughtAfterRefuter: undefined };
    delete missed.surviving;
    delete missed.caughtAfterRefuter;
    const first = recording();
    const { result, changed } = await rescoreReviewMode(stored([missed]), runDir, CASES, 6, true, first);
    assert.deepEqual(changed, ['suppress-1']);
    assert.equal(first.judged.length + first.refuted.length, 0);
    assert.deepEqual(json(result.reviewerEval!.cases[0]!.runs[0]), READ);
    assert.equal(result.costUsd, 3);
  });

  it('stops when a run it read before would change: the stored result is not these transcripts', async () => {
    transcript('suppress-1', 'transcript.jsonl', REPORT);
    transcript('suppress-1', 'refuter-transcript.jsonl', ['LOOP-REFUTER-RESULTS', 'results:', '  - id: F1', '    outcome: refuted', '    reason: unreachable'].join('\n'));
    transcript('clean-1', 'transcript.jsonl', CLEAN);
    await assert.rejects(rescoreReviewMode(stored([READ]), runDir, CASES, 6, true, recording()), /changed though nothing new was read/);
  });

  it('stops when the stored report reads differently today', async () => {
    transcript('suppress-1', 'transcript.jsonl', CLEAN);
    transcript('clean-1', 'transcript.jsonl', CLEAN);
    await assert.rejects(rescoreReviewMode(stored([READ]), runDir, CASES, 6, true, recording()), /reads differently today/);
  });
});
