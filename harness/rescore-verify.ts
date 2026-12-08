// Scores a stored verifier eval result again from its transcripts, with the scoring a live run uses (`scoreRun`).
// A verifier report is scored from its text alone, so no model is asked.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ModeResult } from './results.ts';
import type { Rescored } from './rescore-review.ts';
import { verifierReports } from './verifier.ts';
import { scoreRun, verifyChecks, type VerifierEval, type VerifyCase, type VerifyRun } from './verify-eval.ts';

/** Rescores one stored `verify` or `verify-hard` result whose transcripts are under `runDir`. */
export function rescoreVerifyMode(stored: ModeResult, runDir: string, cases: VerifyCase[], evalVersion: number): Rescored {
  const evaluation = stored.verifierEval;
  if (!evaluation) throw new Error(`${stored.mode}: no verifier eval stored`);
  const rescored: VerifierEval = { version: evalVersion, cases: [] };
  const changed: string[] = [];
  for (const entry of evaluation.cases) {
    const c = cases.find((x) => x.name === entry.name);
    if (!c) throw new Error(`${stored.mode}: case ${entry.name} is not in the scenario`);
    const runs: VerifyRun[] = entry.runs.map((s, index) => {
      const name = `${entry.name}-${index + 1}`;
      const transcript = join(runDir, stored.mode, name, 'transcript.jsonl');
      if (!existsSync(transcript)) throw new Error(`${stored.mode}: ${transcript} is missing`);
      const report = verifierReports(transcript).at(-1);
      const run: VerifyRun = { ...scoreRun(report, c), touched: s.touched, costUsd: s.costUsd, durationMs: s.durationMs, error: s.error };
      if (JSON.stringify(run) !== JSON.stringify(s)) {
        // Only a report read for the first time may change a run.
        if (s.reported) throw new Error(`${stored.mode} ${name}: its fields changed though its report was read before: ${JSON.stringify(s)} → ${JSON.stringify(run)}`);
        changed.push(name);
      }
      return run;
    });
    rescored.cases.push({ name: entry.name, expectFail: entry.expectFail, runs });
  }
  const checks = verifyChecks(rescored.cases.flatMap((x) => x.runs));
  return { result: { ...stored, e2e: { ...stored.e2e, pass: Object.values(checks).every(Boolean), checks }, verifierEval: rescored }, changed };
}
