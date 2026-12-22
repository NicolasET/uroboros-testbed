// The matrix's table (`results/matrix/summary.md`): per role, every configuration on the same cases, with how sure the
// numbers are. "Lost nothing" alone punishes more runs — a model right 98% of the time misses at least one of 50 about 64%
// of the time —, so what decides is whether a configuration can be told apart from the best one at 95%.
import { CLEAN_IS_DATA } from './grid-verdict.ts';
import type { StoredConfig, StoredRun } from './matrix-store.ts';
import { caseKey } from './matrix-unit.ts';
import { median } from './orchestrator-tokens.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';
import { distinct, sumScores, wilson } from './statistics.ts';

export interface ReportRow {
  config: StoredConfig;
  hits: number;
  total: number;
  /** Clean copies: how many there were, and how many it found something in. */
  clean: number;
  falsePositives: number;
  /** Refuter only: real items still acting, false items refuted. */
  real?: { hits: number; total: number };
  refuted?: { hits: number; total: number };
  costUsd: number;
  medianMinutes: number;
  /** Cannot be told apart from the best rate of its role. */
  tied: boolean;
  /** The uroboros versions its runs come from. */
  versions: string[];
}

export interface RoleReport {
  role: VariantRole;
  /** The cases every configuration shown has runs of. */
  cases: string[];
  /** Cases left out because some configuration has none: a later model runs only the core. */
  leftOut: string[];
  rows: ReportRow[];
}

/** A role's measured runs of each case as it is today: the fingerprint of its latest run; older ones measured another case. */
function currentRuns(configs: StoredConfig[]): Map<StoredConfig, StoredRun[]> {
  const latest = new Map<string, StoredRun>();
  const measured = (c: StoredConfig) => c.runs.filter((r) => r.purpose === 'measure' && r.score);
  for (const run of configs.flatMap(measured)) {
    const known = latest.get(caseKey(run));
    if (!known || run.startedAt > known.startedAt) latest.set(caseKey(run), run);
  }
  return new Map(configs.map((c) => [c, measured(c).filter((r) => latest.get(caseKey(r))?.fingerprint.case === r.fingerprint.case)]));
}

function rowOf(config: StoredConfig, runs: StoredRun[]): Omit<ReportRow, 'tied'> {
  const { hits, total } = sumScores(runs.map((r) => r.score!));
  const clean = runs.filter((r) => r.score!.total === 0 && !CLEAN_IS_DATA[r.mode]);
  const items = runs.flatMap((r) => r.run.refute?.items ?? []);
  const of = (truth: string) => ({ hits: items.filter((i) => i.truth === truth && i.right).length, total: items.filter((i) => i.truth === truth).length });
  return {
    config, hits, total,
    clean: clean.length,
    falsePositives: clean.reduce((n, r) => n + r.score!.falsePositives, 0),
    ...(items.length ? { real: of('real'), refuted: of('false') } : {}),
    costUsd: runs.reduce((n, r) => n + r.costUsd, 0) / runs.length,
    medianMinutes: median(runs.map((r) => r.durationMs / 6000)) / 10,
    versions: [...new Set(runs.map((r) => r.uroboros))].sort(),
  };
}

export function reportRole(role: VariantRole, stored: StoredConfig[]): RoleReport | undefined {
  const runs = [...currentRuns(stored.filter((c) => c.role === role))].filter(([, r]) => r.length > 0);
  if (!runs.length) return undefined;
  const all = [...new Set(runs.flatMap(([, r]) => r.map(caseKey)))].sort();
  const cases = all.filter((c) => runs.every(([, r]) => r.some((x) => caseKey(x) === c)));
  const rows = runs.flatMap(([config, r]) => {
    const shared = r.filter((x) => cases.includes(caseKey(x)));
    return shared.length ? [rowOf(config, shared)] : [];
  });
  const rate = (r: { hits: number; total: number }) => (r.total ? r.hits / r.total : 0);
  const best = [...rows].sort((a, b) => rate(b) - rate(a) || b.total - a.total)[0];
  const marked = rows.map((r) => ({ ...r, tied: best !== undefined && !distinct(best, r) }));
  marked.sort((a, b) => Number(b.tied) - Number(a.tied) || a.costUsd - b.costUsd);
  return { role, cases, leftOut: all.filter((c) => !cases.includes(c)), rows: marked };
}

const percent = (n: number): string => `${Math.round(n * 100)}%`;
const share = (r: { hits: number; total: number } | undefined): string => (r?.total ? `${r.hits}/${r.total}` : '-');

function table(report: RoleReport): string {
  const refuter = report.role === 'refuter';
  const header = ['Model', 'Effort', 'Right', '95%', ...(refuter ? ['Real kept', 'False refuted'] : ['Clean copies with noise']), 'Cost per run', 'Median', 'Told apart from the best', 'uroboros'];
  const rows = report.rows.map((r) => {
    const { low, high } = wilson(r.hits, r.total);
    return [r.config.modelId, r.config.effort, share(r), `${percent(low)}–${percent(high)}`, ...(refuter ? [share(r.real), share(r.refuted)] : [r.clean ? `${r.falsePositives}/${r.clean}` : '-']),
      `$${r.costUsd.toFixed(2)}`, `${r.medianMinutes.toFixed(1)} min`, r.tied ? 'no' : 'yes, worse', r.versions.join(', ')];
  });
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

export function renderMatrix(stored: StoredConfig[]): string {
  const parts = VARIANT_ROLES.flatMap((role) => {
    const report = reportRole(role, stored);
    if (!report) return [];
    const left = report.leftOut.length ? `\n\nLeft out, since not every model ran them: ${report.leftOut.join(', ')}.` : '';
    return [`## ${role}\n\n${table(report)}\n\nCases: ${report.cases.join(', ') || 'none shared by every configuration yet'}.${left}`];
  });
  const intro = [
    '# Model matrix',
    'Per role, every configuration on the same cases: first the ones that cannot be told apart from the best rate at 95%, the cheapest first. Costs are list prices. Times are from Linux containers running several at a time: compare them within this table only.',
  ];
  return `${[...intro, ...(parts.length ? parts : ['Nothing measured yet.'])].join('\n\n')}\n`;
}
