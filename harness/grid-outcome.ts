import type { CellOutcome } from './grid-queue.ts';
import { usageLimitError } from './results.ts';

/**
 * Reads how a testbed run ended from its exit code and its log. The account's limit cut it when the harness said so, or
 * when the run died on a limit error (read from the log's tail only: the summary above it quotes the run's own text);
 * it finished when it exited cleanly after printing where its result went; anything else is an error to look at.
 */
export function cellOutcome(exitCode: number, log: string): CellOutcome {
  if (/aborted by the account limit/.test(log)) return 'aborted';
  if (exitCode !== 0) return usageLimitError(log.slice(-2000)) ? 'aborted' : 'error';
  return /^results: /m.test(log) ? 'done' : 'error';
}

/** Where the run wrote its result, from its log's last `results:` line. */
export function resultDirOf(log: string): string | undefined {
  const lines = [...log.matchAll(/^results: (.+)$/gm)];
  return lines.at(-1)?.[1]?.trim();
}
