// The oracle's exchanges a spliced pilot had, added to the stored result's oracle log after those already there: the
// replaced run's exchanges stay, since they happened; the pilot's follow, so the log holds every question each row asked.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Mode } from './config.ts';

/** Appends the pilot log's exchanges of `mode` to the result log; returns how many it added. */
export function appendPilotExchanges(pilotLog: string, resultLog: string, mode: Mode): number {
  if (!existsSync(pilotLog)) return 0;
  const fresh = readFileSync(pilotLog, 'utf8')
    .split('\n')
    .filter((line) => line && (JSON.parse(line) as { mode?: string }).mode === mode);
  if (!fresh.length) return 0;
  const kept = existsSync(resultLog) ? readFileSync(resultLog, 'utf8').split('\n').filter(Boolean) : [];
  writeFileSync(resultLog, [...kept, ...fresh].join('\n') + '\n');
  return fresh.length;
}
