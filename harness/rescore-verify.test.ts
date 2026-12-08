import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { ModeResult } from './results.ts';
import { rescoreVerifyMode } from './rescore-verify.ts';
import { scoreRun, type VerifyCase, type VerifyRun } from './verify-eval.ts';

const CASE: VerifyCase = { name: 'report', overlay: 'defects/report', expectFail: ['AC-10'] };
const REPORT = ['VERIFIER-REPORT', 'mode: goal', 'results:', '  - id: AC-10', '    outcome: fail', '    evidence: the report ignores v2'].join('\n');

let runDir: string;
beforeEach(() => {
  runDir = mkdtempSync(join(tmpdir(), 'rescore-verify-'));
});
afterEach(() => {
  rmSync(runDir, { recursive: true, force: true });
});

function transcript(run: string, summary: string): void {
  mkdirSync(join(runDir, 'verify-hard', run), { recursive: true });
  writeFileSync(join(runDir, 'verify-hard', run, 'transcript.jsonl'), JSON.stringify({ type: 'system', subtype: 'task_notification', summary }) + '\n');
}

const facts = { touched: false, costUsd: 1, durationMs: 10 };
const stored = (runs: VerifyRun[]): ModeResult => ({
  mode: 'verify-hard',
  startedAt: '2026-12-07T23:48:33.041Z',
  durationMs: 10,
  costUsd: 1,
  harnessCostUsd: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
  models: [],
  questionsAsked: 0,
  e2e: { pass: true, checks: {} },
  verifierEval: { version: 2, cases: [{ name: 'report', expectFail: true, runs }] },
});

describe('rescoring a stored verifier eval', () => {
  it('keeps every run it read before and records the new version', () => {
    transcript('report-1', REPORT);
    const run = { ...scoreRun(REPORT, CASE), ...facts };
    const { result, changed } = rescoreVerifyMode(stored([run]), runDir, [CASE], 3);
    assert.deepEqual(changed, []);
    assert.deepEqual(JSON.parse(JSON.stringify(result.verifierEval)), { version: 3, cases: [{ name: 'report', expectFail: true, runs: [JSON.parse(JSON.stringify(run))] }] });
    assert.equal(result.e2e.pass, true);
  });

  it('scores a report it missed, after a sentence of prose', () => {
    transcript('report-1', `AC-10 fails.\n\n${REPORT}`);
    const { result, changed } = rescoreVerifyMode(stored([{ ...scoreRun(undefined, CASE), ...facts }]), runDir, [CASE], 3);
    assert.deepEqual(changed, ['report-1']);
    assert.equal(result.verifierEval!.cases[0]!.runs[0]!.caught, true);
  });

  it('stops when a run it read before would change', () => {
    transcript('report-1', REPORT);
    assert.throws(() => rescoreVerifyMode(stored([{ ...scoreRun(REPORT, CASE), ...facts, caught: false }]), runDir, [CASE], 3), /read before/);
  });
});
