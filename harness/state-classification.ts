// The type of work and the level of a state file the harness writes for a resumed run (uroboros 1.5.0+). Intake's step 2
// records `SIZE:`, `WORK:` and `LEVEL:` together, and a run started in 1.5.0 always has all three: one whose state file
// lacks them reads as a run started before 1.5.0, which the resume protocol classifies again. The fixed state files keep
// the shape of an earlier version, so the harness adds the two lines — with the type and level the maintainer fixed for
// each scenario — only for the versions that record them. A variant may also give the size as the user would
// (`set by the user`): the very large route of the implement eval.
import type { WorkType } from './model-protocol.ts';
import { levelOf } from './run-level.ts';
import { atLeast, MARKS_BY_LEVEL_FROM } from './versions.ts';

export interface StateClassification {
  work: WorkType;
  /** The `WORK:` line the run would have recorded. */
  workLine: string;
  /** A size the user gave, replacing the one the run recorded. */
  userSize?: 'very large';
}

const SIZE_LINE = /^SIZE: (very large|small|medium|large) — (.+?) \((set by [^)]*)\)[ \t]*$/m;

/** The state file with its `WORK:` and `LEVEL:` lines after `SIZE:` when the version records them; earlier versions' state is left as it is. */
export function classifiedState(state: string, version: string, classification: StateClassification): string {
  if (!atLeast(version, MARKS_BY_LEVEL_FROM)) {
    if (classification.userSize) throw new Error(`uroboros ${version} has no ${classification.userSize} size`);
    return state;
  }
  if (/^(WORK|LEVEL):/m.test(state)) throw new Error('the state file already records a type of work or a level');
  const m = SIZE_LINE.exec(state);
  if (!m) throw new Error('the state file records no SIZE line');
  const size = classification.userSize ?? m[1]!;
  const sizeLine = classification.userSize ? `SIZE: ${size} — ${m[2]} (set by the user)` : m[0].trimEnd();
  const lines = [sizeLine, classification.workLine, levelOf(size, classification.work).line];
  return state.replace(m[0], lines.join('\n'));
}
