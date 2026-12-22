import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { execOrThrow } from './exec.ts';
import { hardFeature, readHardCases } from './hard-scenario.ts';
import type { RoleProfile } from './model-profile.ts';
import { Oracle } from './oracle.ts';
import { dispatchOf, rebuiltInput, receivedDispatch, storedWorkspace, type ReplayContext } from './refuter-replay.ts';
import { prepareReviewHard } from './review-hard-eval.ts';
import { modelGuide } from './model-guide.ts';
import { changedFiles, stepBPrompt, type StepBInput } from './review-eval.ts';

const V = '1.3.0';
const profile = { alias: 'opus', effort: 'medium', modelId: 'claude-opus-5-5', claudeCodeVersion: '0' } as RoleProfile;
const pluginDir = '/no-plugin';
const stored = { gateGreen: true, touched: false };

let runDir: string;
let workspace: string;
let live: StepBInput;
const ctx = (): ReplayContext => ({ mode: 'review-hard', version: V, pluginDir, feature: hardFeature('review'), session: profile, reviewer: profile, refuter: profile, oracle: new Oracle('', join(runDir, 'oracle-log.jsonl')) });

/** A stored reviewer transcript: the session start in `cwd`, and the dispatch the reviewer received. */
function storeTranscript(cwd: string, dispatch: string): string {
  const path = join(runDir, 'transcript.jsonl');
  const lines = [
    { type: 'system', subtype: 'init', cwd },
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Agent' }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'text', text: dispatch }] } },
  ];
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return path;
}

before(async () => {
  runDir = mkdtempSync(join(tmpdir(), 'refuter-replay-'));
  // The workspace and step B's inputs exactly as the live loop builds them (`runReviewerEval`).
  const prepared = await prepareReviewHard(readHardCases().find((c) => c.name === 'rerun-guard')!, V);
  workspace = prepared.workspace;
  const trees = prepared.trees;
  live = {
    workspace,
    pluginDir,
    version: V,
    profile,
    changed: await changedFiles(workspace, V, trees),
    diffStat: await execOrThrow('git', ['diff', '--stat', trees.base, trees.round], workspace),
    gate: { test: true, typecheck: true, lint: true },
    guide: modelGuide(pluginDir, profile.modelId, 'Reviewer'),
    runDiff: trees.runDiff,
    reviewRules: trees.reviewRules,
    privateRecord: trees.privateRecord,
    feature: hardFeature('review'),
  };
});
after(() => rmSync(runDir, { recursive: true, force: true }));

describe('replaying a refuter that never ran', () => {
  it("reads the stored session's workspace and the dispatch its reviewer received", () => {
    const dispatch = dispatchOf(stepBPrompt(live));
    const path = storeTranscript(workspace, dispatch);
    assert.equal(storedWorkspace(path), workspace);
    assert.equal(receivedDispatch(path), dispatch);
    assert.match(dispatch, /^INSTRUCTIONS: .*reviewer-instructions\.md\nPHASE: implement\nROUND: 1\n/);
    assert.doesNotMatch(dispatch, /<<<|>>>/);
  });

  it("rebuilds step B's inputs from the kept workspace, identical to the live ones", async () => {
    const path = storeTranscript(workspace, dispatchOf(stepBPrompt(live)));
    const input = await rebuiltInput(path, ctx(), stored);
    assert.equal(stepBPrompt(input), stepBPrompt(live));
  });

  it('refuses when the reviewer received another dispatch', async () => {
    const path = storeTranscript(workspace, dispatchOf(stepBPrompt(live)).replace('ROUND: 1', 'ROUND: 2'));
    await assert.rejects(rebuiltInput(path, ctx(), stored), /is not the one the reviewer received/);
  });

  it('refuses when the stored gate was red or the reviewer changed the workspace', async () => {
    const path = storeTranscript(workspace, dispatchOf(stepBPrompt(live)));
    await assert.rejects(rebuiltInput(path, ctx(), { gateGreen: false, touched: false }), /gate was not green/);
    await assert.rejects(rebuiltInput(path, ctx(), { gateGreen: true, touched: true }), /changed its workspace/);
  });

  it('refuses when the workspace is no longer the round the reviewer saw', async () => {
    const path = storeTranscript(workspace, dispatchOf(stepBPrompt(live)));
    appendFileSync(join(workspace, 'src', 'migration.ts'), '\n// changed after the run\n');
    await assert.rejects(rebuiltInput(path, ctx(), stored), /no longer the round the reviewer saw \(\w+\): .*src\/migration\.ts$/);
  });

  it('refuses when the workspace is gone', async () => {
    const path = storeTranscript(join(runDir, 'gone'), dispatchOf(stepBPrompt(live)));
    await assert.rejects(rebuiltInput(path, ctx(), stored), /is gone/);
  });
});
