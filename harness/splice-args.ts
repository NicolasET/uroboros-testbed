// The arguments of `npm run splice`.
import { resolve } from 'node:path';
import type { SpliceTarget } from './splice-mode.ts';

export const SPLICE_USAGE = 'usage: npm run splice -- <result dir> --pilot <run dir> --why "<reason>" [--run <n>] [--dry-run]';

export interface SpliceArgs {
  resultDir: string;
  /** The pilot's run directory: its result is in `pilot-result/`, its transcripts beside it. */
  pilotRunDir: string;
  why: string;
  target: SpliceTarget;
  dryRun: boolean;
}

export function parseSpliceArgs(argv: string[]): SpliceArgs {
  const valued = new Set(['--pilot', '--why', '--run']);
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const resultDir = argv.find((a, i) => !a.startsWith('--') && !valued.has(argv[i - 1] ?? ''));
  const pilotRunDir = value('--pilot');
  const why = value('--why')?.trim();
  const run = value('--run');
  if (!resultDir || !pilotRunDir || !why) throw new Error(SPLICE_USAGE);
  if (run !== undefined && !/^[1-9]\d*$/.test(run)) throw new Error(`--run takes the stored run's number, from 1: ${run}\n${SPLICE_USAGE}`);
  const target: SpliceTarget = run ? { kind: 'run', run: Number(run) } : { kind: 'cases' };
  return { resultDir: resolve(resultDir), pilotRunDir: resolve(pilotRunDir), why, target, dryRun: argv.includes('--dry-run') };
}
