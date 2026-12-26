// The level of uroboros's question marks each case of the matrix stands for: the one the plugin's own intake records for the
// feature when a full run of it exists, otherwise the one its state file gives (uroboros README, "Which model the question
// marks"). The pause-listing idea is level 4 on 1.20.0 — large, hard work, since it changes who may change a listing's
// status — in 52 of the matrix's 60 full runs, though the state files of the role evals on it say medium.
import type { Mode } from './config.ts';
import type { MatrixCase } from './matrix-unit.ts';

const LEVELS: Partial<Record<Mode, number>> = {
  review: 4,
  verify: 4,
  default: 4,
  'review-hard': 4,
  'verify-hard': 4,
  'implement-hard': 4,
  // Its lists stand on the pause feature and on the migration.
  refute: 4,
  implement: 3,
  medium: 2,
};

export function levelOf(c: MatrixCase): number {
  const level = LEVELS[c.mode];
  if (level === undefined) throw new Error(`no level for the ${c.mode} mode`);
  return level;
}
