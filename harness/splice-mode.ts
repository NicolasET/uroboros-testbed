// Grafting a pilot's runs into a stored mode (`npm run splice`): an eval case's runs measured again, or one run of an
// implement variant measured again in place of one that stopped. The mode's totals are recomputed from what each run's
// transcripts say it used, after checking that the stored totals and the pilot's are exactly that sum; the end-to-end
// checks come from the live loop's own functions. Everything else in the mode stays as stored.
import type { Replacement, ModeResult } from './results.ts';
import type { RunUsage } from './run-usage.ts';

/** Every case the pilot ran replaces that case's runs; or the pilot's one implement run replaces run `run` (1-based) of its variant. */
export type SpliceTarget = { kind: 'cases' } | { kind: 'run'; run: number };

export interface SpliceRequest {
  stored: ModeResult;
  pilot: ModeResult;
  target: SpliceTarget;
  /** What a run used, from the stored run directory or the pilot's, by its directory name (`clean-2`, `default-1`). */
  usage: (from: 'stored' | 'pilot', runName: string) => RunUsage;
  /** The live loop's end-to-end checks for the mode as it now stands. */
  checks: (mode: ModeResult) => Record<string, boolean>;
  provenance: Pick<Replacement, 'from' | 'why' | 'at'>;
}

export interface Spliced {
  result: ModeResult;
  /** The stored runs that were replaced, by directory name. */
  replaced: string[];
}

/** A run as the three evals store it: what splice adds up. */
interface EvalRun {
  costUsd: number;
  durationMs: number;
  error?: string;
  questionsAsked?: number;
}

/** A case of the reviewer or verifier eval, or a variant of an implement eval: runs named `<name>-<n>`. */
interface Group {
  name: string;
  planted?: boolean;
  expectFail?: boolean;
  runs: EvalRun[];
}

type Kind = 'review' | 'verify' | 'implement';

function evalOf(m: ModeResult): { kind: Kind; version: number; groups: Group[] } {
  if (m.reviewerEval) return { kind: 'review', version: m.reviewerEval.version, groups: m.reviewerEval.cases };
  if (m.verifierEval) return { kind: 'verify', version: m.verifierEval.version, groups: m.verifierEval.cases };
  if (m.implementEval) return { kind: 'implement', version: m.implementEval.version, groups: m.implementEval.variants };
  throw new Error(`${m.mode} holds no eval splice can graft into (reviewer, verifier or implement)`);
}

const round = (n: number): number => Math.round(n * 1e6) / 1e6;
const sameTokens = (a: ModeResult['tokens'], b: ModeResult['tokens']): boolean => a.input === b.input && a.output === b.output && a.cacheRead === b.cacheRead && a.cacheCreation === b.cacheCreation;

interface Placed {
  run: EvalRun;
  from: 'stored' | 'pilot';
  name: string;
}

/** The runs of a mode in order, each with the directory its transcripts are in. */
const placed = (groups: Group[], from: 'stored' | 'pilot'): Placed[] => groups.flatMap((g) => g.runs.map((run, i) => ({ run, from, name: `${g.name}-${i + 1}` })));

function totals(runs: Placed[], usage: SpliceRequest['usage']): Pick<ModeResult, 'costUsd' | 'durationMs' | 'tokens'> & { models: string[] } {
  const used = runs.map((r) => usage(r.from, r.name));
  return {
    costUsd: runs.reduce((n, r) => n + r.run.costUsd, 0),
    durationMs: runs.reduce((n, r) => n + r.run.durationMs, 0),
    tokens: used.reduce((t, u) => ({ input: t.input + u.tokens.input, output: t.output + u.tokens.output, cacheRead: t.cacheRead + u.tokens.cacheRead, cacheCreation: t.cacheCreation + u.tokens.cacheCreation }), { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }),
    models: [...new Set(used.flatMap((u) => u.models))],
  };
}

/** A mode whose totals are not the sum of its runs' transcripts cannot be recomputed faithfully: stop. */
function assertSum(m: ModeResult, runs: Placed[], usage: SpliceRequest['usage'], what: string): void {
  const t = totals(runs, usage);
  const wrong = [
    round(t.costUsd) !== round(m.costUsd) && `cost ${t.costUsd} ≠ ${m.costUsd}`,
    t.durationMs !== m.durationMs && `duration ${t.durationMs} ≠ ${m.durationMs}`,
    !sameTokens(t.tokens, m.tokens) && `tokens ${JSON.stringify(t.tokens)} ≠ ${JSON.stringify(m.tokens)}`,
    [...t.models].sort().join() !== [...m.models].sort().join() && `models ${t.models.join(',')} ≠ ${m.models.join(',')}`,
    runs.some((r) => round(usage(r.from, r.name).costUsd) !== round(r.run.costUsd)) && 'a run whose cost is not its transcripts’',
  ].filter(Boolean);
  if (wrong.length) throw new Error(`the ${what} ${m.mode} is not the sum of its runs' transcripts: ${wrong.join('; ')}`);
}

/** The stored errors less those of the replaced runs, then the pilot's under the names its runs now have. */
function errors(stored: string | undefined, pilot: string | undefined, dropped: string[], rename: (e: string) => string): string | undefined {
  const kept = (stored?.split(' | ') ?? []).filter((e) => !dropped.some((n) => e.startsWith(`${n}: `)));
  const all = [...kept, ...(pilot?.split(' | ') ?? []).map(rename)];
  return all.length ? all.join(' | ') : undefined;
}

export function spliceMode(req: SpliceRequest): Spliced {
  const { stored, pilot, target } = req;
  if (stored.mode !== pilot.mode) throw new Error(`the pilot measured ${pilot.mode}, not ${stored.mode}`);
  for (const [m, what] of [[stored, 'stored'], [pilot, 'pilot']] as const) {
    if (m.aborted || m.notApplicable) throw new Error(`the ${what} ${m.mode} was not measured (${m.aborted ?? m.notApplicable})`);
  }
  if (stored.replaced?.length) throw new Error(`the stored ${stored.mode} was already spliced (${stored.replaced.map((r) => r.what).join(', ')}): splice it from its own result once`);
  const s = evalOf(stored);
  const p = evalOf(pilot);
  if (s.kind !== p.kind || s.version !== p.version) throw new Error(`the pilot's ${p.kind} eval v${p.version} is not the stored ${s.kind} eval v${s.version}`);
  assertSum(stored, placed(s.groups, 'stored'), req.usage, 'stored');
  assertSum(pilot, placed(p.groups, 'pilot'), req.usage, 'pilot');

  const result = structuredClone(stored);
  const groups = evalOf(result).groups;
  const sources: Array<Array<Pick<Placed, 'from' | 'name'>>> = groups.map((g) => g.runs.map((_, i) => ({ from: 'stored' as const, name: `${g.name}-${i + 1}` })));
  const dropped: string[] = [];
  const replacements: Replacement[] = [];
  let rename = (e: string): string => e;
  let shareKnownZero: boolean;

  if (target.kind === 'cases') {
    if (s.kind === 'implement') throw new Error('an implement eval is spliced one run at a time: name the run it replaces');
    shareKnownZero = true;
    for (const pg of p.groups) {
      const at = groups.findIndex((g) => g.name === pg.name);
      const g = groups[at];
      if (!g) throw new Error(`the stored ${stored.mode} has no case ${pg.name}`);
      if (g.planted !== pg.planted || g.expectFail !== pg.expectFail) throw new Error(`case ${pg.name} is planted differently in the pilot`);
      dropped.push(...g.runs.map((_, i) => `${g.name}-${i + 1}`));
      g.runs = structuredClone(pg.runs);
      sources[at] = pg.runs.map((_, i) => ({ from: 'pilot', name: `${pg.name}-${i + 1}` }));
      // The reviewer eval's harness cost is its judge, which reads only planted cases; the verifier eval's is the oracle.
      shareKnownZero &&= s.kind === 'review' ? !g.planted : stored.harnessCostUsd === 0;
      replacements.push({ what: `case ${pg.name}`, ...req.provenance, harnessKept: false });
    }
  } else {
    if (s.kind !== 'implement') throw new Error(`a ${s.kind} eval is spliced by whole cases, not by one run`);
    const [pg, ...more] = p.groups;
    if (!pg || more.length || pg.runs.length !== 1) throw new Error('an implement pilot that replaces one run must hold one variant with one run');
    const at = groups.findIndex((g) => g.name === pg.name);
    const g = groups[at];
    if (!g) throw new Error(`the stored ${stored.mode} has no variant ${pg.name}`);
    if (!Number.isInteger(target.run) || target.run < 1 || target.run > g.runs.length) throw new Error(`variant ${g.name} has no run ${target.run} (it has ${g.runs.length})`);
    const name = `${g.name}-${target.run}`;
    dropped.push(name);
    g.runs[target.run - 1] = structuredClone(pg.runs[0]!);
    sources[at]![target.run - 1] = { from: 'pilot', name: `${pg.name}-1` };
    rename = (e) => e.replace(new RegExp(`^${pg.name}-1: `), `${name}: `);
    shareKnownZero = stored.harnessCostUsd === 0;
    replacements.push({ what: `run ${name}`, ...req.provenance, harnessKept: false });
  }

  const now = totals(
    groups.flatMap((g, gi) => g.runs.map((run, i) => ({ run, ...sources[gi]![i]! }))),
    req.usage,
  );
  result.costUsd = now.costUsd;
  result.durationMs = now.durationMs;
  result.tokens = now.tokens;
  // The stored order first, for the models still used; then any the pilot added.
  result.models = [...stored.models.filter((m) => now.models.includes(m)), ...now.models.filter((m) => !stored.models.includes(m))];
  // The oracle log keeps no cost per call, so the replaced runs' share of the harness stays unless it is known to be nothing.
  result.harnessCostUsd = stored.harnessCostUsd + pilot.harnessCostUsd;
  result.questionsAsked = s.kind === 'implement' ? groups.flatMap((g) => g.runs).reduce((n, r) => n + (r.questionsAsked ?? 0), 0) : stored.questionsAsked + pilot.questionsAsked;
  const error = errors(stored.error, pilot.error, dropped, rename);
  if (error) result.error = error;
  else delete result.error;
  const checks = req.checks(result);
  result.e2e = { pass: Object.values(checks).every(Boolean), checks };
  result.replaced = replacements.map((r) => ({ ...r, harnessKept: !shareKnownZero }));
  return { result, replaced: dropped };
}
