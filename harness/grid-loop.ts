import type { GridCell } from './grid-cell.ts';
import { nextCell, outcomeEvent, type CellOutcome, type StatusEvent } from './grid-queue.ts';

/** How one cell's run ended, and the log it wrote. */
export interface CellRun {
  outcome: CellOutcome;
  log: string;
}

/** What the grid loop needs from the outside: the cells and status as they stand now, and how to check, run and record. */
export interface GridDeps {
  /** Re-read before every cell, so cells appended while the grid runs are picked up. */
  cells(): GridCell[];
  events(): StatusEvent[];
  record(event: StatusEvent): void;
  /** Why the plugin cannot be measured right now, or undefined. */
  guard(): Promise<string | undefined>;
  runCell(cell: GridCell): Promise<CellRun>;
  now(): string;
}

/** Runs after this many cuts in a row by the account's limit, the grid stops: the next would be cut too. */
export const MAX_ABORTS_IN_A_ROW = 2;

/**
 * Runs the pending cells one at a time, in file order, until none is left. Before each cell it checks the plugin; it stops
 * when the plugin changed, when a run fails for a reason that is not the account's limit (it needs a look, not a retry), or
 * when the limit cut two runs in a row. A cut or failed run stays pending: the next start of the grid runs it again.
 * Returns why it stopped.
 */
export async function runGrid(deps: GridDeps): Promise<string> {
  let aborts = 0;
  for (;;) {
    const cell = nextCell(deps.cells(), deps.events());
    if (!cell) return 'no pending cell';
    const blocked = await deps.guard();
    if (blocked) return stop(deps, `plugin changed: ${blocked}`, cell.line);
    deps.record({ at: deps.now(), event: 'START', line: cell.line });
    const { outcome, log } = await deps.runCell(cell);
    deps.record({ at: deps.now(), event: outcomeEvent(outcome), line: cell.line, note: log });
    if (outcome === 'error') return stop(deps, 'a run failed: look at its log before going on', cell.line);
    aborts = outcome === 'aborted' ? aborts + 1 : 0;
    if (aborts >= MAX_ABORTS_IN_A_ROW) return stop(deps, `the account's limit cut ${MAX_ABORTS_IN_A_ROW} runs in a row`, cell.line);
  }
}

function stop(deps: GridDeps, reason: string, line = '-'): string {
  deps.record({ at: deps.now(), event: 'STOP', line, note: reason });
  return reason;
}
