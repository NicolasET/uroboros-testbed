import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { projectSlug, readSubagentMetas, sessionFiles } from './claude-session-files.ts';
import { median, orchestratorTokens, percentile, sessionOrchestratorTokens } from './orchestrator-tokens.ts';

/** One entry per content block, as Claude Code writes them: the same id, the usage so far. */
const entry = (id: string, usage: Record<string, number>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type: 'assistant', isSidechain: false, message: { id, model: 'claude-opus-5-5', usage }, ...extra });
const usage = (input: number, read: number, creation: number, output: number) => ({ input_tokens: input, cache_read_input_tokens: read, cache_creation_input_tokens: creation, output_tokens: output });

const SAMPLE = [
  JSON.stringify({ type: 'user', message: { content: '/uroboros:run …' } }),
  entry('m1', usage(10, 0, 1000, 5)),
  entry('m1', usage(10, 0, 1000, 300)),
  entry('m2', usage(2, 1000, 100, 50)),
  entry('m3', usage(1, 1100, 900, 20)),
  entry('m3', usage(1, 1100, 900, 700)),
  entry('s1', usage(5, 50000, 0, 9), { isSidechain: true }),
  JSON.stringify({ type: 'assistant', message: { id: 'x', model: '<synthetic>', usage: usage(0, 0, 0, 0) } }),
  JSON.stringify({ type: 'attachment', message: { usage: usage(1, 1, 1, 1) } }),
].join('\n');

describe("the orchestrator's tokens", () => {
  it('counts each request once, with the usage of its last entry, and only the main thread', () => {
    assert.deepEqual(orchestratorTokens(SAMPLE), {
      requests: 3,
      medianContext: 1102,
      p90Context: 2001,
      input: 13,
      output: 1050,
      cacheRead: 2100,
      cacheCreation: 2000,
      total: 13 + 1050 + 2100 + 2000,
    });
  });

  it('reads an empty session as no requests', () => {
    assert.equal(orchestratorTokens('').requests, 0);
    assert.equal(orchestratorTokens('').medianContext, 0);
  });

  it('takes the median and the nearest-rank percentile', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([1, 2, 3, 4]), 3);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9), 9);
    assert.equal(percentile([5], 0.9), 5);
  });

  it("finds Claude Code's record of a session by its working directory, and its subagents' models", () => {
    const projects = mkdtempSync(join(tmpdir(), 'uro-testbed-projects-'));
    const cwd = 'C:\\uro-testbed-work\\models-AbC123';
    assert.equal(projectSlug(cwd), 'C--uro-testbed-work-models-AbC123');
    const dir = join(projects, projectSlug(cwd));
    mkdirSync(join(dir, 'sid', 'subagents'), { recursive: true });
    writeFileSync(join(dir, 'sid.jsonl'), SAMPLE);
    writeFileSync(join(dir, 'sid', 'subagents', 'agent-a1.meta.json'), JSON.stringify({ agentType: 'uroboros:uroboros-verifier', toolUseId: 'toolu_1', model: 'opus', effort: 'medium' }));
    writeFileSync(join(dir, 'sid', 'subagents', 'agent-a1.jsonl'), '');
    const files = sessionFiles(cwd, 'sid', projects);
    assert.ok(files);
    assert.deepEqual(readSubagentMetas(files.subagentsDir).map((m) => [m.toolUseId, m.model, m.effort]), [['toolu_1', 'opus', 'medium']]);
    assert.equal(sessionFiles('C:\\elsewhere', 'sid', projects)?.transcript, files.transcript, 'found by its id when the folder name differs');
    assert.equal(sessionFiles(cwd, 'other', projects), undefined);
    assert.equal(sessionOrchestratorTokens(cwd, undefined), undefined);
  });
});
