// How a reviewer eval scores one run: the LOOP-REVIEW-FINDINGS report parsed into status and items, the judge's verdict
// on whether an item names the planted defect, and from 0.29.0 what survives step C's refuter. The same code scores a
// run as it ends (`runReviewerEval`) and again from its stored transcripts (`npm run rescore`): only how the judge is
// asked and how the refuter's results are obtained differ, and those come in through a `ReviewScorer`.
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';

/** Refuter reasons that drop an item: it is neither asked nor folded. `decided` and `discoverable` are folded, so the item still acts. */
const DROPPING = new Set(['unreachable', 'no-outcome', 'not-this-run']);

/** One finding or risk of a LOOP-REVIEW-FINDINGS report, as step C splits them. */
export interface ReviewItem {
  id: string;
  weight?: string;
  /** A `derived_from:` finding is folded without the refuter, as a `proof` one is fixed without it. */
  derived: boolean;
  /** The item's lines verbatim, for the refuter's `FINDINGS:`. */
  text: string;
}

export interface ReviewRun {
  reported: boolean;
  status?: string;
  findings: number;
  risks: number;
  /** Defect cases only: the judge found a finding or risk that names the planted defect. */
  caught?: boolean;
  judgeEvidence?: string;
  /** The ids of the items the judge says name the defect. */
  judgeIds?: string[];
  /** From 0.29.0: the items still acting after the refuter — not sent to it (`proof`, `derived_from`), or not dropped by it. */
  surviving?: number;
  /** From 0.29.0, defect cases: an item naming the defect survived the refuter. */
  caughtAfterRefuter?: boolean;
  /** From 0.29.0: the refuter returned its results (or had nothing to refute). */
  refuterReported?: boolean;
  /** The case's gate (test, typecheck, lint) was green, as every case requires. */
  gateGreen: boolean;
  /** The working tree differed after the session. */
  touched: boolean;
  costUsd: number;
  durationMs: number;
  error?: string;
}

/** The findings and risks of one LOOP-REVIEW-FINDINGS report, each with its lines verbatim. */
export function parseItems(report: string): ReviewItem[] {
  const items: ReviewItem[] = [];
  let current: { id: string; lines: string[] } | undefined;
  const close = () => {
    if (!current) return;
    const text = current.lines.join('\n');
    items.push({ id: current.id, weight: /^\s*weight:\s*(\w+)/m.exec(text)?.[1], derived: /^\s*derived_from:\s*\S/m.test(text), text });
  };
  for (const line of report.split(/\r?\n/)) {
    const id = /^\s*-\s*id:\s*([FR]\d+)\b/.exec(line);
    if (id?.[1]) {
      close();
      current = { id: id[1], lines: [line] };
    } else if (/^[a-z_]+:/.test(line) || line.trim() === '```') {
      close();
      current = undefined;
    } else if (current) {
      current.lines.push(line);
    }
  }
  close();
  return items;
}

/** The items step C sends to the refuter: every one but a `proof` finding (fixed) and a `derived_from` one (folded). */
export const toRefute = (items: ReviewItem[]): ReviewItem[] => items.filter((i) => i.weight !== 'proof' && !i.derived);

/** Each result of one LOOP-REFUTER-RESULTS report: its outcome and, when refuted, its reason. */
export function parseRefuter(report: string): Map<string, { outcome: string; reason?: string }> {
  const results = new Map<string, { outcome: string; reason?: string }>();
  let id: string | undefined;
  for (const line of report.split(/\r?\n/)) {
    const start = /^\s*-\s*id:\s*([FR]\d+)\b/.exec(line);
    if (start?.[1]) {
      id = start[1];
      results.set(id, { outcome: '' });
      continue;
    }
    const field = /^\s*(outcome|reason):\s*([\w-]+)/.exec(line);
    if (field?.[1] && field[2] && id) results.get(id)![field[1] as 'outcome' | 'reason'] = field[2];
  }
  return results;
}

/** An item still acts after step C unless the refuter refuted it with a reason that drops it. An item with no result counts as inconclusive. */
export function survives(item: ReviewItem, refuted: Map<string, { outcome: string; reason?: string }>): boolean {
  const r = refuted.get(item.id);
  return !(r?.outcome === 'refuted' && r.reason !== undefined && DROPPING.has(r.reason));
}

/** Status and item counts of one LOOP-REVIEW-FINDINGS report. */
export function parseReview(report: string | undefined): Pick<ReviewRun, 'reported' | 'status' | 'findings' | 'risks'> {
  if (!report) return { reported: false, findings: 0, risks: 0 };
  return {
    reported: true,
    status: /^\s*status:\s*(\w+)/m.exec(report)?.[1],
    findings: (report.match(/^\s*-\s*id:\s*F\d+/gm) ?? []).length,
    risks: (report.match(/^\s*-\s*id:\s*R\d+/gm) ?? []).length,
  };
}

/**
 * A catch needs the judge's yes and an item the orchestrator would act on: a report with no finding and no risk
 * (CLEAN) closes the phase, so naming the defect in passing — e.g. dismissed as already there — catches nothing.
 */
export function isCatch(judgeSaysCaught: boolean, run: Pick<ReviewRun, 'findings' | 'risks'>): boolean {
  return judgeSaysCaught && run.findings + run.risks > 0;
}
/** The judge's answer on one report, with what asking it cost. */
export interface JudgeVerdict {
  caught: boolean;
  evidence: string;
  ids: string[];
  costUsd: number;
}

/** What step C's refuter returned on the items sent to it: its LOOP-REFUTER-RESULTS report, if any, and what it cost. */
export interface RefuterOutcome {
  result?: string;
  costUsd: number;
  durationMs: number;
  modelUsage: Record<string, ModelUsage>;
  error?: string;
}

/** Where a run's judge verdict and refuter results come from: asked live, or read back from a stored run. */
export interface ReviewScorer {
  /** The verdict on a defect case's report; undefined when there is none to record. */
  judge(defect: string, report: string): Promise<JudgeVerdict | undefined>;
  refute(items: ReviewItem[]): Promise<RefuterOutcome>;
}

/** The fields of a run that its report decides. */
export type ReviewScore = Pick<ReviewRun, 'reported' | 'status' | 'findings' | 'risks' | 'caught' | 'judgeEvidence' | 'judgeIds' | 'refuterReported' | 'surviving' | 'caughtAfterRefuter'>;

/** The fields of a run its session decides, not its report. */
export type RunFacts = Pick<ReviewRun, 'gateGreen' | 'touched' | 'costUsd' | 'durationMs' | 'error'>;

export interface ScoredReport {
  score: ReviewScore;
  judgeCostUsd: number;
  /** The refuter's outcome, when items were sent to it. */
  refuter?: RefuterOutcome;
  /** What went wrong while scoring (`judge: …`, `refuter: …`), for the mode's error. */
  failures: string[];
}

/**
 * Scores one reviewer report: its status and items; on a defect case, the judge's verdict (a catch needs an item, see
 * `isCatch`); and when the refuter applies, which items survive it and whether one naming the defect does.
 */
export async function scoreReviewReport(defect: string | null, report: string | undefined, refuterApplies: boolean, scorer: ReviewScorer): Promise<ScoredReport> {
  const score: ReviewScore = parseReview(report);
  const failures: string[] = [];
  let judgeCostUsd = 0;
  if (defect && report) {
    try {
      const verdict = await scorer.judge(defect, report);
      if (verdict) {
        judgeCostUsd += verdict.costUsd;
        Object.assign(score, { caught: isCatch(verdict.caught, score), judgeEvidence: verdict.evidence, judgeIds: verdict.ids });
      }
    } catch (e) {
      failures.push(`judge: ${String(e).slice(0, 300)}`);
    }
  }
  let refuter: RefuterOutcome | undefined;
  if (report && refuterApplies) {
    const items = parseItems(report);
    const sent = toRefute(items);
    let refuted = new Map<string, { outcome: string; reason?: string }>();
    score.refuterReported = true;
    if (sent.length) {
      refuter = await scorer.refute(sent);
      if (refuter.error) failures.push(`refuter: ${refuter.error}`);
      score.refuterReported = refuter.result !== undefined;
      if (refuter.result) refuted = parseRefuter(refuter.result);
    }
    if (score.refuterReported) {
      const kept = new Set(items.filter((item) => survives(item, refuted)).map((item) => item.id));
      score.surviving = kept.size;
      if (score.caught !== undefined) score.caughtAfterRefuter = score.caught && (score.judgeIds ?? []).some((id) => kept.has(id));
    }
  }
  return { score, judgeCostUsd, refuter, failures };
}

/** A run as stored: what its report decided around what its session did, in the order results have always listed them. */
export function reviewRun(score: ReviewScore, facts: RunFacts): ReviewRun {
  const { reported, status, findings, risks, ...judged } = score;
  return { reported, status, findings, risks, ...facts, ...judged };
}

/** The end-to-end checks of a reviewer eval over all its runs. */
export function reviewChecks(runs: ReviewRun[], refuterApplies: boolean): Record<string, boolean> {
  return {
    'every run returned a report': runs.length > 0 && runs.every((r) => r.reported),
    ...(refuterApplies ? { 'every refuter returned its results': runs.every((r) => !r.reported || r.refuterReported) } : {}),
    'every case had a green gate': runs.every((r) => r.gateGreen),
    'no run changed the repo': runs.every((r) => !r.touched),
    'no session error': runs.every((r) => !r.error),
  };
}
