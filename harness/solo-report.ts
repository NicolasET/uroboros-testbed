// The solo eval's part of summary.md: per idea, one column for the loop and one for the session with no plugin, and in each
// cell the median of the side's runs followed by every run, so the spread shows next to the number compared.
import { median } from './implement-report.ts';
import type { ModeResult } from './results.ts';
import type { SoloEval, SoloRun } from './solo-eval.ts';
import { addedProcess } from './solo-measure.ts';

type Pick = (r: SoloRun) => number | undefined;
type Measure = [name: string, pick: Pick, show: (n: number) => string];

const minutes = (ms: number) => (ms / 60000).toFixed(1);
const usd = (n: number) => n.toFixed(2);

const COST: Pick = (r) => r.costUsd;
const DURATION: Pick = (r) => r.durationMs;

const MEASURES: Measure[] = [
  ['cost (USD, estimate)', COST, usd],
  ['duration (min)', DURATION, minutes],
  ['output tokens', (r) => r.tokens.output, String],
  ['questions asked through `AskUserQuestion`', (r) => r.questionsAsked, String],
  ['turns that ended on a question, answered', (r) => r.turnReplies, String],
  ['subagents dispatched', (r) => r.subagents, String],
  ['files changed', (r) => r.changes?.files, String],
  ['lines added', (r) => r.changes?.added, String],
  ['lines removed', (r) => r.changes?.removed, String],
];

const mark = (ok: boolean) => (ok ? '✓' : '✗');

const PER_RUN: Array<[name: string, show: (r: SoloRun) => string]> = [
  ['hidden tests', (r) => (r.hidden ? `${r.hidden.passed}/${r.hidden.total}` : '-')],
  ['gate (test/typecheck/lint)', (r) => (r.gate ? [r.gate.test, r.gate.typecheck, r.gate.lint].map(mark).join('') : '-')],
  ['changed files outside `src/` and `test/`', (r) => (r.changes ? String(r.changes.elsewhere.length) : '-')],
  ['process files under `.uroboros/`', (r) => (r.changes ? String(r.changes.processFiles) : '-')],
  ['size the loop recorded', (r) => r.flow?.size ?? '-'],
  ['loop roles dispatched (implementer/reviewer/refuter/verifier)', (r) => (r.flow ? [r.flow.dispatches.implementer, r.flow.dispatches.reviewer, r.flow.dispatches.refuter, r.flow.dispatches.verifier].join('/') : '-')],
];

/** The median of the runs that have the measure, then each of those runs; a single run is shown alone. */
export function soloCell(runs: SoloRun[], pick: Pick, show: (n: number) => string): string {
  const values = runs.map(pick).filter((v): v is number => v !== undefined);
  if (!values.length) return '-';
  return values.length === 1 ? show(values[0]!) : `${show(median(values))} (${values.map(show).join(' · ')})`;
}

/** The solo side's median as a share of the loop's, e.g. `31%`; `-` when either side has no run or the loop's median is zero. */
export function share(loop: SoloRun[], solo: SoloRun[], pick: Pick): string {
  const of = (runs: SoloRun[]) => runs.map(pick).filter((v): v is number => v !== undefined);
  const [l, s] = [of(loop), of(solo)];
  if (!l.length || !s.length || median(l) === 0) return '-';
  return `${Math.round((median(s) / median(l)) * 100)}%`;
}

function ideaSection(entry: SoloEval['ideas'][number]): string[] {
  const runsOf = (arm: string): SoloRun[] => entry.arms.find((a) => a.arm === arm)?.runs ?? [];
  const columns = entry.arms.map((a) => ({ title: a.arm === 'loop' ? 'loop (the plugin)' : 'solo (no plugin)', runs: a.runs }));
  const lines = [`#### ${entry.idea}`, '', `| | ${columns.map((c) => c.title).join(' | ')} |`, `|---|${columns.map(() => '---|').join('')}`];
  for (const [name, pick, show] of MEASURES) lines.push(`| ${name} | ${columns.map((c) => soloCell(c.runs, pick, show)).join(' | ')} |`);
  for (const [name, show] of PER_RUN) lines.push(`| ${name} | ${columns.map((c) => c.runs.map(show).join(' · ') || '-').join(' | ')} |`);
  const pointIds = [...new Set(entry.arms.flatMap((a) => a.runs.flatMap((r) => r.points.map((p) => p.id))))];
  for (const id of pointIds) {
    const show = (r: SoloRun): string => {
      const p = r.points.find((x) => x.id === id);
      return p ? `${p.verdict} (${p.tests.passed}/${p.tests.total})` : '-';
    };
    lines.push(`| open point \`${id}\`: asked, told or silent (its hidden tests) | ${columns.map((c) => c.runs.map(show).join(' · ') || '-').join(' | ')} |`);
  }
  lines.push('', `Solo as a share of the loop, by the medians: cost ${share(runsOf('loop'), runsOf('solo'), COST)}, duration ${share(runsOf('loop'), runsOf('solo'), DURATION)}.`);

  const elsewhere = entry.arms.flatMap((a) => a.runs.map((r, i) => [`${a.arm} ${i + 1}`, r.changes?.elsewhere ?? []] as const)).filter(([, files]) => files.length);
  if (elsewhere.length) {
    lines.push('', 'Changed outside `src/` and `test/`:', '');
    for (const [run, files] of elsewhere) lines.push(`- ${run}: ${files.slice(0, 12).map((f) => `\`${f}\``).join(', ')}${files.length > 12 ? `, and ${files.length - 12} more` : ''}`);
  }
  const evidence = entry.arms.flatMap((a) => a.runs.flatMap((r, i) => r.points.map((p) => [`${a.arm} ${i + 1}`, p] as const)));
  if (evidence.length) {
    lines.push('', 'Open points, as the judge read them:', '');
    for (const [run, p] of evidence) lines.push(`- ${run} · \`${p.id}\` ${p.verdict} — ${p.evidence.replace(/\s+/g, ' ').slice(0, 400)}`);
  }
  // What fails the check on the solo side, named: the check alone does not say what a run started with.
  const added = entry.arms
    .filter((a) => a.arm === 'solo')
    .flatMap((a) => a.runs.map((r, i) => [`solo ${i + 1}`, r.loaded ? addedProcess(r.loaded).join(', ') : 'its start was not read'] as const))
    .filter(([, what]) => what);
  if (added.length) {
    lines.push('', 'A solo run started with a process of its own:', '');
    for (const [run, what] of added) lines.push(`- ${run}: ${what}`);
  }
  const errors = entry.arms.flatMap((a) => a.runs.map((r, i) => [`${a.arm} ${i + 1}`, r.error] as const)).filter(([, error]) => error);
  if (errors.length) {
    lines.push('', 'Errors:', '');
    for (const [run, error] of errors) lines.push(`- ${run}: \`${error}\``);
  }
  return lines;
}

export function soloSection(current: ModeResult): string[] {
  const failed = Object.entries(current.e2e.checks).filter(([, ok]) => !ok).map(([k]) => k);
  return [
    `End to end: ${failed.length ? `FAIL (${failed.join('; ')})` : 'pass'}. Each cell: the median, then every run. Both sides ran on the same model and effort, with the same user; a result of ${current.soloEval?.ideas[0]?.arms[0]?.runs.length ?? 0} run(s) per side shows a large difference, not a small one.`,
    '',
    ...(current.soloEval?.ideas ?? []).flatMap((entry) => [...ideaSection(entry), '']),
    `Sessions cost ${usd(current.costUsd)} USD and took ${minutes(current.durationMs)} min in all; the oracle, the user at the turn ends and the judge cost ${usd(current.harnessCostUsd)} USD more.`,
  ];
}
