// The model grid: runs a list of testbed cells against one uroboros tag, one at a time, checking before each that the
// checkout is still the tag with nothing uncommitted. `npm run grid -- --uroboros ../uroboros --tag v1.3.0 --cells <file>`.
// The cells file holds one cell per line, as the testbed's own arguments without `--uroboros`; it is re-read before every
// cell, so cells can be appended while the grid runs. Progress goes to `<cells file>.status`, each run's output to
// `runs/grid-<cell>-<time>.log`, one per attempt. Stops on a changed plugin, a failed run, or two runs in a row cut by the account's limit.
import { spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RUNS_DIR, ROOT } from './config.ts';
import { exec } from './exec.ts';
import { cellArgv, cellName, parseCells, type GridCell } from './grid-cell.ts';
import { runGrid, type CellRun } from './grid-loop.ts';
import { cellOutcome } from './grid-outcome.ts';
import { formatEvent, parseEvents } from './grid-queue.ts';
import { pluginGuard } from './plugin-guard.ts';

interface GridArgs {
  uroboros: string;
  tag: string;
  cells: string;
}

function parseGridArgs(argv: string[]): GridArgs {
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    const v = i >= 0 ? argv[i + 1] : undefined;
    if (!v) throw new Error(`usage: npm run grid -- --uroboros <checkout> --tag <tag> --cells <file> (missing ${flag})`);
    return v;
  };
  return { uroboros: value('--uroboros'), tag: value('--tag'), cells: resolve(value('--cells')) };
}

/** Runs one cell through the testbed, its output to a log of its own for this attempt, and reads how it ended. */
function runCell(cell: GridCell, uroboros: string): Promise<CellRun> {
  const log = join(RUNS_DIR, `grid-${cellName(cell)}-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  return new Promise((done) => {
    const out = createWriteStream(log);
    const child = spawn('npm', ['run', 'testbed', '--', ...cellArgv(cell, uroboros)], { cwd: ROOT, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(out, { end: false });
    child.stderr.pipe(out, { end: false });
    child.on('close', (code) => out.end(() => done({ outcome: cellOutcome(code ?? 1, readFileSync(log, 'utf8')), log })));
  });
}

async function main(): Promise<void> {
  const args = parseGridArgs(process.argv.slice(2));
  const status = `${args.cells}.status`;
  const checkout = resolve(ROOT, args.uroboros);
  const reason = await runGrid({
    cells: () => parseCells(readFileSync(args.cells, 'utf8')),
    events: () => (existsSync(status) ? parseEvents(readFileSync(status, 'utf8')) : []),
    record: (e) => {
      appendFileSync(status, `${formatEvent(e)}\n`);
      console.log(formatEvent(e));
    },
    guard: () => pluginGuard(checkout, args.tag, (c, a, cwd) => exec(c, a, cwd)),
    runCell: (cell) => runCell(cell, args.uroboros),
    now: () => new Date().toISOString(),
  });
  console.log(`grid stopped: ${reason}`);
}

await main();
