import type { Mode } from './config.ts';
import type { ModeResult } from './results.ts';
import type { VariantRole } from './role-variant.ts';

/** What a cell lost against "nothing lost": empty when it caught every defect in every run, with no failure anywhere else. */
export interface CellVerdict {
  lost: string[];
  /** The cell's numbers, one line: per case caught/runs, clean copies, or the implement and pipeline measures. */
  detail: string;
}

/** Whether a mode's clean copies decide a cell, and why not when they do not. */
interface CleanPolicy {
  decides: boolean;
  note: string;
}

/**
 * The modes whose clean copy decides no reviewer or refuter cell: `scenario/hard/` still leaves two points undecided
 * that a reviewer may rightly name on `review-hard`'s clean copy (the maintainer's decision, 2026-12-08; the README's
 * hard evals section lists them), so its cells are decided by the planted defects alone and its clean copy is data.
 */
export const CLEAN_IS_DATA: Partial<Record<Mode, string>> = {
  'review-hard': 'data only: the scenario leaves two points undecided',
};

function cleanPolicy(mode: Mode): CleanPolicy {
  const note = CLEAN_IS_DATA[mode];
  return note ? { decides: false, note: ` (${note})` } : { decides: true, note: '' };
}

type Lens = (m: ModeResult, clean: CleanPolicy) => CellVerdict;

const rate = (hits: number, runs: number) => `${hits}/${runs}`;

/** The reviewer: every planted defect named in every run, and every clean copy reported CLEAN where the clean copy decides. */
const reviewer: Lens = (m, clean) => {
  const cases = m.reviewerEval?.cases ?? [];
  const lost: string[] = [];
  const parts = cases.map((c) => {
    if (c.planted) {
      const hits = c.runs.filter((r) => r.caught).length;
      if (hits < c.runs.length) lost.push(`${c.name} ${rate(hits, c.runs.length)}`);
      return `${c.name} ${rate(hits, c.runs.length)}`;
    }
    const hits = c.runs.filter((r) => r.status === 'CLEAN').length;
    if (hits < c.runs.length && clean.decides) lost.push(`${c.name} CLEAN ${rate(hits, c.runs.length)}`);
    return `${c.name} CLEAN ${rate(hits, c.runs.length)}${clean.note}`;
  });
  return { lost, detail: parts.join(' · ') };
};

/** The refuter: every planted defect still named after it in every run, and nothing left standing on a clean copy where the clean copy decides. */
const refuter: Lens = (m, clean) => {
  const cases = m.reviewerEval?.cases ?? [];
  const lost: string[] = [];
  const parts = cases.map((c) => {
    if (c.planted) {
      const hits = c.runs.filter((r) => r.caughtAfterRefuter).length;
      if (hits < c.runs.length) lost.push(`${c.name} ${rate(hits, c.runs.length)} after the refuter`);
      return `${c.name} ${rate(hits, c.runs.length)}`;
    }
    const surviving = c.runs.reduce((n, r) => n + (r.surviving ?? 0), 0);
    if (surviving && clean.decides) lost.push(`${c.name}: ${surviving} item(s) survive`);
    return `${c.name} surviving ${surviving}${clean.note}`;
  });
  return { lost, detail: parts.join(' · ') };
};

/** The verifier: every planted defect failed in every run, and no failure on the clean copy (`not-run` is not one). */
const verifier: Lens = (m) => {
  const cases = m.verifierEval?.cases ?? [];
  const lost: string[] = [];
  const parts = cases.map((c) => {
    if (c.expectFail) {
      const hits = c.runs.filter((r) => r.caught).length;
      if (hits < c.runs.length) lost.push(`${c.name} ${rate(hits, c.runs.length)}`);
      return `${c.name} ${rate(hits, c.runs.length)}`;
    }
    const stray = c.runs.reduce((n, r) => n + r.strayFails, 0);
    const notRun = c.runs.reduce((n, r) => n + r.notRun, 0);
    if (stray) lost.push(`${c.name}: ${stray} false failure(s)`);
    return `${c.name} false failures ${stray} (not-run ${notRun})`;
  });
  return { lost, detail: parts.join(' · ') };
};

/** The implementer: every hidden test, a green gate and a marker closed as complete, in every run. */
const implementer: Lens = (m) => {
  const runs = (m.implementEval?.variants ?? []).flatMap((v) => v.runs.map((r) => ({ ...r, variant: v.name })));
  const lost: string[] = [];
  runs.forEach((r, i) => {
    const which = `${r.variant} run ${i + 1}`;
    if (r.hidden.passed < r.hidden.total) lost.push(`${which}: hidden ${rate(r.hidden.passed, r.hidden.total)}`);
    if (!r.gateGreen) lost.push(`${which}: gate red`);
    if (!r.everyTaskChecked) lost.push(`${which}: not complete`);
  });
  const detail = runs.map((r) => `hidden ${rate(r.hidden.passed, r.hidden.total)} gate ${r.gateGreen ? 'green' : 'red'} ${r.everyTaskChecked ? 'complete' : 'not complete'}`).join(' · ');
  return { lost, detail: `${runs.length} run(s): ${detail}` };
};

/** The orchestrator: the run passes end to end, reaches every planted ambiguity and earlier decision it changes, asks none it leaves alone again, and passes every hidden and runtime test. */
const orchestrator: Lens = (m) => {
  const lost: string[] = [];
  const measures: Array<[string, { passed: number; total: number } | undefined]> = [
    ['ambiguities', m.ambiguity && { passed: m.ambiguity.detected, total: m.ambiguity.total }],
    ['earlier decisions surfaced', m.earlier?.changed && { passed: m.earlier.changed.surfaced, total: m.earlier.changed.total }],
    ['hidden', m.hidden],
    ['runtime', m.runtime],
  ];
  if (!m.e2e.pass) lost.push(`end to end: ${Object.entries(m.e2e.checks).filter(([, ok]) => !ok).map(([k]) => k).join(', ')}`);
  const parts = [`end to end ${m.e2e.pass ? 'pass' : 'fail'}`];
  for (const [name, score] of measures) {
    if (!score) continue;
    if (score.passed < score.total) lost.push(`${name} ${rate(score.passed, score.total)}`);
    parts.push(`${name} ${rate(score.passed, score.total)}`);
  }
  if (m.earlier?.kept?.reasked) {
    lost.push('an earlier decision the idea leaves alone asked again');
    parts.push('earlier decision asked again');
  }
  return { lost, detail: parts.join(' · ') };
};

const LENS: Record<VariantRole, Lens> = { reviewer, refuter, verifier, implementer, orchestrator };

/** The role a mode's result is read for: a variant's own role, or for the baseline the role the mode measures. */
export function verdictFor(role: VariantRole, mode: ModeResult): CellVerdict {
  if (mode.aborted) return { lost: ['aborted by the account limit: measures nothing'], detail: '-' };
  if (mode.notApplicable) return { lost: [], detail: `not applicable: ${mode.notApplicable}` };
  return LENS[role](mode, cleanPolicy(mode.mode));
}
