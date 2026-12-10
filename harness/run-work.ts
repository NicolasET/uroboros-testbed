// The type of work a run recorded (uroboros 1.4.0+): the `WORK:` line intake writes beside `SIZE:` — in the intake draft
// (`.uroboros/intake.md`) while intake runs, copied to the feature's `loop-state.md` when intake ends and the draft is
// deleted. Read after the session, as data for the models eval: the mark it should carry is the cell of this type. The
// transcript's `work` event (model-questions.ts) reads the written text with the same parseWorkLine.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORK_TYPES, type WorkType } from './model-protocol.ts';

export interface RunWork {
  type: WorkType;
  /** The line as the run wrote it. */
  line: string;
}

/** The first `WORK:` line of a text whose first word after the label is a type of work (`WORK: hard`, `- **WORK:** feature`, `**WORK**: hard`); a bare `WORK:` with no type is none. */
export function parseWorkLine(text: string): RunWork | undefined {
  for (const raw of text.split(/\r?\n/)) {
    const m = /^[\s>*-]*WORK(?::(?:\*\*)?|\*\*:)[ \t]*([a-z]+)/i.exec(raw);
    const type = m?.[1]?.toLowerCase();
    if (type && (WORK_TYPES as readonly string[]).includes(type)) return { type: type as WorkType, line: raw.trim() };
  }
  return undefined;
}

/** The state file the run's marker names (`state_file`, relative to the workspace), if any. */
function markerStateFile(workspace: string): string | undefined {
  const marker = join(workspace, '.uroboros', 'active-run.json');
  if (!existsSync(marker)) return undefined;
  try {
    const stateFile = (JSON.parse(readFileSync(marker, 'utf8').replace(/^\uFEFF/, '')) as { state_file?: unknown }).state_file;
    return typeof stateFile === 'string' && stateFile ? join(workspace, stateFile) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The first value `parse` finds in the run's state: the state file the marker names first, then any feature's
 * `loop-state.md`, then the intake draft; undefined when none has one. Shared by every line intake's step 2 records.
 */
export function readFromRunState<T>(workspace: string, parse: (text: string) => T | undefined): T | undefined {
  const root = join(workspace, '.uroboros');
  if (!existsSync(root)) return undefined;
  const marked = markerStateFile(workspace);
  const states = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(root, d.name, 'loop-state.md'))
    .filter((p) => existsSync(p));
  for (const path of [...(marked ? [marked] : []), ...states, join(root, 'intake.md')]) {
    if (!existsSync(path)) continue;
    const found = parse(readFileSync(path, 'utf8'));
    if (found) return found;
  }
  return undefined;
}

/** The run's `WORK:` line, read as `readFromRunState` reads any line. */
export const readRunWork = (workspace: string): RunWork | undefined => readFromRunState(workspace, parseWorkLine);
