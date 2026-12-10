// The level a run recorded (uroboros 1.5.0+): the `LEVEL: <n> — <size>[, hard work]` line intake's step 2 writes beside
// `SIZE:` and `WORK:` — the size counted 1 (small) to 4 (very large), plus 1 for hard work. The model questions mark by
// the ladder of Recommended choices at this level. Read like the `WORK:` line (run-work.ts): from the run's state after
// the session, and from the written text in the transcript (model-questions.ts).
import { readFromRunState } from './run-work.ts';

export interface RunLevel {
  level: number;
  /** The line as the run wrote it. */
  line: string;
}

const LEVEL_LINE = /^[\s>*-]*LEVEL(?::(?:\*\*)?|\*\*:)[ \t]*`?([1-5])\b/i;

/** The first `LEVEL:` line of a text that names a level from 1 to 5 (`LEVEL: 3 — large`, `- **LEVEL:** 4 — large, hard work`); a bare `LEVEL:` is none. */
export function parseLevelLine(text: string): RunLevel | undefined {
  for (const raw of text.split(/\r?\n/)) {
    const m = LEVEL_LINE.exec(raw);
    if (m) return { level: Number(m[1]), line: raw.trim() };
  }
  return undefined;
}

/** The level a state file records last: a size changed mid-run records a new one. */
export function recordedLevel(state: string): number | undefined {
  const levels = state.split(/\r?\n/).flatMap((line) => parseLevelLine(line)?.level ?? []);
  return levels.at(-1);
}

/** The run's `LEVEL:` line, read where `readFromRunState` reads any line of intake's step 2. */
export const readRunLevel = (workspace: string): RunLevel | undefined => readFromRunState(workspace, parseLevelLine);

/** The level the run's state records now, its last `LEVEL:` line: what a model question arriving now is marked by. */
export const readLevelNow = (workspace: string): number | undefined => readFromRunState(workspace, recordedLevel);

/** What each size counts toward the level (intake protocol, step 2). */
const SIZE_COUNT: Record<string, number> = { small: 1, medium: 2, large: 3, 'very large': 4 };

/** The level a size and a type of work give, and the `LEVEL:` line a run records for them (`LEVEL: 4 — large, hard work`). */
export function levelOf(size: string, work: 'feature' | 'hard'): RunLevel {
  const count = SIZE_COUNT[size];
  if (!count) throw new Error(`no level for the size "${size}"`);
  const level = count + (work === 'hard' ? 1 : 0);
  return { level, line: `LEVEL: ${level} — ${size}${work === 'hard' ? ', hard work' : ''}` };
}
