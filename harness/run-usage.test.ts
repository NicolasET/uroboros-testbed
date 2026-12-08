import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { runUsage } from './run-usage.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'run-usage-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const usage = (input: number, output: number, cacheRead: number, cacheCreation: number) => ({ inputTokens: input, outputTokens: output, cacheReadInputTokens: cacheRead, cacheCreationInputTokens: cacheCreation, webSearchRequests: 0, costUSD: 0, contextWindow: 0, maxOutputTokens: 0 });
const result = (cost: number, modelUsage: Record<string, unknown>) => JSON.stringify({ type: 'result', subtype: 'success', total_cost_usd: cost, modelUsage });

describe("a stored run's usage, read from its transcripts", () => {
  it("adds the session's result and its refuter's, every model, in order of first use", () => {
    writeFileSync(join(dir, 'transcript.jsonl'), [JSON.stringify({ type: 'system', subtype: 'init' }), JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'the "result" word in a message is not a result' }] } }), result(0.5, { 'claude-haiku-5-5': usage(1, 2, 3, 4), 'claude-opus-5-5': usage(10, 20, 30, 40) })].join('\n') + '\n');
    writeFileSync(join(dir, 'refuter-transcript.jsonl'), result(0.25, { 'claude-sonnet-5-5': usage(100, 200, 300, 400) }) + '\n');
    const u = runUsage(dir);
    assert.deepEqual(u.tokens, { input: 111, output: 222, cacheRead: 333, cacheCreation: 444 });
    assert.deepEqual(u.models, ['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5']);
    assert.equal(u.costUsd, 0.75);
  });

  it('a run with no transcript used nothing', () => {
    assert.deepEqual(runUsage(join(dir, 'gone')), { tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], costUsd: 0 });
  });
});
