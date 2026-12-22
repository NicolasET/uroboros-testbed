// The records a measured version keeps in a state file and the fixed ones, written in an earlier version's shape, lack. A
// run whose state lacks them reads as one started before them, which the resume protocol completes with these same lines
// (resume protocol, Runs from earlier versions); the harness writes them, so every role finds the state its version leaves.
// A state is either `building` (an implementer already reported: the reviewer's and the verifier's evals), a run started on
// the version its `UROBOROS:` line names, or `planned` (before the first implementer: the implement evals), one started on
// the measured version. Versions before 1.5.0 keep the state they were measured with.
import type { WorkType } from './model-protocol.ts';
import { levelLine } from './run-level.ts';
import { ACCEPTANCE_TESTS_FROM, atLeast, GUARANTEES_FROM, MARKS_BY_LEVEL_FROM } from './versions.ts';

export interface FixedWork {
  type: WorkType;
  /** What follows the type on the `WORK:` line: the signal and its fact, or that there is none. */
  why: string;
}

/** The type of work of each fixed feature, which with its size sets the level its evals stand for. */
export const PAUSE_WORK: FixedWork = { type: 'feature', why: 'no signal of the list' };
export const ORDERS_WORK: FixedWork = { type: 'feature', why: 'no signal of the list' };
export const MIGRATION_WORK: FixedWork = { type: 'hard', why: 'Migration of stored data: the listings stored in data/listings.csv move to JSON Lines' };

const SIZE_LINE = /^SIZE: (very large|small|medium|large) — .+? (\(set by [^)]*\))[ \t]*$/m;

/** The state file as the measured version leaves it. */
export function versionedState(state: string, version: string, work: FixedWork, stage: 'building' | 'planned'): string {
  if (!atLeast(version, MARKS_BY_LEVEL_FROM)) return state;
  if (/^(WORK|LEVEL|GUARANTEES|BREAKERS|ACCEPTANCE TESTS):/m.test(state)) throw new Error('the state file already records what the version adds');
  const size = SIZE_LINE.exec(state);
  if (!size) throw new Error('the state file records no SIZE line');
  const building = stage === 'building';
  const added = [
    ...(atLeast(version, GUARANTEES_FROM)
      ? [building ? `GUARANTEES: none — started before ${GUARANTEES_FROM}` : `GUARANTEES: none — no promise about occurrences one after another ${size[2]}`, 'BREAKERS: none']
      : []),
    size[0].trimEnd(),
    `WORK: ${work.type} — ${work.why} ${size[2]}`,
    levelLine(size[1]!, work.type),
    ...(building && atLeast(version, ACCEPTANCE_TESTS_FROM) ? ['ACCEPTANCE TESTS: none — the build had started'] : []),
  ];
  const completed = state.replace(size[0], () => added.join('\n'));
  return building ? completed.replace(/^(UROBOROS: \S+)[ \t]*$/m, `$1; resumed on ${version} at round 1`) : completed;
}
