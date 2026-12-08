import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderSummary } from './report.ts';
import type { ModeResult, RunResult } from './results.ts';

const mode: ModeResult = {
  mode: 'review-hard', startedAt: '2026-12-07T20:08:50.000Z', durationMs: 60000, costUsd: 1, harnessCostUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], questionsAsked: 0, e2e: { pass: true, checks: {} },
  reviewerEval: { version: 3, cases: [{ name: 'clean', planted: false, runs: [] }] },
};
const run: RunResult = {
  label: '1.3.0', scenarioVersion: 9, reviewHardEvalVersion: 3, uroboros: { requested: '../uroboros', version: '1.3.0', commit: '7fa4d4e', dirty: false, label: '1.3.0' },
  profile: { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: '2' }, sdkVersion: '0', startedAt: '2026-12-07T00:00:00.000Z', modes: [mode],
};

describe("a summary's account of what splice replaced", () => {
  it('names each replacement, where it came from and why, and when the harness cost keeps the replaced share', () => {
    const replaced = [
      { what: 'case clean', from: 'runs/1.3.0-a', why: 'the clean copy measured again on the corrected scenario.', at: '2026-12-08T06:00:00.000Z', harnessKept: false },
      { what: 'run default-2', from: 'runs/1.3.0-b', why: 'the run stopped on a point now decided.', at: '2026-12-08T07:00:00.000Z', harnessKept: true },
    ];
    const summary = renderSummary({ ...run, modes: [{ ...mode, replaced }] }, new Map());
    assert.match(summary, /Replaced by a pilot:\n\n- case clean — from `runs\/1\.3\.0-a` \(2026-12-08T06:00:00\.000Z\): the clean copy measured again on the corrected scenario\.\n- run default-2 — from `runs\/1\.3\.0-b` \(2026-12-08T07:00:00\.000Z\): the run stopped on a point now decided\. The oracle and judge cost keeps the replaced runs’ share\./);
  });

  it('says nothing when nothing was replaced', () => {
    assert.doesNotMatch(renderSummary(run, new Map()), /Replaced by a pilot/);
  });
});
