import { resolve } from 'node:path';
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import { EFFORTS, MODEL_ALIASES } from './role-variant.ts';

const USAGE = 'usage: npm run rule -- --uroboros <checkout> --tag <tag> [--rule <name> [--on <family:effort>] [--runs <n>] [--margin <points>] [--parallel <n>] [--budget <usd>] [--dry-run]]';

export interface RuleArgs {
  uroboros: string;
  tag: string;
  /** Without one, the rules of `grid/rules.json` are listed and nothing runs. */
  rule?: string;
  /** The role's model and effort; its own mark in the plugin when not given. */
  on?: { family: string; effort: EffortLevel };
  /** Runs per case on each side. */
  runs?: number;
  /** How many points the rule may still be adding, unseen, for it to count as adding nothing. */
  margin: number;
  parallel: number;
  budget?: number;
  dryRun: boolean;
}

export function parseRuleArgs(argv: string[]): RuleArgs {
  const flags = new Map<string, string>();
  const VALUES = ['--uroboros', '--tag', '--rule', '--on', '--runs', '--margin', '--parallel', '--budget'];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    if (flag === '--dry-run') flags.set(flag, '');
    else if (VALUES.includes(flag) && argv[i + 1] !== undefined) flags.set(flag, argv[++i]!);
    else throw new Error(`${USAGE}\n(what is "${flag}"?)`);
  }
  const need = (flag: string): string => {
    const value = flags.get(flag);
    if (!value) throw new Error(`${USAGE}\n(missing ${flag})`);
    return value;
  };
  const count = (flag: string): number | undefined => {
    const value = flags.get(flag);
    if (value === undefined) return undefined;
    if (!/^[1-9]\d*$/.test(value)) throw new Error(`${flag} is a whole number from 1, not "${value}"`);
    return Number(value);
  };
  const on = flags.get('--on')?.split(':');
  if (on && (on.length !== 2 || !MODEL_ALIASES.includes(on[0]!) || !(EFFORTS as readonly string[]).includes(on[1]!))) throw new Error(`--on is <family:effort>, not "${flags.get('--on')}"`);
  return {
    uroboros: resolve(need('--uroboros')),
    tag: need('--tag'),
    ...(flags.has('--rule') ? { rule: need('--rule') } : {}),
    ...(on ? { on: { family: on[0]!, effort: on[1] as EffortLevel } } : {}),
    ...(flags.has('--runs') ? { runs: count('--runs') } : {}),
    margin: count('--margin') ?? 10,
    parallel: count('--parallel') ?? 4,
    ...(flags.has('--budget') ? { budget: count('--budget') } : {}),
    dryRun: flags.has('--dry-run'),
  };
}
