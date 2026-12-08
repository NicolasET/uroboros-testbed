// Where a stored result's transcripts are: a result records when each mode started, and every run writes its
// transcripts under `runs/<label>-<stamp>/`, the stamp being when the run started.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The start time a run directory's name carries (`1.3.0-2026-12-07T20-08-47-762Z` → `2026-12-07T20:08:47.762Z`), for this label only. */
export function runStart(name: string, label: string): string | undefined {
  if (!name.startsWith(`${label}-`)) return undefined;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/.exec(name.slice(label.length + 1));
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z` : undefined;
}

/**
 * The run directory a stored mode was measured in: of the label's runs that hold the mode's directory, the last one to
 * start before the mode did. A later run of the same mode replaced the result, so it is the one the result holds.
 */
export function storedRunDir(runsDir: string, label: string, mode: string, modeStartedAt: string): string {
  const candidates = readdirSync(runsDir)
    .map((name) => ({ name, start: runStart(name, label) }))
    .filter((r): r is { name: string; start: string } => r.start !== undefined && r.start <= modeStartedAt && existsSync(join(runsDir, r.name, mode)))
    .sort((a, b) => a.start.localeCompare(b.start));
  const found = candidates.at(-1);
  if (!found) throw new Error(`no run of ${label} holds ${mode} started by ${modeStartedAt}`);
  return join(runsDir, found.name);
}
