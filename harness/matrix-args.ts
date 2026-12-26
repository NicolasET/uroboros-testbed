import { resolve } from 'node:path';
import { EFFORTS, VARIANT_ROLES, type VariantRole } from './role-variant.ts';
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';

const USAGE = 'usage: npm run matrix -- --uroboros <checkout> --tag <tag> [--dry-run] [--parallel <n>] [--budget <usd>] [--full] [--remeasure <role,…>] [--core] [--store <dir> [--configs <role:family:effort,…>] [--cases <mode/case,…>] [--runs <n>]]';

export interface ConfigFilter {
  role: VariantRole;
  family: string;
  effort: EffortLevel;
}

export interface MatrixArgs {
  uroboros: string;
  tag: string;
  dryRun: boolean;
  parallel: number;
  /** List dollars after which nothing new starts; what runs then still ends and is stored. */
  budget?: number;
  /** Every case for every model, the core aside. */
  full: boolean;
  remeasure: VariantRole[];
  /** Draws `grid/core.json` from the stored matrix instead of running anything. */
  core: boolean;
  /** A trial: part of the matrix, into a store of its own. */
  store?: string;
  configs?: ConfigFilter[];
  cases?: string[];
  runs?: number;
}

const role = (value: string): VariantRole => {
  if (!(VARIANT_ROLES as readonly string[]).includes(value)) throw new Error(`unknown role "${value}" (one of ${VARIANT_ROLES.join(', ')})`);
  return value as VariantRole;
};

function filter(value: string): ConfigFilter {
  const [r = '', family = '', effort = ''] = value.split(':');
  if (!(EFFORTS as readonly string[]).includes(effort)) throw new Error(`"${value}" is not <role>:<family>:<effort>`);
  return { role: role(r), family, effort: effort as EffortLevel };
}

export function parseMatrixArgs(argv: string[]): MatrixArgs {
  const flags = new Map<string, string>();
  const SWITCHES = ['--dry-run', '--full', '--core'];
  const VALUES = ['--uroboros', '--tag', '--parallel', '--budget', '--remeasure', '--store', '--configs', '--cases', '--runs'];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    if (SWITCHES.includes(flag)) flags.set(flag, '');
    else if (VALUES.includes(flag) && argv[i + 1] !== undefined) flags.set(flag, argv[++i]!);
    else throw new Error(`${USAGE}\n(what is "${flag}"?)`);
  }
  const need = (flag: string): string => {
    const value = flags.get(flag);
    if (!value) throw new Error(`${USAGE}\n(missing ${flag})`);
    return value;
  };
  const list = (flag: string): string[] | undefined => flags.get(flag)?.split(',').filter(Boolean);
  const count = (flag: string): number | undefined => {
    const value = flags.get(flag);
    if (value === undefined) return undefined;
    if (!/^[1-9]\d*$/.test(value)) throw new Error(`${flag} is a whole number from 1, not "${value}"`);
    return Number(value);
  };
  const args: MatrixArgs = {
    uroboros: resolve(need('--uroboros')),
    tag: need('--tag'),
    dryRun: flags.has('--dry-run'),
    parallel: count('--parallel') ?? 4,
    ...(flags.has('--budget') ? { budget: count('--budget') } : {}),
    full: flags.has('--full'),
    remeasure: (list('--remeasure') ?? []).map(role),
    core: flags.has('--core'),
    ...(flags.has('--store') ? { store: resolve(need('--store')) } : {}),
    configs: list('--configs')?.map(filter),
    cases: list('--cases'),
    runs: count('--runs'),
  };
  // Part of the matrix in the shared store would leave its configurations measured unevenly.
  if ((args.configs || args.cases || args.runs) && !args.store) throw new Error('--configs, --cases and --runs run a trial: name its own --store, outside results/matrix');
  return args;
}
