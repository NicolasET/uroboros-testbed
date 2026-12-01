// The orchestrator's own tokens in one run, read from the main thread's `.jsonl` (claude-session-files.ts). Claude Code
// writes one entry per content block of a response, each with the same `message.id` and the usage so far, so a request
// is counted once, with the usage of its last entry. The context of a request is what it sent: input + cache read +
// cache creation. Subagents are in files of their own and never counted here.
import { existsSync, readFileSync } from 'node:fs';
import { sessionFiles } from './claude-session-files.ts';

export interface OrchestratorTokens {
  requests: number;
  /** Context per request (input + cache read + cache creation). */
  medianContext: number;
  p90Context: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
  /** Every token above, added up. */
  total: number;
}

interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

interface Entry {
  type?: string;
  isSidechain?: boolean;
  message?: { id?: string; model?: string; usage?: Usage };
}

/** The value at a fraction of the sorted list, by the nearest rank. */
export function percentile(values: number[], fraction: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)]!;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

export function orchestratorTokens(jsonl: string): OrchestratorTokens {
  const byRequest = new Map<string, Usage>();
  for (const line of jsonl.split('\n')) {
    if (!line.includes('"usage"')) continue;
    const entry = JSON.parse(line) as Entry;
    const { id, model, usage } = entry.message ?? {};
    // A synthetic entry (an error Claude Code writes itself) made no request.
    if (entry.type !== 'assistant' || entry.isSidechain || !id || !usage || model === '<synthetic>') continue;
    byRequest.set(id, usage);
  }
  const usages = [...byRequest.values()];
  const sum = (pick: (u: Usage) => number | undefined) => usages.reduce((n, u) => n + (pick(u) ?? 0), 0);
  const contexts = usages.map((u) => (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0));
  const input = sum((u) => u.input_tokens);
  const output = sum((u) => u.output_tokens);
  const cacheRead = sum((u) => u.cache_read_input_tokens);
  const cacheCreation = sum((u) => u.cache_creation_input_tokens);
  return { requests: usages.length, medianContext: median(contexts), p90Context: percentile(contexts, 0.9), input, output, cacheRead, cacheCreation, total: input + output + cacheRead + cacheCreation };
}

/** A token count as summary.md shows it: thousands, one decimal. */
export const thousands = (n: number): string => `${(n / 1000).toFixed(1)}k`;

export const readOrchestratorTokens = (transcriptPath: string): OrchestratorTokens | undefined =>
  existsSync(transcriptPath) ? orchestratorTokens(readFileSync(transcriptPath, 'utf8')) : undefined;

/** The orchestrator's tokens of the session that ran in `cwd`, when Claude Code's record of it is found. */
export function sessionOrchestratorTokens(cwd: string, sessionId: string | undefined): OrchestratorTokens | undefined {
  const files = sessionId ? sessionFiles(cwd, sessionId) : undefined;
  return files && readOrchestratorTokens(files.transcript);
}
