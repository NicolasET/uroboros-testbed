// The matrix's table (`results/matrix/summary.md`): per role and level, every configuration on the same cases, with how sure
// the numbers are. "Lost nothing" alone punishes more runs — a model right 98% of the time misses at least one of 50 about 64%
// of the time —, so what decides is whether a configuration can be told apart from the best one at 95%, and how far behind
// it may still be. Five runs of a defect are not five defects: the intervals count what the runs are worth (statistics.ts).
import { CLEAN_IS_DATA } from './grid-verdict.ts';
import type { StoredConfig, StoredRun } from './matrix-store.ts';
import { levelOf } from './matrix-level.ts';
import { caseKey } from './matrix-unit.ts';
import { median } from './orchestrator-tokens.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';
import { difference, distinct, effective, intraclass, sumScores, wilson, type Count, type Interval } from './statistics.ts';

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
  /** The 95% interval of its rate. */
  interval: Interval;
  /** Implementer only: runs that ended complete with every hidden test passing, and the mean of its dispatches. */
  finished?: Count;
  dispatches?: number;
  /** Cannot be told apart from the best rate of its role. */
  tied: boolean;
  /** How far behind the best rate it may be, at 95%. */
  behind: number;
  /** The uroboros versions its runs come from. */
  versions: string[];
}

export interface RoleReport {
  role: VariantRole;
  /** The cases every configuration shown has runs of. */
  cases: string[];
  /** Whether the intervals speak of other cases like these: with fewer than three they speak of these alone. */
  general: boolean;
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

/** With fewer cases than this nothing can be said of cases not measured: the runs are then what is counted. */
const CASES_TO_GENERALIZE = 3;

/** What a configuration's answers are grouped by: its cases, or its runs when there are too few cases. */
function clustersOf(runs: StoredRun[], general: boolean): Count[] {
  const groups = new Map<string, Count[]>();
  runs.forEach((r, i) => {
    if (!r.score!.total) return;
    const key = general ? caseKey(r) : String(i);
    groups.set(key, [...(groups.get(key) ?? []), r.score!]);
  });
  return [...groups.values()].map(sumScores);
}

function rowOf(config: StoredConfig, runs: StoredRun[]): Omit<ReportRow, 'tied' | 'behind' | 'interval'> {
  const { hits, total } = sumScores(runs.map((r) => r.score!));
  const clean = runs.filter((r) => r.score!.total === 0 && !CLEAN_IS_DATA[r.mode]);
  const items = runs.flatMap((r) => r.run.refute?.items ?? []);
  const built = runs.filter((r) => r.score!.finished !== undefined && r.run.implement);
  const of = (truth: string) => ({ hits: items.filter((i) => i.truth === truth && i.right).length, total: items.filter((i) => i.truth === truth).length });
  return {
    config, hits, total,
    clean: clean.length,
    falsePositives: clean.reduce((n, r) => n + r.score!.falsePositives, 0),
    ...(items.length ? { real: of('real'), refuted: of('false') } : {}),
    ...(built.length ? { finished: { hits: built.filter((r) => r.score!.finished).length, total: built.length }, dispatches: built.reduce((n, r) => n + r.run.implement!.dispatches, 0) / built.length } : {}),
    costUsd: runs.reduce((n, r) => n + r.costUsd, 0) / runs.length,
    medianMinutes: median(runs.map((r) => r.durationMs / 6000)) / 10,
    versions: [...new Set(runs.map((r) => r.uroboros))].sort(),
  };
}

/** A role's table, on the cases of one level or on all of them. */
export function reportRole(role: VariantRole, stored: StoredConfig[], level?: number): RoleReport | undefined {
  const runs = [...currentRuns(stored.filter((c) => c.role === role))]
    .map(([config, r]) => [config, r.filter((x) => level === undefined || levelOf(x) === level)] as const)
    .filter(([, r]) => r.length > 0);
  if (!runs.length) return undefined;
  const all = [...new Set(runs.flatMap(([, r]) => r.map(caseKey)))].sort();
  const cases = all.filter((c) => runs.every(([, r]) => r.some((x) => caseKey(x) === c)));
  const shared = runs.map(([config, r]) => [config, r.filter((x) => cases.includes(caseKey(x)))] as const).filter(([, r]) => r.length > 0);
  const planted = new Set(shared.flatMap(([, r]) => r.filter((x) => x.score!.total > 0).map(caseKey)));
  const general = planted.size >= CASES_TO_GENERALIZE;
  const clusters = shared.map(([, r]) => clustersOf(r, general));
  const icc = intraclass(clusters);
  const rows = shared.map(([config, r], i) => ({ ...rowOf(config, r), worth: effective(clusters[i]!, icc) }));
  const rate = (r: Count) => (r.total ? r.hits / r.total : 0);
  const best = [...rows].sort((a, b) => rate(b) - rate(a) || b.total - a.total)[0];
  const marked: ReportRow[] = rows.map(({ worth, ...r }) => ({ ...r, interval: wilson(worth.hits, worth.total), tied: best !== undefined && !distinct(best.worth, worth), behind: best ? Math.max(0, difference(best.worth, worth).high) : 0 }));
  marked.sort((a, b) => Number(b.tied) - Number(a.tied) || a.costUsd - b.costUsd);
  return { role, cases, general, leftOut: all.filter((c) => !cases.includes(c)), rows: marked };
}

const percent = (n: number): string => `${Math.round(n * 100)}%`;
const share = (r: Count | undefined): string => (r?.total ? `${r.hits}/${r.total}` : '-');

function table(report: RoleReport): string {
  const refuter = report.role === 'refuter';
  const built = report.rows.some((r) => r.finished);
  const extra = refuter ? ['Real kept', 'False refuted'] : report.role === 'implementer' ? (built ? ['Ended whole', 'Dispatches'] : []) : ['Clean copies with noise'];
  const header = ['Model', 'Effort', built ? 'First build' : 'Right', '95%', ...extra, 'Cost per run', 'Median', 'Told apart from the best', 'Behind it, at most', 'uroboros'];
  const rows = report.rows.map((r) => {
    const { low, high } = r.interval;
    const cells = refuter ? [share(r.real), share(r.refuted)] : report.role === 'implementer' ? (built ? [share(r.finished), (r.dispatches ?? 0).toFixed(1)] : []) : [r.clean ? `${r.falsePositives}/${r.clean}` : '-'];
    return [r.config.modelId, r.config.effort, share(r), `${percent(low)}–${percent(high)}`, ...cells,
      `$${r.costUsd.toFixed(2)}`, `${r.medianMinutes.toFixed(1)} min`, r.tied ? 'no' : 'yes, worse', `${Math.ceil(r.behind * 100)} points`, r.versions.join(', ')];
  });
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

/** The loss against the best that a recommendation may still hide. */
const TOLERATED = 0.05;

/** What the table supports: the cheapest configuration shown to lose little, or how far that is from being shown. */
export function recommendation(report: RoleReport): string {
  const tied = report.rows.filter((r) => r.tied);
  const shown = [...tied].filter((r) => r.behind <= TOLERATED + 1e-9).sort((a, b) => a.costUsd - b.costUsd)[0];
  const name = (r: ReportRow) => `${r.config.modelId} at ${r.config.effort}`;
  const scope = report.general ? '' : ' Fewer than three cases: this speaks of these cases alone.';
  if (shown) return `Cheapest shown to be at most 5 points behind the best: ${name(shown)}.${scope}`;
  return `No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, ${name(tied[0]!)}, may be up to ${Math.ceil(tied[0]!.behind * 100)} points behind.${scope}`;
}

export function renderMatrix(stored: StoredConfig[]): string {
  const levels = (role: VariantRole) => [...new Set(stored.filter((c) => c.role === role).flatMap((c) => c.runs.map(levelOf)))].sort();
  const parts = VARIANT_ROLES.flatMap((role) => levels(role).flatMap((level) => {
    const report = reportRole(role, stored, level);
    if (!report?.rows.length) return [];
    const left = report.leftOut.length ? `\n\nLeft out, since not every model ran them: ${report.leftOut.join(', ')}.` : '';
    return [`## ${role}, level ${level}\n\n${table(report)}\n\n${recommendation(report)}\n\nCases: ${report.cases.join(', ') || 'none shared by every configuration yet'}.${left}`];
  }));
  const intro = [
    '# Model matrix',
    'Per role and level, every configuration on the same cases: first the ones that cannot be told apart from the best rate at 95%, the cheapest first. The level is the one uroboros gives the feature. Runs of one case are alike, so the intervals count for less than their number. Costs are list prices. Times are from Linux containers running several at a time: compare them within this table only.',
  ];
  return `${[...intro, ...(parts.length ? parts : ['Nothing measured yet.'])].join('\n\n')}\n`;
}
