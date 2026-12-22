// One run of an eval — one case, once — and how an eval adds its runs up. `npm run testbed` runs a mode's cases one after
// another and the matrix runs each on its own, in a container; both go through the same single-run functions
// (`reviewOnce`, `verifyOnce`, `implementOnce`), so a run is prepared, dispatched and scored the same way in both.
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { sumTokens, type ModeResult } from './results.ts';

/** What one run left: its score, unless it could not be measured or the account's limit cut it, and what it cost. */
export interface OneRun<R> {
  run?: R;
  /** The sessions it ran, one entry each. */
  usage: Record<string, ModelUsage>[];
  costUsd: number;
  /** Oracle and judge calls. */
  harnessCostUsd: number;
  durationMs: number;
  questionsAsked: number;
  /** What went wrong, without the run's name. */
  failures: string[];
  /** The account's limit cut it: nothing after it runs. */
  aborted?: string;
}

export const emptyRun = <R>(): OneRun<R> => ({ usage: [], costUsd: 0, harnessCostUsd: 0, durationMs: 0, questionsAsked: 0, failures: [] });

/** Adds an eval's runs up, in the order they ran. */
export class EvalTally {
  aborted?: string;
  private readonly total = emptyRun<never>();

  /** Adds one run under its name (`<case>-<n>`), and returns its score when it has one. */
  add<R>(name: string, one: OneRun<R>): R | undefined {
    this.total.costUsd += one.costUsd;
    this.total.harnessCostUsd += one.harnessCostUsd;
    this.total.durationMs += one.durationMs;
    this.total.questionsAsked += one.questionsAsked;
    this.total.usage.push(...one.usage);
    this.total.failures.push(...one.failures.map((f) => `${name}: ${f}`));
    this.aborted ??= one.aborted;
    return one.run;
  }

  /** The totals as a mode's result records them, beside its checks. */
  result(checks: Record<string, boolean>): Pick<ModeResult, 'durationMs' | 'costUsd' | 'harnessCostUsd' | 'questionsAsked' | 'tokens' | 'models' | 'e2e' | 'error' | 'aborted'> {
    const { usage, failures, durationMs, costUsd, harnessCostUsd, questionsAsked } = this.total;
    const merged: Record<string, ModelUsage> = {};
    usage.forEach((u, i) => Object.entries(u).forEach(([model, mu]) => (merged[`${model}#${i}`] = mu)));
    return {
      durationMs,
      costUsd,
      harnessCostUsd,
      questionsAsked,
      tokens: sumTokens(merged),
      models: [...new Set(usage.flatMap((u) => Object.keys(u)))],
      e2e: { pass: Object.values(checks).every(Boolean), checks },
      error: failures.length ? failures.join(' | ') : undefined,
      aborted: this.aborted,
    };
  }
}
