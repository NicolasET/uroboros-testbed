// What the matrix measures: one unit is one run of one case, by one role on one exact model and effort. A unit runs in a
// container of its own (harness/unit.ts), and its result is one entry of the store (matrix-store.ts).
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import type { Mode } from './config.ts';
import type { ImplementRun } from './implement-eval.ts';
import type { RefuteRun } from './refute-scoring.ts';
import type { ModeResult } from './results.ts';
import type { ReviewRun } from './review-scoring.ts';
import type { VariantRole } from './role-variant.ts';
import type { VerifyRun } from './verify-eval.ts';

/** The evals that measure each role in the matrix. The refuter has one of its own: a reviewer's report on a clean copy sends it nothing, so the review evals hardly exercise it. */
export const MATRIX_MODES: Record<VariantRole, readonly Mode[]> = {
  refuter: ['refute'],
  reviewer: ['review', 'review-hard'],
  implementer: ['implement', 'implement-hard'],
  verifier: ['verify', 'verify-hard'],
  orchestrator: ['default', 'medium'],
};

/** One role on one exact model and effort. */
export interface MatrixConfig {
  role: VariantRole;
  /** The alias a dispatch names; the container pins it to `modelId`. */
  family: string;
  modelId: string;
  effort: EffortLevel;
}

export interface MatrixCase {
  mode: Mode;
  case: string;
}

/**
 * `control`: a configuration measured before, run again to tell whether what was stored still holds. `without`: a run of the
 * plugin with one rule taken out (rule.ts), stored beside the runs with it and never in the matrix.
 */
export type Purpose = 'measure' | 'control' | 'without';

export interface MatrixUnit extends MatrixConfig, MatrixCase {
  /** 1 to the matrix's runs per case. */
  rep: number;
  purpose: Purpose;
}

/** What decides whether a stored run can stand for one asked for today. */
export interface Fingerprint {
  /** The case: its files, its entry and how it is scored. Another one is another measure: never compared. */
  case: string;
  /** What the role was told and by what: its instructions in the plugin, its dispatch, the support model, the SDK. Another one is comparable once a control holds. */
  setting: string;
}

export interface UnitScore {
  /** What it got right and out of how many: the defect (1), the items of a refuter's list, the hidden tests an implementer's first build passes, or the whole run (1). A clean copy asks for nothing: 0 of 0. */
  hits: number;
  total: number;
  /** Clean copies only: it reported something where there was nothing. */
  falsePositives: number;
  /** Implementer only: the run ended complete, its gate green and every hidden test passing. */
  finished?: boolean;
  detail: string;
}

/** What the eval's own single-run function returned, under the name of its kind. */
export interface UnitRun {
  review?: ReviewRun;
  refute?: RefuteRun;
  verify?: VerifyRun;
  implement?: ImplementRun;
  pipeline?: ModeResult;
}

/** The model and effort one subagent ran on, from Claude Code's own record. */
export interface RanOn {
  agent: string;
  model: string;
  effort?: string;
}

export interface UnitResult {
  startedAt: string;
  score?: UnitScore;
  run: UnitRun;
  costUsd: number;
  harnessCostUsd: number;
  durationMs: number;
  /** Exact ids of every model the unit used, and what each subagent ran on. */
  models: string[];
  ranOn: RanOn[];
  failures: string[];
  /** Paths the fence refused the unit's sessions, once each: a fence that refuses the product's own address measures nothing. */
  refused?: string[];
  /** The account's limit cut it: it measures nothing. */
  aborted?: string;
}

/** What a container is told to run. */
export interface UnitRequest {
  unit: MatrixUnit;
  /** The measured uroboros version. */
  version: string;
  support: { family: string; modelId: string; effort: EffortLevel };
}

export const configKey = (c: MatrixConfig): string => `${c.role}/${c.modelId}/${c.effort}`;
export const caseKey = (c: MatrixCase): string => `${c.mode}/${c.case}`;
export const unitId = (u: MatrixUnit): string => [u.purpose === 'measure' ? 'run' : u.purpose, u.role, u.modelId, u.effort, u.mode, u.case.replace(/[^\w-]/g, '_'), u.rep].join('.');
