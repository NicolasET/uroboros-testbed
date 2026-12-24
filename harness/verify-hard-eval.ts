// The hard verifier eval (`verify-hard` mode): the verify eval's measure on the hard scenario. The verifier is dispatched
// with the V1 prompt of a large run (goal.md and plan.md) on the reference migration with one planted defect, committed
// over the earlier feature, and on a clean copy. A `fail` on a criterion the defect breaks is a catch.
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERIFY_HARD_EVAL_VERSION } from './config.ts';
import { execOrThrow } from './exec.ts';
import { CLEAN_COPY, copyHardFeature, createHardBase, HARD_DIR, hardFeature, hardNotApplicable, layChange, readHardCases, type HardCase } from './hard-scenario.ts';
import type { ModeResult } from './results.ts';
import { runVerifierEval, verifierAvailable, type VerifyCase, type VerifyModeRequest, type VerifySuite } from './verify-eval.ts';

const goalLines = readFileSync(join(HARD_DIR, 'feature-goal', 'goal.md'), 'utf8').split('\n');
/** `goal.md:<line>` of a criterion: some verifiers name it by its line alone. */
const lineOf = (criterion: string): string => `goal.md:${goalLines.findIndex((l) => l.startsWith(`- ${criterion}:`)) + 1}`;

/**
 * A hard case as the verifier eval scores it. A scenario `fail` counts on a criterion the case names; a probe `fail` on
 * one too, by its id or its line, and on what else fixes the same rule: on 2026-12-22 Haiku named a missing field
 * of v2 as a breach of D1 and of the goal condition, which was a catch and scored as a miss.
 */
export const verifyCase = (c: HardCase): VerifyCase => ({ name: c.name, overlay: c.overlay, expectFail: c.expectFail, expectProbe: [...c.expectFail, ...c.expectFail.map(lineOf), ...(c.alsoNamed ?? [])], ...(c.correctedFor?.includes('verify') ? { corrected: true } : {}) });

/** The clean copy's own goal.md and state file; every other case keeps the scenario's. */
const cleanFeature = { ...hardFeature('verify'), stateSource: join(CLEAN_COPY, 'feature-goal', 'state', 'verify.md'), goal: join(CLEAN_COPY, 'feature-goal', 'goal.md') };
export const featureOf = (c: Pick<VerifyCase, 'corrected'>) => (c.corrected ? cleanFeature : hardFeature('verify'));

/** The earlier feature committed, then the change and the feature artifacts (state file after the first round's review) committed on top. */
export async function prepareVerifyHard(c: VerifyCase, version: string): Promise<string> {
  const workspace = await createHardBase('verify-hard');
  layChange(workspace, c);
  if (c.corrected) cpSync(join(CLEAN_COPY, 'src'), join(workspace, 'src'), { recursive: true });
  copyHardFeature(workspace, 'verify', version, featureOf(c));
  await execOrThrow('git', ['add', '-A'], workspace);
  await execOrThrow('git', ['commit', '--quiet', '-m', 'feature'], workspace);
  return workspace;
}

export const HARD_VERIFY: VerifySuite = {
  mode: 'verify-hard',
  evalVersion: VERIFY_HARD_EVAL_VERSION,
  notApplicable: (version, pluginDir) => hardNotApplicable(version) ?? (verifierAvailable(pluginDir) ? undefined : 'this uroboros version ships no verifier agent'),
  cases: () => readHardCases('verify').map(verifyCase),
  prepare: prepareVerifyHard,
  feature: (_version, c) => featureOf(c),
};

/** Runs the `verify-hard` mode. */
export const runVerifyHardMode = (req: VerifyModeRequest): Promise<ModeResult> => runVerifierEval(HARD_VERIFY, req);
