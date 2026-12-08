import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ModeResult, RunResult } from './results.ts';
import { splicableMode } from './splice-guard.ts';

const mode = (name: ModeResult['mode']): ModeResult => ({ mode: name, startedAt: '2026-12-07T00:00:00.000Z', durationMs: 0, costUsd: 0, harnessCostUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], questionsAsked: 0, e2e: { pass: true, checks: {} } });
const result = (over: Partial<RunResult> = {}): RunResult => ({
  label: '1.3.0',
  scenarioVersion: 9,
  reviewHardEvalVersion: 3,
  implementHardEvalVersion: 2,
  uroboros: { requested: '../uroboros', version: '1.3.0', commit: '7fa4d4e', dirty: false, label: '1.3.0' },
  profile: { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: '2' },
  sdkVersion: '0',
  startedAt: '2026-12-07T00:00:00.000Z',
  modes: [mode('review-hard'), mode('implement-hard')],
  ...over,
});
const reviewer = { role: 'reviewer' as const, alias: 'haiku' as const, effort: 'high' as const, modelId: 'claude-haiku-5-5' };

describe('whether a pilot may replace runs of a stored result', () => {
  it('takes the one mode a pilot of the same plugin, eval version, role model and variant measured', () => {
    const stored = result({ variant: reviewer });
    const got = splicableMode(stored, result({ variant: reviewer, profile: { ...stored.profile, claudeCodeVersion: '3' }, modes: [mode('review-hard')] }));
    assert.equal(got.stored, stored.modes[0]);
    assert.equal(got.pilot.mode, 'review-hard');
  });

  it('names every reason it may not', () => {
    const pilot = result({ uroboros: { requested: 'x', version: '1.3.0', commit: 'abc1234', dirty: true, label: '1.3.0' }, reviewHardEvalVersion: 2, variant: reviewer, profile: { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'high', claudeCodeVersion: '2' }, modes: [mode('review-hard')] });
    assert.throws(
      () => splicableMode(result(), pilot),
      (e: Error) => ['plugin commit abc1234 is not 7fa4d4e', 'uncommitted changes', 'reviewHardEvalVersion 2 is not 3', 'role model claude-opus-5-5 high', 'variant reviewer claude-haiku-5-5 high is not none'].every((r) => e.message.includes(r)),
    );
    assert.throws(() => splicableMode(result(), result({ label: '1.3.0+abc', modes: [mode('review-hard')] })), /label 1\.3\.0\+abc is not 1\.3\.0/);
  });

  it('refuses a pilot of no mode or of two, a mode the stored result lacks, and a mode that is no eval', () => {
    assert.throws(() => splicableMode(result(), result()), /measures one mode; this one measured review-hard, implement-hard/);
    assert.throws(() => splicableMode(result({ modes: [mode('implement-hard')] }), result({ modes: [mode('review-hard')] })), /has no review-hard/);
    assert.throws(() => splicableMode(result({ modes: [mode('small')] }), result({ modes: [mode('small')] })), /small is not an eval splice can graft into/);
  });
});
