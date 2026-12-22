// Step C's refuter for a stored reviewer eval run whose report the harness could not read when it ran, so no refuter
// ran on it. It runs now in the run's own workspace, which the harness keeps, with the dispatch the live run would
// have sent. That dispatch is only trusted when the workspace is still the round the reviewer saw and step B's prompt,
// rebuilt from it, is the one the stored reviewer received word for word; otherwise nothing runs.
import { existsSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { execOrThrow } from './exec.ts';
import type { FixedFeature } from './fixed-feature.ts';
import type { RoleProfile } from './model-profile.ts';
import type { Oracle } from './oracle.ts';
import type { Mode } from './config.ts';
import type { ReplayOutcome } from './rescore-review.ts';
import { modelGuide } from './model-guide.ts';
import { changedFiles, refuterPrompt, stepBPrompt, type StepBInput } from './review-eval.ts';
import type { ReviewItem } from './review-scoring.ts';
import { runSession } from './session.ts';
import { snapshot } from './snapshot.ts';
import { subagentReports } from './transcript.ts';
import { treeState } from './tree-state.ts';

export interface ReplayContext {
  mode: Mode;
  version: string;
  pluginDir: string;
  feature: FixedFeature;
  /** The session that dispatches: the role model. */
  session: RoleProfile;
  reviewer: RoleProfile;
  refuter: RoleProfile;
  oracle: Oracle;
}

/** What the stored run recorded about its workspace. */
export interface StoredFacts {
  gateGreen: boolean;
  touched: boolean;
}

type Message = { type?: string; subtype?: string; cwd?: string; message?: { content?: string | Array<{ type: string; text?: string }> } };

const messages = (transcriptPath: string): Message[] =>
  readFileSync(transcriptPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Message);

/** The workspace a stored session ran in. */
export function storedWorkspace(transcriptPath: string): string {
  const cwd = messages(transcriptPath).find((m) => m.type === 'system' && m.subtype === 'init')?.cwd;
  if (!cwd) throw new Error(`${transcriptPath}: no session start recorded`);
  return cwd;
}

/** The prompt the dispatched reviewer received: the first user message that opens with the dispatch's first line. */
export function receivedDispatch(transcriptPath: string): string | undefined {
  for (const m of messages(transcriptPath)) {
    if (m.type !== 'user') continue;
    const content = m.message?.content;
    const text = typeof content === 'string' ? content : content?.find((part) => part.type === 'text')?.text;
    if (text?.startsWith('INSTRUCTIONS: ')) return text;
  }
  return undefined;
}

/** The text between the markers of a dispatch-verbatim prompt: what the main thread hands the agent. */
export function dispatchOf(prompt: string): string {
  const start = prompt.indexOf('\n<<<\n');
  const end = prompt.lastIndexOf('\n>>>');
  if (start < 0 || end < start) throw new Error('not a dispatch-verbatim prompt');
  return prompt.slice(start + 5, end);
}

/** A line `- <name>: <value>` the orchestrator recorded in the state file. */
function stateLine(state: string, name: string): string {
  const value = new RegExp(`^- ${name}: (\\S.*)$`, 'm').exec(state)?.[1]?.trim();
  if (!value) throw new Error(`the state file records no ${name}`);
  return value;
}

/** Step B's inputs as the live run built them, from the stored run's workspace, checked against what its reviewer received. */
export async function rebuiltInput(transcriptPath: string, ctx: ReplayContext, stored: StoredFacts): Promise<StepBInput> {
  if (!stored.gateGreen) throw new Error('the stored gate was not green, and which command failed is not recorded');
  if (stored.touched) throw new Error('the stored reviewer changed its workspace');
  const workspace = storedWorkspace(transcriptPath);
  if (!existsSync(workspace)) throw new Error(`the workspace ${workspace} is gone`);
  const state = readFileSync(join(workspace, ctx.feature.path, 'loop-state.md'), 'utf8');
  const base = stateLine(state, 'BASE TREE');
  const round = stateLine(state, 'ROUND TREE 1');
  // The round snapshot was taken before the orchestrator recorded it in the state file: that file alone may differ.
  const now = await snapshot(workspace);
  const moved = (await execOrThrow('git', ['diff', '--name-only', round, now], workspace)).split(/\r?\n/).filter(Boolean);
  const statePath = `${ctx.feature.path.split(sep).join('/')}/loop-state.md`;
  if (moved.some((f) => f !== statePath)) throw new Error(`${workspace} is no longer the round the reviewer saw (${round}): ${moved.join(', ')}`);
  const trees = { base, round, runDiff: join(workspace, '.git', 'uroboros', 'run.diff'), privateRecord: /^- PRIVATE RECORD: (\S.*)$/m.exec(state)?.[1]?.trim() };
  const reviewRules = /^- REVIEW RULES: (\S.*)$/m.exec(state)?.[1]?.trim();
  const input: StepBInput = {
    workspace,
    pluginDir: ctx.pluginDir,
    version: ctx.version,
    profile: ctx.reviewer,
    changed: await changedFiles(workspace, ctx.version, trees),
    diffStat: await execOrThrow('git', ['diff', '--stat', base, round], workspace),
    gate: { test: true, typecheck: true, lint: true },
    guide: modelGuide(ctx.pluginDir, ctx.reviewer.modelId, 'Reviewer'),
    runDiff: trees.runDiff,
    reviewRules: reviewRules && reviewRules !== 'none' ? join(workspace, '.git', 'uroboros', 'review-rules.md') : undefined,
    privateRecord: trees.privateRecord,
    feature: ctx.feature,
  };
  const received = receivedDispatch(transcriptPath);
  if (received === undefined) throw new Error(`${transcriptPath}: the reviewer's prompt is not recorded`);
  const rebuilt = dispatchOf(stepBPrompt(input));
  if (received.replace(/\r\n/g, '\n') !== rebuilt.replace(/\r\n/g, '\n')) throw new Error(`${transcriptPath}: step B's prompt rebuilt from ${workspace} is not the one the reviewer received`);
  return input;
}

/** Runs step C's refuter on `items` in the stored run's workspace, writing its transcript beside the reviewer's. */
export async function replayRefuter(runPath: string, items: ReviewItem[], ctx: ReplayContext, stored: StoredFacts): Promise<ReplayOutcome> {
  const transcriptPath = join(runPath, 'refuter-transcript.jsonl');
  if (existsSync(transcriptPath)) throw new Error(`${transcriptPath} already exists`);
  const input = await rebuiltInput(join(runPath, 'transcript.jsonl'), ctx, stored);
  const before = await treeState(input.workspace);
  const guide = modelGuide(ctx.pluginDir, ctx.refuter.modelId, 'Refuter');
  const session = await runSession({ mode: ctx.mode, cwd: input.workspace, prompt: refuterPrompt({ ...input, profile: ctx.refuter }, items, guide), pluginDir: ctx.pluginDir, profile: ctx.session, oracle: ctx.oracle, transcriptPath });
  return {
    result: subagentReports(transcriptPath, 'LOOP-REFUTER-RESULTS').at(-1),
    costUsd: session.costUsd,
    durationMs: session.durationMs,
    modelUsage: session.modelUsage,
    error: session.error,
    touched: (await treeState(input.workspace)) !== before,
  };
}
