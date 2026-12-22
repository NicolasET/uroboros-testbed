import { readFileSync } from 'node:fs';
import type { FixedWork } from './fixed-state.ts';

/** Where an eval's fixed feature sits in its workspace and what a dispatch says of it: the pause-listing feature, or the hard evals' own. */
export interface FixedFeature {
  /** The feature's directory inside the workspace, relative to it. */
  path: string;
  /** The state file the DECISION LOG lines are read from, as the scenario holds it. */
  stateSource: string;
  /** A large run's feature has a `plan.md`, which a dispatch passes as `PLAN_FILE` after `GOAL_FILE`. */
  plan: boolean;
  /** Its type of work, recorded from uroboros 1.5.0. */
  work: FixedWork;
}

/** The DECISION LOG lines of a fixed state file, so the prompt and the file say the same. */
export function decisionLog(stateSource: string): string {
  return readFileSync(stateSource, 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^- D\d+ /.test(line))
    .join('\n');
}
