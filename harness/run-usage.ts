// What one stored run of an eval used, read back from its transcripts: the session's own, and the refuter's when one ran
// on its report. Claude Code ends each session with a `result` message carrying its cost and its usage per model, the
// same numbers the live loop adds into the mode's totals.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage } from '@anthropic-ai/claude-agent-sdk';
import { sumTokens, type ModeResult } from './results.ts';

export interface RunUsage {
  tokens: ModeResult['tokens'];
  /** The models in order of first use. */
  models: string[];
  costUsd: number;
}

/** The transcripts a run of an eval may leave in its directory. */
const TRANSCRIPTS = ['transcript.jsonl', 'refuter-transcript.jsonl'];

/** Every session result in a run's directory, added up; a run with no transcript used nothing. */
export function runUsage(runPath: string): RunUsage {
  const usage: Record<string, ModelUsage>[] = [];
  let costUsd = 0;
  for (const file of TRANSCRIPTS.map((t) => join(runPath, t)).filter((f) => existsSync(f))) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('"result"')) continue;
      const message = JSON.parse(line) as { type?: string; total_cost_usd?: number; modelUsage?: Record<string, ModelUsage> };
      if (message.type !== 'result') continue;
      costUsd += message.total_cost_usd ?? 0;
      usage.push(message.modelUsage ?? {});
    }
  }
  const merged: Record<string, ModelUsage> = {};
  usage.forEach((u, i) => Object.entries(u).forEach(([model, mu]) => (merged[`${model}#${i}`] = mu)));
  return { tokens: sumTokens(merged), models: [...new Set(usage.flatMap((u) => Object.keys(u)))], costUsd };
}
