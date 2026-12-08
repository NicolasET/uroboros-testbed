import type { Mode } from './config.ts';
import { verdictFor } from './grid-verdict.ts';
import type { RunResult } from './results.ts';
import type { VariantRole } from './role-variant.ts';

/** The roles a mode measures when every role runs on the role model: a baseline cell is read for each of them. */
const ROLES_OF_MODE: Partial<Record<Mode, VariantRole[]>> = {
  review: ['reviewer', 'refuter'],
  'review-hard': ['reviewer', 'refuter'],
  verify: ['verifier'],
  'verify-hard': ['verifier'],
  implement: ['implementer'],
  'implement-hard': ['implementer'],
  default: ['orchestrator'],
  medium: ['orchestrator'],
};

/** One line of the grid's table: one role, model and effort on one mode. */
export interface GridRow {
  role: VariantRole;
  model: string;
  effort: string;
  mode: Mode;
  pilot: boolean;
  lostNothing: boolean;
  lost: string;
  detail: string;
  costUsd: number;
  minutes: number;
}

/** The rows a cell's result gives: its variant's role on each mode it ran, or, for a baseline, every role each mode measures. */
export function cellRows(run: RunResult, pilot: boolean): GridRow[] {
  const variant = run.variant;
  const model = variant ? variant.modelId : run.profile.modelId;
  const effort = variant ? variant.effort : run.profile.effort;
  return run.modes.flatMap((m) =>
    (variant ? [variant.role] : (ROLES_OF_MODE[m.mode] ?? [])).map((role) => {
      const verdict = verdictFor(role, m);
      return {
        role,
        model,
        effort,
        mode: m.mode,
        pilot,
        lostNothing: verdict.lost.length === 0,
        lost: verdict.lost.join('; '),
        detail: verdict.detail,
        costUsd: m.costUsd + m.harnessCostUsd,
        minutes: m.durationMs / 60000,
      };
    }),
  );
}

/** The rows as a markdown table. */
export function renderRows(rows: GridRow[]): string {
  const head = '| role | model | effort | mode | kind | lost nothing | lost | detail | cost (USD) | min |\n|---|---|---|---|---|---|---|---|---|---|';
  const body = rows.map((r) => `| ${r.role} | ${r.model} | ${r.effort} | ${r.mode} | ${r.pilot ? 'pilot' : 'full'} | ${r.lostNothing ? 'yes' : 'no'} | ${r.lost || '-'} | ${r.detail} | ${r.costUsd.toFixed(2)} | ${r.minutes.toFixed(1)} |`);
  return [head, ...body].join('\n');
}
