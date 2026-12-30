// What a rule of the plugin is worth: the same cases on the same model with the rule and without it. The plan asks for the
// runs neither store holds; the verdict says what they support — keep it, delete it, or not decided yet and what deciding
// would take. A run counts once, right only when all of it is: five runs of a case are not five cases, so a verdict speaks
// of the cases it names and of no others.
import { CLEAN_IS_DATA } from './grid-verdict.ts';
import type { StoredConfig, StoredRun } from './matrix-store.ts';
import { caseKey, configKey, type Fingerprint, type MatrixCase, type MatrixConfig, type MatrixUnit, type Purpose } from './matrix-unit.ts';
import type { RuleCase } from './rule-spec.ts';
import { difference, type Count } from './statistics.ts';

export const SIDES = ['with', 'without'] as const;
export type Side = (typeof SIDES)[number];
export const PURPOSE: Record<Side, Purpose> = { with: 'measure', without: 'without' };

export interface RuleInput {
  config: MatrixConfig;
  cases: RuleCase[];
  /** Each side has its own setting: the plugin's text is another. */
  fingerprint: Record<Side, (config: MatrixConfig, c: MatrixCase) => Fingerprint>;
  /** The rule's own store, and the matrix's, whose runs with the same fingerprints count for the side with the rule. */
  stored: StoredConfig[];
  runs: number;
}

/** The stored runs of one side that measured today's cases under today's setting. */
export function runsOf(side: Side, { config, cases, fingerprint, stored }: Omit<RuleInput, 'runs'>): StoredRun[] {
  const today = new Map(cases.map((c) => [caseKey(c), fingerprint[side](config, c)]));
  return stored
    .filter((s) => configKey(s) === configKey(config))
    .flatMap((s) => s.runs)
    .filter((r) => r.purpose === PURPOSE[side] && r.score !== undefined && today.get(caseKey(r))?.case === r.fingerprint.case && today.get(caseKey(r))?.setting === r.fingerprint.setting);
}

export interface RulePlan {
  /** Every case's first run on both sides, then every second one: cut short, it leaves both sides alike. */
  units: MatrixUnit[];
  reused: Record<Side, number>;
}

export function planRule(input: RuleInput): RulePlan {
  const reused = { with: 0, without: 0 };
  const units: MatrixUnit[] = [];
  const { role, family, modelId, effort } = input.config;
  for (const side of SIDES) {
    const have = runsOf(side, input);
    for (const { mode, case: name } of input.cases) {
      const mine = have.filter((r) => r.mode === mode && r.case === name).length;
      reused[side] += Math.min(mine, input.runs);
      for (let rep = mine + 1; rep <= input.runs; rep++) units.push({ role, family, modelId, effort, mode, case: name, rep, purpose: PURPOSE[side] });
    }
  }
  return { units: units.map((u, i) => [u, i] as const).sort(([a, i], [b, j]) => a.rep - b.rep || i - j).map(([u]) => u), reused };
}

export interface SideCounts {
  /** Runs of a case with a defect: how many were right whole. */
  right: Count;
  /** Runs of a clean copy: how many reported something where there was nothing. */
  noisy: Count;
  /** Runs per case, the fewest. */
  runs: number;
  costUsd: number;
}

function countsOf(runs: StoredRun[], cases: RuleCase[]): SideCounts {
  const planted = runs.filter((r) => r.score!.total > 0);
  const clean = runs.filter((r) => r.score!.total === 0 && !CLEAN_IS_DATA[r.mode]);
  return {
    right: { hits: planted.filter((r) => r.score!.hits === r.score!.total).length, total: planted.length },
    noisy: { hits: clean.filter((r) => r.score!.falsePositives > 0).length, total: clean.length },
    runs: Math.min(...cases.map((c) => runs.filter((r) => caseKey(r) === caseKey(c)).length)),
    costUsd: runs.length ? runs.reduce((sum, r) => sum + r.costUsd + r.harnessCostUsd, 0) / runs.length : 0,
  };
}

export type Verdict = 'keep' | 'delete' | 'undecided' | 'blind' | 'unfinished';

export interface Comparison {
  with: SideCounts;
  without: SideCounts;
  verdict: Verdict;
  /** One sentence: what the runs show. */
  says: string;
  /** The points the rule may still be adding at 95%, as a share. */
  hidden: number;
  /** Undecided only: runs per case on each side that would settle it if nothing changes; undefined when no reasonable number would. */
  toSettle?: number;
}

/** Past this many runs per case, more runs are not the way to decide. */
const MOST_RUNS = 200;
const points = (share: number): number => Math.ceil(share * 100 - 1e-9);
const of = ({ hits, total }: Count): string => `${hits} of ${total}`;

/** The runs per case after which two sides that go on as they are would be shown to differ by at most `margin`. */
function runsToSettle(a: SideCounts, b: SideCounts, planted: number, margin: number): number | undefined {
  const rate = (a.right.hits + b.right.hits) / (a.right.total + b.right.total);
  for (let runs = Math.min(a.runs, b.runs) + 1; runs <= MOST_RUNS; runs++) {
    const same = { hits: rate * runs * planted, total: runs * planted };
    if (difference(same, same).high <= margin) return runs;
  }
  return undefined;
}

/** `margin`: the share the rule may still be adding, unseen, for it to count as adding nothing. */
export function compareRule(input: RuleInput, margin: number): Comparison {
  const [a, b] = SIDES.map((side) => countsOf(runsOf(side, input), input.cases)) as [SideCounts, SideCounts];
  const adds = difference(a.right, b.right);
  // Fewer noisy copies with the rule is something it adds too.
  const quiets = a.noisy.total && b.noisy.total ? difference(b.noisy, a.noisy) : { low: -1, high: 1 };
  const base = { with: a, without: b, hidden: Math.max(0, adds.high) };
  const found = `right in ${of(a.right)} runs with it and ${of(b.right)} without`;
  const noise = `noise on ${of(a.noisy)} clean copies with it and ${of(b.noisy)} without`;
  if (Math.min(a.runs, b.runs) < 1) return { ...base, verdict: 'unfinished', says: 'a case has no run yet on one of the two sides' };
  if (adds.low > 0) return { ...base, verdict: 'keep', says: `the rule works: ${found}${quiets.high < 0 ? `; but it makes ${noise}` : ''}` };
  if (quiets.low > 0) return { ...base, verdict: 'keep', says: `the rule keeps the role from reporting what is not there: ${noise}` };
  if (adds.high < 0) return { ...base, verdict: 'delete', says: `the role does worse with the rule: ${found}` };
  if (quiets.high < 0) return { ...base, verdict: 'delete', says: `the rule finds no more and makes noise: ${found}; ${noise}` };
  if (!a.right.hits && !b.right.hits) return { ...base, verdict: 'blind', says: `these cases say nothing of the rule: ${found}. It needs a case the rule makes the role get right, or another model` };
  if (adds.high <= margin + 1e-9) return { ...base, verdict: 'delete', says: `the same with and without it: ${found}. On these cases it adds ${points(adds.high)} points at most` };
  const toSettle = runsToSettle(a, b, input.cases.filter((c) => c.planted).length, margin);
  return { ...base, verdict: 'undecided', says: `${a.right.hits / a.right.total === b.right.hits / b.right.total ? 'the same so far' : 'no difference shown yet'}: ${found}. It could still be adding up to ${points(adds.high)} points`, ...(toSettle ? { toSettle } : {}) };
}

export const VERDICT: Record<Verdict, string> = {
  keep: 'KEEP IT',
  delete: 'DELETE IT',
  undecided: 'NOT DECIDED',
  blind: 'CANNOT TELL WITH THESE CASES',
  unfinished: 'NOT FINISHED',
};

export interface RuleReport {
  name: string;
  why: string;
  words: number;
  uroboros: string;
  config: MatrixConfig;
  cases: RuleCase[];
  runs: Record<Side, StoredRun[]>;
  comparison: Comparison;
  margin: number;
}

/** `results/rules/<rule>/summary.md`: the verdict first, then every case on both sides. */
export function renderRule({ name, why, words, uroboros, config, cases, runs, comparison, margin }: RuleReport): string {
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const cell = (side: Side, c: RuleCase): string => {
    const mine = runs[side].filter((r) => caseKey(r) === caseKey(c));
    return c.planted ? `${mine.filter((r) => r.score!.hits === r.score!.total).length}/${mine.length} right` : `${mine.filter((r) => r.score!.falsePositives > 0).length}/${mine.length} with noise`;
  };
  return [
    `# ${name}`,
    `**${VERDICT[comparison.verdict]}** — ${comparison.says}.`,
    `${why} The rule is ${words} words long. Measured on uroboros ${uroboros}, the ${config.role} on ${config.modelId} at ${config.effort}; a rule counts as adding nothing when it can be adding ${points(margin)} points at most, at 95%. It speaks of these cases and this model alone.`,
    [row(['Case', 'With the rule', 'Without it']), row(['---', '---', '---']), ...cases.map((c) => row([caseKey(c) + (c.planted ? '' : ' (clean)'), cell('with', c), cell('without', c)])), row(['Cost per run', `$${comparison.with.costUsd.toFixed(2)}`, `$${comparison.without.costUsd.toFixed(2)}`])].join('\n'),
  ].join('\n\n') + '\n';
}
