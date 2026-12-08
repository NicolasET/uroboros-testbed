import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rescoreResult } from './rescore-result.ts';
import type { ModeResult, RunResult } from './results.ts';

const spliced: ModeResult = {
  mode: 'review-hard', startedAt: '2026-12-07T20:08:50.000Z', durationMs: 0, costUsd: 0, harnessCostUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], questionsAsked: 0, e2e: { pass: true, checks: {} },
  reviewerEval: { version: 3, cases: [] },
  replaced: [{ what: 'case clean', from: 'runs/p', why: 'clean copy again', at: '2026-12-08T06:00:00.000Z', harnessKept: false }],
};
const run = { label: '1.3.0', uroboros: { version: '1.3.0' }, modes: [spliced] } as unknown as RunResult;

describe('rescoring a stored result', () => {
  it('refuses a spliced mode, whose runs are no longer all in one run directory', async () => {
    await assert.rejects(
      rescoreResult(run, { runDirOf: () => assert.fail('no run directory is looked for'), firstReading: () => assert.fail('no model is asked') }),
      /review-hard was spliced \(case clean\).*cannot be rescored/,
    );
  });
});
