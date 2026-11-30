import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import type { Mode } from './config.ts';

/** The roles a run may put on another model and effort, one per run. */
export const VARIANT_ROLES = ['reviewer', 'verifier', 'implementer'] as const;
export type VariantRole = (typeof VARIANT_ROLES)[number];

/** The eval that measures each role on its own; a variant runs that mode and no other. */
export const VARIANT_MODE: Record<VariantRole, Mode> = { reviewer: 'review', verifier: 'verify', implementer: 'implement' };

export const MODEL_ALIASES = ['fable', 'opus', 'sonnet', 'haiku'] as const;
export const EFFORTS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/** One role on a model and effort other than the role model's: `--reviewer=sonnet:high`. Every other role stays on the role model. */
export interface RoleVariant {
  role: VariantRole;
  alias: string;
  effort: EffortLevel;
}

/** Reads `<alias>:<effort>`, the form uroboros takes for its own role flags. */
export function parseVariant(role: VariantRole, value: string): RoleVariant {
  const [alias, effort] = value.split(':');
  if (!alias || !(MODEL_ALIASES as readonly string[]).includes(alias)) throw new Error(`--${role}: unknown model "${alias ?? ''}" (one of ${MODEL_ALIASES.join(', ')})`);
  if (!effort || !(EFFORTS as readonly string[]).includes(effort)) throw new Error(`--${role}: unknown effort "${effort ?? ''}" (one of ${EFFORTS.join(', ')})`);
  return { role, alias, effort: effort as EffortLevel };
}

/** The directory name a variant's result is stored under, inside its version's `variants/`. */
export const variantName = (variant: RoleVariant): string => `${variant.role}-${variant.alias}-${variant.effort}`;
