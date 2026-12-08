import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ImplementRun } from './implement-eval.ts';
import type { ModeResult } from './results.ts';
import type { ReviewRun } from './review-scoring.ts';
import type { RunUsage } from './run-usage.ts';
import { modeChecks } from './splice-checks.ts';
import { spliceMode, type SpliceRequest } from './splice-mode.ts';

const V = '1.3.0';
const provenance = { from: 'runs/1.3.0-pilot', why: 'the clean copy measured again on the corrected scenario', at: '2026-12-08T06:00:00.000Z' };
const use = (n: number, models = ['claude-opus-5-5']): RunUsage => ({ tokens: { input: n, output: 10 * n, cacheRead: 100 * n, cacheCreation: 1000 * n }, models, costUsd: n / 10 });
const tokens = (n: number) => use(n).tokens;

const caught: ReviewRun = { reported: true, status: 'FINDINGS', findings: 1, risks: 0, gateGreen: true, touched: false, costUsd: 0.1, durationMs: 10, caught: true, judgeEvidence: 'F1', judgeIds: ['F1'], refuterReported: true, surviving: 1, caughtAfterRefuter: true };
const flagged: ReviewRun = { reported: true, status: 'FINDINGS', findings: 2, risks: 0, gateGreen: true, touched: false, costUsd: 0.2, durationMs: 20, refuterReported: true, surviving: 2 };
const silent: ReviewRun = { reported: false, findings: 0, risks: 0, gateGreen: true, touched: false, costUsd: 0.3, durationMs: 30, error: 'boom' };
const clean = (cost: number): ReviewRun => ({ reported: true, status: 'CLEAN', findings: 0, risks: 0, gateGreen: true, touched: false, costUsd: cost, durationMs: cost * 100, refuterReported: true, surviving: 0 });

function review(cases: Array<{ name: string; planted: boolean; runs: ReviewRun[] }>, over: Partial<ModeResult> = {}): ModeResult {
  const runs = cases.flatMap((c) => c.runs);
  const n = runs.reduce((s, r) => s + r.costUsd * 10, 0);
  return {
    mode: 'review-hard', startedAt: '2026-12-07T20:08:50.000Z', durationMs: runs.reduce((s, r) => s + r.durationMs, 0), costUsd: runs.reduce((s, r) => s + r.costUsd, 0), harnessCostUsd: 0.05, questionsAsked: 0,
    tokens: tokens(n), models: ['claude-opus-5-5'], e2e: { pass: false, checks: {} }, reviewerEval: { version: 3, cases }, ...over,
  };
}

/** Each run used what its cost says (a tenth of a dollar per unit), so a well-formed mode is the sum of its runs. */
const usageOf = (modes: ModeResult[]): SpliceRequest['usage'] => (from, name) => {
  const m = from === 'stored' ? modes[0]! : modes[1]!;
  const groups = m.reviewerEval?.cases ?? m.implementEval!.variants;
  const [, group, i] = /^(.*)-(\d+)$/.exec(name)!;
  const run = groups.find((g) => g.name === group)!.runs[Number(i) - 1]!;
  return use(Math.round(run.costUsd * 10), from === 'pilot' && m.implementEval ? ['claude-haiku-5-5'] : ['claude-opus-5-5']);
};

const request = (stored: ModeResult, pilot: ModeResult, target: SpliceRequest['target'] = { kind: 'cases' }): SpliceRequest => ({ stored, pilot, target, usage: usageOf([stored, pilot]), checks: (m) => modeChecks(m, V), provenance });

describe('splicing a pilot case into a stored reviewer eval', () => {
  const stored = review([{ name: 'rerun-guard', planted: true, runs: [caught, silent] }, { name: 'clean', planted: false, runs: [flagged, flagged] }], { error: 'rerun-guard-2: boom | clean-1: judge: x' });
  const pilot = review([{ name: 'clean', planted: false, runs: [clean(0.4), clean(0.5)] }], { startedAt: '2026-12-08T05:42:20.000Z', harnessCostUsd: 0 });

  it('replaces every run of the case, recomputes the totals and checks, and records what it replaced', () => {
    const { result, replaced } = spliceMode(request(stored, pilot));
    assert.deepEqual(replaced, ['clean-1', 'clean-2']);
    assert.deepEqual(result.reviewerEval!.cases[1]!.runs, [clean(0.4), clean(0.5)]);
    assert.deepEqual(result.reviewerEval!.cases[0], stored.reviewerEval!.cases[0]);
    assert.equal(Math.round(result.costUsd * 1e6), Math.round((0.1 + 0.3 + 0.4 + 0.5) * 1e6));
    assert.equal(result.durationMs, 10 + 30 + 40 + 50);
    assert.deepEqual(result.tokens, tokens(1 + 3 + 4 + 5));
    assert.equal(result.harnessCostUsd, 0.05);
    assert.equal(result.error, 'rerun-guard-2: boom');
    assert.equal(result.e2e.pass, false);
    assert.deepEqual(result.e2e.checks, modeChecks(result, V));
    assert.equal(result.e2e.checks['every run returned a report'], false);
    assert.deepEqual(result.replaced, [{ what: 'case clean', ...provenance, harnessKept: false }]);
    assert.equal(result.startedAt, stored.startedAt);
    assert.equal(stored.reviewerEval!.cases[1]!.runs[0], flagged, 'the stored result is not changed in place');
  });

  it('stops when the stored mode is not the sum of its runs’ transcripts', () => {
    assert.throws(() => spliceMode(request({ ...stored, tokens: tokens(99) }, pilot)), /stored review-hard is not the sum of its runs' transcripts: tokens/);
    assert.throws(() => spliceMode(request({ ...stored, costUsd: 9 }, pilot)), /not the sum.*cost/);
  });

  it('refuses a pilot of another eval version, a case the stored mode lacks or plants differently, and a mode spliced before', () => {
    assert.throws(() => spliceMode(request(stored, { ...pilot, reviewerEval: { version: 2, cases: pilot.reviewerEval!.cases } })), /review eval v2 is not the stored review eval v3/);
    assert.throws(() => spliceMode(request(stored, review([{ name: 'other', planted: false, runs: [clean(0.4)] }]))), /has no case other/);
    assert.throws(() => spliceMode(request(stored, review([{ name: 'clean', planted: true, runs: [clean(0.4)] }]))), /planted differently/);
    assert.throws(() => spliceMode(request({ ...stored, replaced: [{ what: 'case clean', ...provenance, harnessKept: false }] }, pilot)), /already spliced/);
    assert.throws(() => spliceMode(request(stored, pilot, { kind: 'run', run: 1 })), /spliced by whole cases/);
    assert.throws(() => spliceMode(request(stored, { ...pilot, aborted: 'limit' })), /pilot review-hard was not measured/);
  });

  it("keeps the harness cost of the replaced runs when the case was planted: the judge's share is not known", () => {
    const pilotRerun = review([{ name: 'rerun-guard', planted: true, runs: [caught, caught] }], { harnessCostUsd: 0.02 });
    const { result } = spliceMode(request(stored, pilotRerun));
    assert.equal(result.harnessCostUsd, 0.07);
    assert.equal(result.replaced![0]!.harnessKept, true);
    assert.equal(result.error, 'clean-1: judge: x');
    assert.equal(result.e2e.pass, true);
  });
});

describe('splicing a pilot run into a stored implement eval', () => {
  const run = (cost: number, complete: boolean, q: number): ImplementRun => ({ dispatches: 1, maxConcurrent: 1, implementerSumMs: 1, implementerTokens: 1, implementersSpanMs: 1, implementMs: 1, costUsd: cost, durationMs: cost * 1000, tokens: tokens(cost * 10), questionsAsked: q, gateGreen: true, everyTaskChecked: complete, waves: 'none' } as ImplementRun);
  const implement = (runs: ImplementRun[], over: Partial<ModeResult> = {}): ModeResult => ({
    mode: 'implement-hard', startedAt: '2026-12-07T09:37:30.000Z', durationMs: runs.reduce((s, r) => s + r.durationMs, 0), costUsd: runs.reduce((s, r) => s + r.costUsd, 0), harnessCostUsd: 0.3, questionsAsked: runs.reduce((s, r) => s + r.questionsAsked, 0),
    tokens: tokens(runs.reduce((s, r) => s + r.costUsd * 10, 0)), models: ['claude-opus-5-5'], e2e: { pass: false, checks: {} }, implementEval: { version: 2, variants: [{ name: 'default', flags: [], runs }] }, ...over,
  });
  const stored = implement([run(0.7, true, 6), run(0.4, false, 4), run(0.7, true, 8)], { error: 'default-2: stopped' });
  const pilot = implement([run(0.8, true, 2)], { harnessCostUsd: 0.05, models: ['claude-haiku-5-5'], error: 'default-1: a warning' });

  it('replaces the named run in place, sums its questions, keeps the harness share, renames the pilot errors and passes the checks', () => {
    const { result, replaced } = spliceMode(request(stored, pilot, { kind: 'run', run: 2 }));
    assert.deepEqual(replaced, ['default-2']);
    assert.deepEqual(result.implementEval!.variants[0]!.runs.map((r) => r.costUsd), [0.7, 0.8, 0.7]);
    assert.equal(result.questionsAsked, 6 + 2 + 8);
    assert.equal(result.harnessCostUsd, 0.35);
    assert.deepEqual(result.models, ['claude-opus-5-5', 'claude-haiku-5-5']);
    assert.equal(result.error, 'default-2: a warning');
    assert.equal(result.e2e.pass, true);
    assert.deepEqual(result.replaced, [{ what: 'run default-2', ...provenance, harnessKept: true }]);
  });

  it('refuses a run the variant does not have, a pilot of more than one run, and whole cases', () => {
    assert.throws(() => spliceMode(request(stored, pilot, { kind: 'run', run: 4 })), /has no run 4 \(it has 3\)/);
    assert.throws(() => spliceMode(request(stored, implement([run(0.8, true, 2), run(0.8, true, 2)], { models: ['claude-haiku-5-5'] }), { kind: 'run', run: 2 })), /one variant with one run/);
    assert.throws(() => spliceMode(request(stored, pilot)), /one run at a time/);
  });
});
