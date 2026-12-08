import type { GridCell } from './grid-cell.ts';

/** What happened to one cell's run, as the status log records it. */
export type CellOutcome = 'done' | 'aborted' | 'error';

export interface StatusEvent {
  at: string;
  event: 'START' | 'DONE' | 'ABORTED' | 'ERROR' | 'STOP';
  line: string;
  note?: string;
}

const OUTCOME_EVENT: Record<CellOutcome, StatusEvent['event']> = { done: 'DONE', aborted: 'ABORTED', error: 'ERROR' };
export const outcomeEvent = (outcome: CellOutcome): StatusEvent['event'] => OUTCOME_EVENT[outcome];

/** One status line: `<iso time>\t<EVENT>\t<cell line>[\t<note>]`. */
export const formatEvent = (e: StatusEvent): string => [e.at, e.event, e.line, ...(e.note ? [e.note] : [])].join('\t');

export function parseEvents(text: string): StatusEvent[] {
  return text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [at = '', event = '', line = '', note] = l.split('\t');
      return { at, event: event as StatusEvent['event'], line, ...(note ? { note } : {}) };
    });
}

/** The next cell to run: the first one, in file order, that has not finished. A run that was cut short or failed has not. */
export function nextCell(cells: GridCell[], events: StatusEvent[]): GridCell | undefined {
  const done = new Set(events.filter((e) => e.event === 'DONE').map((e) => e.line));
  return cells.find((c) => !done.has(c.line));
}
