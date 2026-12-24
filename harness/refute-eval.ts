// The refuter eval (`refute`, matrix only): step C's refuter on a fixed list of findings whose truth is known, on a product
// of the reviewer evals. Every configuration gets the same list, so they compare directly; the reviewer has no part.
import { mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { SCENARIO_DIR } from './config.ts';
import { readHardCases } from './hard-scenario.ts';
import { modelGuide } from './model-guide.ts';
import type { RoleProfile } from './model-profile.ts';
import { emptyRun, type OneRun } from './one-run.ts';
import type { Oracle } from './oracle.ts';
import { asReviewItem, scoreRefuter, type RefuteItem, type RefuteRun } from './refute-scoring.ts';
import { usageLimitError } from './results.ts';
import { PAUSE_REVIEW, prepareReview, refuterPrompt, type ReviewCase, type ReviewSuite } from './review-eval.ts';
import { asReviewCase, HARD_REVIEW } from './review-hard-eval.ts';
import { runSession } from './session.ts';
import { subagentReports } from './transcript.ts';
import { treeState } from './tree-state.ts';

export interface RefuteList {
  name: string;
  /** Which reviewer eval lays its product, and the case of it the list is about. */
  scenario: 'pause' | 'hard';
  on: string;
  /** Hard lists whose items touch what the reference got wrong: their product takes its corrections. */
  corrected?: boolean;
  items: RefuteItem[];
}

export const readRefuteLists = (): RefuteList[] => JSON.parse(readFileSync(join(SCENARIO_DIR, 'refute', 'lists.json'), 'utf8')) as RefuteList[];

export const suiteOf = (list: RefuteList): ReviewSuite => (list.scenario === 'hard' ? HARD_REVIEW : PAUSE_REVIEW);

/** The products a list can be about: every hard case, also one only the verifier eval measures. */
export const casesOf = (list: RefuteList): ReviewCase[] => (list.scenario === 'hard' ? readHardCases().map(asReviewCase) : PAUSE_REVIEW.cases());

export interface RefuteRequest {
  pluginDir: string;
  version: string;
  /** The session that dispatches. */
  profile: RoleProfile;
  refuter: RoleProfile;
  oracle: Oracle;
}

/** Runs one list once: the workspace of its case, one refuter dispatch, and the score of what it returned. */
export async function refuteOnce(req: RefuteRequest, list: RefuteList, dir: string): Promise<OneRun<RefuteRun>> {
  const one = emptyRun<RefuteRun>();
  const suite = suiteOf(list);
  const c = casesOf(list).find((x) => x.name === list.on);
  if (!c) throw new Error(`the list ${list.name} is about "${list.on}", which is no case of ${suite.mode}`);
  const { workspace, input } = await prepareReview(suite, req, { ...c, corrected: list.corrected }, req.refuter);
  mkdirSync(dir, { recursive: true });
  console.log(`[refute] ${basename(dir)} in ${workspace}`);
  const before = await treeState(workspace);
  const transcriptPath = join(dir, 'transcript.jsonl');
  const prompt = refuterPrompt(input, list.items.map(asReviewItem), modelGuide(req.pluginDir, req.refuter.modelId, 'Refuter'));
  const session = await runSession({ mode: 'refute', cwd: workspace, prompt, pluginDir: req.pluginDir, profile: req.profile, oracle: req.oracle, transcriptPath });
  one.costUsd = session.costUsd;
  one.durationMs = session.durationMs;
  one.usage.push(session.modelUsage);
  one.aborted = usageLimitError(session.error);
  if (one.aborted) return one;
  const report = subagentReports(transcriptPath, 'LOOP-REFUTER-RESULTS').at(-1);
  one.run = { reported: report !== undefined, items: scoreRefuter(list.items, report), touched: (await treeState(workspace)) !== before, ...(session.error ? { error: session.error } : {}) };
  if (session.error) one.failures.push(session.error);
  return one;
}
