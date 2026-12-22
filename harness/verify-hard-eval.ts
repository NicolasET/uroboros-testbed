// The hard verifier eval (`verify-hard` mode): the verify eval's measure on the hard scenario. The verifier is dispatched
// with the V1 prompt of a large run (goal.md and plan.md) on the reference migration with one planted defect, committed
// over the earlier feature, and on a clean copy. A `fail` on a criterion the defect breaks is a catch.
import { VERIFY_HARD_EVAL_VERSION } from './config.ts';
import { execOrThrow } from './exec.ts';
import { copyHardFeature, createHardBase, hardFeature, hardNotApplicable, layChange, readHardCases, type HardCase } from './hard-scenario.ts';
import type { ModeResult } from './results.ts';
import { runVerifierEval, verifierAvailable, type VerifyCase, type VerifyModeRequest, type VerifySuite } from './verify-eval.ts';

/** A hard case as the verifier eval scores it: every criterion it names counts for a scenario `fail` and for a probe `fail` alike. */
export const verifyCase = (c: HardCase): VerifyCase => ({ name: c.name, overlay: c.overlay, expectFail: c.expectFail, expectProbe: c.expectFail });

/** The earlier feature committed, then the change and the feature artifacts (state file after the first round's review) committed on top. */
export async function prepareVerifyHard(c: VerifyCase, version: string): Promise<string> {
  const workspace = await createHardBase('verify-hard');
  layChange(workspace, c);
  copyHardFeature(workspace, 'verify', version);
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'feature'], workspace);
  return workspace;
}

export const HARD_VERIFY: VerifySuite = {
  mode: 'verify-hard',
  evalVersion: VERIFY_HARD_EVAL_VERSION,
  notApplicable: (version, pluginDir) => hardNotApplicable(version) ?? (verifierAvailable(pluginDir) ? undefined : 'this uroboros version ships no verifier agent'),
  cases: () => readHardCases().map(verifyCase),
  prepare: prepareVerifyHard,
  feature: () => hardFeature('verify'),
};

/** Runs the `verify-hard` mode. */
export const runVerifyHardMode = (req: VerifyModeRequest): Promise<ModeResult> => runVerifierEval(HARD_VERIFY, req);
