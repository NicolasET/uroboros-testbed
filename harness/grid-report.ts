// The grid's table: one row per role, model, effort and mode, read from the result of every cell the status file records
// as done. `npm run grid-report -- <cells file>` (or result directories / `metrics.json` paths, for runs made by hand).
// Without arguments: the model matrix's table, read from its store (matrix-report.ts).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { resultDirOf } from './grid-outcome.ts';
import { parseEvents } from './grid-queue.ts';
import { cellRows, renderRows } from './grid-rows.ts';
import { renderMatrix } from './matrix-report.ts';
import { MatrixStore } from './matrix-store.ts';
import type { RunResult } from './results.ts';

/** The result directories a cells file's status records as done, in the order they finished. */
function doneResultDirs(cellsFile: string): string[] {
  const status = `${cellsFile}.status`;
  if (!existsSync(status)) return [];
  return parseEvents(readFileSync(status, 'utf8'))
    .filter((e) => e.event === 'DONE' && e.note && existsSync(e.note))
    .map((e) => resultDirOf(readFileSync(e.note as string, 'utf8')))
    .filter((d): d is string => !!d);
}

function resultDirs(arg: string): string[] {
  if (arg.endsWith('metrics.json')) return [join(arg, '..')];
  return existsSync(arg) && statSync(arg).isDirectory() ? [arg] : doneResultDirs(arg);
}

const args = process.argv.slice(2);
const rows = args.flatMap(resultDirs).flatMap((dir) => {
  const run = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8')) as RunResult;
  return cellRows(run, /pilot-result$/.test(dir.replace(/[\\/]+$/, '')));
});
console.log(args.length ? renderRows(rows) : renderMatrix(new MatrixStore().all()));
