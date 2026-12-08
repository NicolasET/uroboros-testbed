// Whether a pilot's runs may stand in a stored result: measured by the same plugin commit, with the same eval version of
// that mode, on the same role model and the same variant. Anything else would mix two measures in one row.
import type { Mode } from './config.ts';
import type { ModeResult, RunResult } from './results.ts';

/** Where a result records each mode's eval version, for the modes splice can graft into. */
const VERSION_FIELD: ReadonlyMap<Mode, keyof RunResult> = new Map([
  ['review', 'reviewEvalVersion'],
  ['review-hard', 'reviewHardEvalVersion'],
  ['verify', 'verifyEvalVersion'],
  ['verify-hard', 'verifyHardEvalVersion'],
  ['implement', 'implementEvalVersion'],
  ['implement-hard', 'implementHardEvalVersion'],
]);

const variantOf = (run: RunResult): string => (run.variant ? `${run.variant.role} ${run.variant.modelId} ${run.variant.effort}` : 'none');

/** The one mode the pilot measured, once it is shown it may replace runs of `stored`; throws with every reason it may not. */
export function splicableMode(stored: RunResult, pilot: RunResult): { stored: ModeResult; pilot: ModeResult } {
  const [mode, ...more] = pilot.modes;
  if (!mode || more.length) throw new Error(`a pilot to splice measures one mode; this one measured ${pilot.modes.map((m) => m.mode).join(', ') || 'none'}`);
  const field = VERSION_FIELD.get(mode.mode);
  const target = stored.modes.find((m) => m.mode === mode.mode);
  const reasons = [
    !field && `${mode.mode} is not an eval splice can graft into`,
    !target && `the stored result has no ${mode.mode}`,
    pilot.label !== stored.label && `label ${pilot.label} is not ${stored.label}`,
    pilot.uroboros.commit !== stored.uroboros.commit && `plugin commit ${pilot.uroboros.commit} is not ${stored.uroboros.commit}`,
    (pilot.uroboros.dirty || stored.uroboros.dirty) && 'a plugin checkout with uncommitted changes',
    field && pilot[field] !== stored[field] && `${String(field)} ${String(pilot[field])} is not ${String(stored[field])}`,
    (pilot.profile.modelId !== stored.profile.modelId || pilot.profile.effort !== stored.profile.effort) && `role model ${pilot.profile.modelId} ${pilot.profile.effort} is not ${stored.profile.modelId} ${stored.profile.effort}`,
    variantOf(pilot) !== variantOf(stored) && `variant ${variantOf(pilot)} is not ${variantOf(stored)}`,
  ].filter(Boolean);
  if (reasons.length || !target) throw new Error(`this pilot cannot replace runs of the stored result: ${reasons.join('; ')}`);
  return { stored: target, pilot: mode };
}
