import { parseArgs, type RunArgs } from './args.ts';
import { variantName } from './role-variant.ts';

/**
 * One cell of the model grid: one testbed run, written as the testbed's own arguments without `--uroboros`, which the
 * grid supplies (`--verifier=haiku:medium --modes verify-hard --cases ids-restart,clean`). No variant flag is the role
 * model's baseline.
 */
export interface GridCell {
  /** The line as written in the cells file: the cell's identity in the status log. */
  line: string;
  args: Omit<RunArgs, 'uroboros'>;
}

/** Reads one cell, refusing what the testbed itself would refuse and a `--uroboros` the grid must not be overridden on. */
export function parseCell(line: string): GridCell {
  const argv = line.trim().split(/\s+/).filter(Boolean);
  if (argv.includes('--uroboros')) throw new Error(`a cell never names --uroboros: the grid supplies it (${line})`);
  if (!argv.includes('--modes')) throw new Error(`a cell names its modes (${line})`);
  const { uroboros: _uroboros, ...args } = parseArgs(argv);
  return { line: argv.join(' '), args };
}

/** The cells of a cells file: one per line; blank lines and `#` comments are skipped. */
export function parseCells(text: string): GridCell[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter(Boolean)
    .map(parseCell);
}

/** The testbed arguments that run the cell against one uroboros checkout. */
export const cellArgv = (cell: GridCell, uroboros: string): string[] => ['--uroboros', uroboros, ...cell.line.split(' ')];

/** A file-safe name for the cell's log: role, model and effort (or `base`), modes, and the pilot's cases. */
export function cellName(cell: GridCell): string {
  const who = cell.args.variant ? variantName(cell.args.variant) : 'base';
  const cases = cell.args.cases ? `.${cell.args.cases.join('+')}` : '';
  return `${who}.${cell.args.modes.join('+')}${cases}`.replace(/[^a-z0-9.+_-]/gi, '_');
}
