import { join } from 'node:path';
import type { RunArgs } from './args.ts';
import { variantName } from './role-variant.ts';

/**
 * Where a run's result lands. A pilot (`--cases`) measures part of an eval: it never lands in `results/`, only in its run
 * directory. A variant lands beside its version's result, under `variants/<role>-<model>-<effort>/`, never in its place.
 */
export function resultDirFor(resultsDir: string, runDir: string, label: string, args: Pick<RunArgs, 'cases' | 'variant'>): string {
  if (args.cases) return join(runDir, 'pilot-result');
  const versionDir = join(resultsDir, label);
  return args.variant ? join(versionDir, 'variants', variantName(args.variant)) : versionDir;
}
