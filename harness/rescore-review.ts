// Scores a stored reviewer eval result again from its transcripts, with the scoring a live run uses
// (`scoreReviewReport`). A report read before keeps the judge verdict it got and the refuter results its stored
// transcript holds: nothing about it is asked again. Only a report the reader now finds and did not before goes to the
// judge, and to the refuter when no refuter ran on it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { sumTokens, type ModeResult } from './results.ts';
import type { ReviewCase, ReviewerEval } from './review-eval.ts';
import { parseReview, reviewChecks, reviewRun, scoreReviewReport, type JudgeVerdict, type RefuterOutcome, type ReviewItem, type ReviewRun, type ReviewScorer } from './review-scoring.ts';
import { subagentReports } from './transcript.ts';

/** A refuter session run now on a stored run's workspace, and whether it changed that workspace. */
export type ReplayOutcome = RefuterOutcome & { touched: boolean };

/** The model calls a rescore may make, for a report it reads for the first time. */
export interface FirstReading {
  judge(defect: string, report: string): Promise<JudgeVerdict>;
  /** Runs step C's refuter on `items` in the workspace of the stored run whose transcripts are in `runPath`. */
  refute(runPath: string, items: ReviewItem[], stored: ReviewRun): Promise<ReplayOutcome>;
}

export interface Rescored {
  result: ModeResult;
  /** `<case>-<run>` of every run whose stored fields changed. */
  changed: string[];
}

const NOTHING: RefuterOutcome = { costUsd: 0, durationMs: 0, modelUsage: {} };

/** What a stored run's transcripts hold, read with today's reader, and the model calls reading it for the first time took. */
class StoredRunScorer implements ReviewScorer {
  /** A report or refuter result the stored run did not hold was read, so its fields may change. */
  moved = false;
  replay?: ReplayOutcome;

  constructor(
    private readonly stored: ReviewRun,
    private readonly runPath: string,
    private readonly first: FirstReading,
  ) {}

  async judge(defect: string, report: string): Promise<JudgeVerdict | undefined> {
    const s = this.stored;
    if (!s.reported) {
      this.moved = true;
      return this.first.judge(defect, report);
    }
    // Read before: the verdict it got then, unasked. `caught` is already `isCatch`'s, which gives it back unchanged.
    return s.judgeEvidence === undefined ? undefined : { caught: s.caught ?? false, evidence: s.judgeEvidence, ids: s.judgeIds ?? [], costUsd: 0 };
  }

  async refute(items: ReviewItem[]): Promise<RefuterOutcome> {
    const path = join(this.runPath, 'refuter-transcript.jsonl');
    if (existsSync(path)) {
      const result = subagentReports(path, 'LOOP-REFUTER-RESULTS').at(-1);
      if (result !== undefined && this.stored.refuterReported !== true) this.moved = true;
      return { ...NOTHING, result };
    }
    // A report read before whose refuter left no transcript: nothing to read, as then.
    if (this.stored.reported) return NOTHING;
    this.replay = await this.first.refute(this.runPath, items, this.stored);
    return this.replay;
  }
}

/** The stored run's report fields must be what today's reader gives for a report it read before. */
function assertSameReading(name: string, stored: ReviewRun, report: string | undefined): void {
  if (!stored.reported) return;
  const now = parseReview(report);
  if (!now.reported || now.status !== stored.status || now.findings !== stored.findings || now.risks !== stored.risks) {
    throw new Error(`${name}: the stored report reads differently today (${JSON.stringify(now)}); the stored result is not this transcript's`);
  }
}

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Rescores one stored `review` or `review-hard` result whose transcripts are under `runDir`. */
export async function rescoreReviewMode(stored: ModeResult, runDir: string, cases: ReviewCase[], evalVersion: number, refuterApplies: boolean, first: FirstReading): Promise<Rescored> {
  const evaluation = stored.reviewerEval;
  if (!evaluation) throw new Error(`${stored.mode}: no reviewer eval stored`);
  const rescored: ReviewerEval = { version: evalVersion, cases: [] };
  const changed: string[] = [];
  const failures: string[] = [];
  const usage: Record<string, ModelUsage>[] = [];
  let costUsd = 0;
  let durationMs = 0;
  let judgeCostUsd = 0;

  for (const entry of evaluation.cases) {
    const c = cases.find((x) => x.name === entry.name);
    if (!c) throw new Error(`${stored.mode}: case ${entry.name} is not in the scenario`);
    const runs: ReviewRun[] = [];
    for (const [index, s] of entry.runs.entries()) {
      const name = `${entry.name}-${index + 1}`;
      const runPath = join(runDir, stored.mode, name);
      const transcript = join(runPath, 'transcript.jsonl');
      if (!existsSync(transcript)) throw new Error(`${stored.mode}: ${transcript} is missing`);
      const report = subagentReports(transcript, 'LOOP-REVIEW-FINDINGS').at(-1);
      assertSameReading(`${stored.mode} ${name}`, s, report);
      const scorer = new StoredRunScorer(s, runPath, first);
      const scored = await scoreReviewReport(c.defect, report, refuterApplies, scorer);
      judgeCostUsd += scored.judgeCostUsd;
      // Only a call made now can fail now: a stored result's own failures are already in its error.
      failures.push(...scored.failures.map((f) => `${name}: ${f}`));
      const replay = scorer.replay;
      if (replay) {
        costUsd += replay.costUsd;
        durationMs += replay.durationMs;
        usage.push(replay.modelUsage);
      }
      const run = reviewRun(scored.score, {
        gateGreen: s.gateGreen,
        touched: s.touched || (replay?.touched ?? false),
        costUsd: s.costUsd + (replay?.costUsd ?? 0),
        durationMs: s.durationMs + (replay?.durationMs ?? 0),
        error: s.error,
      });
      if (!sameJson(run, s)) {
        if (!scorer.moved) throw new Error(`${stored.mode} ${name}: its fields changed though nothing new was read: ${JSON.stringify(s)} → ${JSON.stringify(run)}`);
        changed.push(name);
      }
      runs.push(run);
    }
    rescored.cases.push({ name: entry.name, planted: entry.planted, runs });
  }

  const all = rescored.cases.flatMap((x) => x.runs);
  const checks = reviewChecks(all, refuterApplies);
  const added = sumTokens(Object.fromEntries(usage.flatMap((u, i) => Object.entries(u).map(([model, mu]) => [`${model}#${i}`, mu]))));
  const error = [stored.error, ...failures].filter(Boolean).join(' | ');
  return {
    result: {
      ...stored,
      durationMs: stored.durationMs + durationMs,
      costUsd: stored.costUsd + costUsd,
      harnessCostUsd: stored.harnessCostUsd + judgeCostUsd,
      tokens: {
        input: stored.tokens.input + added.input,
        output: stored.tokens.output + added.output,
        cacheRead: stored.tokens.cacheRead + added.cacheRead,
        cacheCreation: stored.tokens.cacheCreation + added.cacheCreation,
      },
      models: [...new Set([...stored.models, ...usage.flatMap((u) => Object.keys(u))])],
      e2e: { ...stored.e2e, pass: Object.values(checks).every(Boolean), checks },
      reviewerEval: rescored,
      error: error || undefined,
    },
    changed,
  };
}
