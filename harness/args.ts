import { DEFAULT_MODES, MODES, type Mode } from './config.ts';
import { parseVariant, VARIANT_DEFAULT_MODES, VARIANT_MODES, VARIANT_ROLES, type RoleVariant } from './role-variant.ts';

export interface RunArgs {
  /** A local path to a uroboros checkout, or a git ref (tag or branch) of the published repo. */
  uroboros: string;
  modes: Mode[];
  /** Pilot only: the eval cases to run (`--cases rule,rank`), for an implement eval its variants, run once each (`--cases default`), or for the solo eval its ideas, run once per side (`--cases small`); the result then stays in the run directory, never in `results/`. */
  cases?: string[];
  /** One role on another model and effort (`--reviewer=sonnet:high`): the run measures that role's eval and is stored as a variant. */
  variant?: RoleVariant;
}

const USAGE =
  'usage: npm run testbed -- --uroboros <path|tag|branch> [--modes default,auto,small,medium,resume,models,parts,solo,goal,compat,verify,review,implement,verify-hard,review-hard,implement-hard] [--cases <eval case names>] [--reviewer=|--verifier=|--implementer=|--refuter=|--orchestrator=<model>:<effort>]';

export function parseArgs(argv: string[]): RunArgs {
  let uroboros = '../uroboros';
  let modes: Mode[] | undefined;
  let cases: string[] | undefined;
  let variant: RoleVariant | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const value = argv[i + 1];
    const role = VARIANT_ROLES.find((r) => arg.startsWith(`--${r}=`));
    if (role) {
      if (variant) throw new Error(`one role variant per run: --${variant.role} and --${role} were both given\n${USAGE}`);
      variant = parseVariant(role, arg.slice(`--${role}=`.length));
    } else if (arg === '--uroboros' && value) {
      uroboros = value;
      i++;
    } else if (arg === '--modes' && value) {
      modes = value.split(',').map((m) => m.trim()) as Mode[];
      i++;
    } else if (arg === '--cases' && value) {
      cases = value.split(',').map((c) => c.trim()).filter(Boolean);
      i++;
    } else {
      throw new Error(`unknown argument "${arg}"\n${USAGE}`);
    }
  }
  const unknown = (modes ?? []).filter((m) => !MODES.includes(m));
  if (unknown.length) throw new Error(`unknown mode(s): ${unknown.join(', ')}\n${USAGE}`);
  if (variant) {
    // A variant changes one role, so only that role's evals can tell what the change did.
    const own = VARIANT_MODES[variant.role];
    if (modes && (!modes.length || modes.some((m) => !own.includes(m)))) throw new Error(`--${variant.role} measures only ${own.join(' and ')}\n${USAGE}`);
    modes ??= [...VARIANT_DEFAULT_MODES[variant.role]];
  }
  return { uroboros, modes: modes ?? [...DEFAULT_MODES], ...(cases ? { cases } : {}), ...(variant ? { variant } : {}) };
}
