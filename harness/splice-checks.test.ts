import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ImplementRun } from './implement-eval.ts';
import type { ModeResult } from './results.ts';
import { modeChecks } from './splice-checks.ts';

const base: ModeResult = { mode: 'implement-hard', startedAt: '', durationMs: 0, costUsd: 0, harnessCostUsd: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], questionsAsked: 0, e2e: { pass: true, checks: {} } };
const run = { dispatches: 1, gateGreen: true, everyTaskChecked: true } as ImplementRun;

describe('the checks a spliced mode is held to', () => {
  it("are the implement eval's own, a full eval being as many runs of each variant as its version says", () => {
    const three = modeChecks({ ...base, implementEval: { version: 2, variants: [{ name: 'default', flags: [], runs: [run, run, run] }] } }, '1.3.0');
    assert.deepEqual(three, { 'every run measured': true, 'an implementer ran in every run': true, 'gate green in every run': true, 'the marker closed as complete in every run': true, 'no session error': true });
    const two = modeChecks({ ...base, implementEval: { version: 2, variants: [{ name: 'default', flags: [], runs: [run, { ...run, everyTaskChecked: false }] }] } }, '1.3.0');
    assert.equal(two['every run measured'], false);
    assert.equal(two['the marker closed as complete in every run'], false);
    const measured = (n: number) => modeChecks({ ...base, implementEval: { version: 3, variants: [{ name: 'default', flags: [], runs: Array(n).fill(run) }] } }, '1.20.0')['every run measured'];
    assert.deepEqual([measured(3), measured(5)], [false, true]);
  });

  it("are the reviewer and verifier evals' own, the refuter's only from the version it exists", () => {
    const reviewed = { ...base, mode: 'review-hard' as const, reviewerEval: { version: 3, cases: [{ name: 'clean', planted: false, runs: [{ reported: true, findings: 0, risks: 0, gateGreen: true, touched: false, costUsd: 0, durationMs: 0 }] }] } };
    assert.equal('every refuter returned its results' in modeChecks(reviewed, '1.3.0'), true);
    assert.equal('every refuter returned its results' in modeChecks(reviewed, '0.20.0'), false);
    const verified = { ...base, mode: 'verify-hard' as const, verifierEval: { version: 3, cases: [{ name: 'clean', expectFail: false, runs: [{ reported: true, strayFails: 0, notRun: 0, touched: true, costUsd: 0, durationMs: 0 }] }] } };
    assert.equal(modeChecks(verified, '1.3.0')['no run changed the repo'], false);
    assert.throws(() => modeChecks(base, '1.3.0'), /no eval with end-to-end checks/);
  });
});
