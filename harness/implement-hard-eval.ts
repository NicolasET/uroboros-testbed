// The hard implement eval (`implement-hard` mode): uroboros's build rounds on the hard scenario. Each session resumes a
// large run interrupted once its plan was CLEAN, before the first implementer — goal.md, plan.md and the state file under
// `.uroboros/listings-v2/`, what the user typed inside `.git`, and the marker of a session that is gone — on top of the
// earlier feature that stores the listings in v1, and runs it to the Loop Report. Measured: the hidden tests, which
// migrate the stored data and drive the server and the report, the gate, and the session's cost, time and tokens.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { IMPLEMENT_HARD_EVAL_VERSION } from './config.ts';
import { execOrThrow } from './exec.ts';
import { copyHardFeature, createHardBase, HARD_DIR, HARD_FEATURE, HARD_FEATURE_PATH, HARD_HIDDEN_TESTS, hardNotApplicable, writeHardPrivateRecord } from './hard-scenario.ts';
import { classificationOf, EARLIER_SESSION, recordedState, runImplementEval, type ImplementModeRequest, type ImplementSuite, type ImplementVariant } from './implement-eval.ts';
import type { RoleProfile } from './model-profile.ts';
import type { ModeResult } from './results.ts';
import { classifiedState } from './state-classification.ts';

/** The type of work the maintainer fixed for the migration (uroboros 1.5.0+): hard, at level 4 as large. */
const MIGRATION_WORK = 'WORK: hard — Migration of stored data: the listings stored in data/listings.csv move to JSON Lines (set by the run; confirmed at the shared-understanding check)';

/** One way only: the plugin as it runs with no flag. The feature's two groups share files, so no `--parallel` variant. */
export const HARD_IMPLEMENT_VARIANTS: ImplementVariant[] = [{ name: 'default', flags: [] }];

/**
 * The earlier feature committed on `main`, then the feature branch with the run's files left uncommitted, as an interrupted
 * run leaves them. From 1.5.0 the state file also records the type of work and the level.
 */
export async function prepareImplementHard(version: string, profile: RoleProfile, implementer: RoleProfile = profile, variant?: ImplementVariant): Promise<string> {
  const workspace = await createHardBase('implement-hard');
  const base = await execOrThrow('git', ['rev-parse', 'HEAD'], workspace);
  await execOrThrow('git', ['checkout', '--quiet', '-b', `goal/${HARD_FEATURE}`], workspace);
  const feature = copyHardFeature(workspace, 'implement');
  const privateRecord = await writeHardPrivateRecord(workspace);
  const values = { BASE_SHA: base, UROBOROS_VERSION: version, PRIVATE_RECORD: privateRecord.replace(/\\/g, '/') };
  const state = recordedState(readFileSync(join(feature, 'loop-state.md'), 'utf8'), values, profile, implementer);
  writeFileSync(join(feature, 'loop-state.md'), classifiedState(state, version, classificationOf(MIGRATION_WORK, variant)));
  const dir = HARD_FEATURE_PATH.replace(/\\/g, '/');
  const marker = { mode: 'goal', feature: HARD_FEATURE, dir, state_file: `${dir}/loop-state.md`, session_id: EARLIER_SESSION, status: 'active', rounds_used: 0, relaunches: 0, rounds_max: 3 };
  writeFileSync(join(workspace, '.uroboros', 'active-run.json'), `${JSON.stringify(marker)}\n`);
  return workspace;
}

export const HARD_IMPLEMENT: ImplementSuite = {
  mode: 'implement-hard',
  evalVersion: IMPLEMENT_HARD_EVAL_VERSION,
  notApplicable: hardNotApplicable,
  truth: join(HARD_DIR, 'truth.md'),
  variants: () => HARD_IMPLEMENT_VARIANTS,
  prepare: prepareImplementHard,
  featurePath: () => HARD_FEATURE_PATH,
  hiddenTests: HARD_HIDDEN_TESTS,
};

/** Runs the `implement-hard` mode. */
export const runImplementHardMode = (req: ImplementModeRequest): Promise<ModeResult> => runImplementEval(HARD_IMPLEMENT, req);
