import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import type { Mode } from './config.ts';
import { readModels } from './models-file.ts';

/** The roles a run may put on another model and effort, one per run. */
export const VARIANT_ROLES = ['reviewer', 'verifier', 'implementer', 'refuter', 'orchestrator'] as const;
export type VariantRole = (typeof VARIANT_ROLES)[number];

/**
 * The evals that measure each role on its own; a variant runs only these modes, every other role pinned to the role
 * model. The refuter is measured by the review evals' step C, the reviewer staying on the role model; the orchestrator
 * by a whole run, its four roles named on the role model by flag.
 */
export const VARIANT_MODES: Record<VariantRole, readonly Mode[]> = {
  reviewer: ['review', 'review-hard'],
  verifier: ['verify', 'verify-hard'],
  implementer: ['implement', 'implement-hard'],
  refuter: ['review', 'review-hard'],
  orchestrator: ['default', 'medium'],
};

/** What a variant runs when `--modes` is not given: the role's original eval, or both runs for the orchestrator. */
export const VARIANT_DEFAULT_MODES: Record<VariantRole, readonly Mode[]> = {
  reviewer: ['review'],
  verifier: ['verify'],
  implementer: ['implement'],
  refuter: ['review'],
  orchestrator: ['default', 'medium'],
};

const { families } = readModels();
/** The families `grid/models.json` lists; each alias resolves to its latest release. */
export const MODEL_ALIASES: readonly string[] = Object.keys(families);
export type ModelAlias = string;
export const EFFORTS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/**
 * The effort levels each family's current model accepts, from Anthropic's documentation (checked 2026-12-02: Fable 5.2,
 * Opus 5.5, Sonnet 5.5 and Haiku 5.5 take all five). A cell outside this table does not exist: it is recorded so, never
 * run and never counted as a failure.
 */
export const ACCEPTED_EFFORTS: Record<ModelAlias, readonly EffortLevel[]> = Object.fromEntries(Object.entries(families).map(([alias, f]) => [alias, f.efforts]));

/** One role on a model and effort other than the role model's: `--reviewer=sonnet:high`. Every other role stays on the role model. */
export interface RoleVariant {
  role: VariantRole;
  alias: ModelAlias;
  effort: EffortLevel;
}

/** Reads `<alias>:<effort>`, the form uroboros takes for its own role flags. */
export function parseVariant(role: VariantRole, value: string): RoleVariant {
  const [alias, effort] = value.split(':');
  if (!alias || !MODEL_ALIASES.includes(alias)) throw new Error(`--${role}: unknown model "${alias ?? ''}" (one of ${MODEL_ALIASES.join(', ')})`);
  if (!effort || !(EFFORTS as readonly string[]).includes(effort)) throw new Error(`--${role}: unknown effort "${effort ?? ''}" (one of ${EFFORTS.join(', ')})`);
  return { role, alias, effort: effort as EffortLevel };
}

/** Why a variant's cell does not exist — its model takes no such effort — or undefined when it does. */
export function missingCell(variant: Pick<RoleVariant, 'alias' | 'effort'>, accepted: Record<ModelAlias, readonly EffortLevel[]> = ACCEPTED_EFFORTS): string | undefined {
  return accepted[variant.alias]?.includes(variant.effort) ? undefined : `does not exist: ${variant.alias} takes no \`${variant.effort}\` effort`;
}

/** The directory name a variant's result is stored under, inside its version's `variants/`. */
export const variantName = (variant: RoleVariant): string => `${variant.role}-${variant.alias}-${variant.effort}`;
