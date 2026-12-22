// The level a run records (uroboros 1.5.0+): the `LEVEL: <n> — <size>[, hard work]` line intake's step 2 writes beside
// `SIZE:` and `WORK:` — the size counted 1 (small) to 4 (very large), plus 1 for hard work. The model questions mark by it.
import type { WorkType } from './model-protocol.ts';

const LEVEL_LINE = /^[\s>*-]*LEVEL(?::(?:\*\*)?|\*\*:)[ \t]*`?([1-5])\b/i;

/** The level a state file records last: a size changed mid-run records a new one. A bare `LEVEL:` is none. */
export function recordedLevel(state: string): number | undefined {
  const levels = state.split(/\r?\n/).flatMap((line) => LEVEL_LINE.exec(line)?.[1] ?? []);
  return levels.length ? Number(levels.at(-1)) : undefined;
}

/** What each size counts toward the level (intake protocol, step 2). */
const SIZE_COUNT: Record<string, number> = { small: 1, medium: 2, large: 3, 'very large': 4 };

/** The `LEVEL:` line a run records for a size and a type of work (`LEVEL: 4 — large, hard work`). */
export function levelLine(size: string, work: WorkType): string {
  const count = SIZE_COUNT[size];
  if (!count) throw new Error(`no level for the size "${size}"`);
  return `LEVEL: ${count + (work === 'hard' ? 1 : 0)} — ${size}${work === 'hard' ? ', hard work' : ''}`;
}
