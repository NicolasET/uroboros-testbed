// The end-to-end checks a spliced mode is held to: the live loop's own functions for its eval, nothing restated.
import { IMPLEMENT_EVAL_RUNS } from './config.ts';
import { implementChecks } from './implement-eval.ts';
import type { ModeResult } from './results.ts';
import { REFUTER_FROM } from './review-eval.ts';
import { reviewChecks } from './review-scoring.ts';
import { verifyChecks } from './verify-eval.ts';
import { atLeast } from './versions.ts';

/** The checks of `mode` as it now stands, for uroboros `version`. A full implement eval runs every variant `IMPLEMENT_EVAL_RUNS` times. */
export function modeChecks(mode: ModeResult, version: string): Record<string, boolean> {
  if (mode.reviewerEval) return reviewChecks(mode.reviewerEval.cases.flatMap((c) => c.runs), atLeast(version, REFUTER_FROM));
  if (mode.verifierEval) return verifyChecks(mode.verifierEval.cases.flatMap((c) => c.runs));
  if (mode.implementEval) {
    const variants = mode.implementEval.variants;
    return implementChecks(variants.flatMap((v) => v.runs), IMPLEMENT_EVAL_RUNS * variants.length, version);
  }
  throw new Error(`${mode.mode} holds no eval with end-to-end checks splice knows`);
}
