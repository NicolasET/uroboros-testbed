import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyRun, EvalTally, type OneRun } from './one-run.ts';

const usage = (inputTokens: number) => ({ 'claude-x': { inputTokens, outputTokens: 1, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, webSearchRequests: 0, costUSD: 1, contextWindow: 1, maxOutputTokens: 1 } });
const one = (extra: Partial<OneRun<string>>): OneRun<string> => ({ ...emptyRun<string>(), ...extra });

describe('EvalTally', () => {
  it('adds every session up, two of the same model included, and names each failure by its run', () => {
    const tally = new EvalTally();
    assert.equal(tally.add('rank-1', one({ run: 'a', costUsd: 1, durationMs: 10, harnessCostUsd: 0.5, questionsAsked: 1, usage: [usage(3), usage(4)] })), 'a');
    tally.add('rank-2', one({ run: 'b', costUsd: 2, durationMs: 20, usage: [usage(5)], failures: ['judge: no answer'] }));
    const r = tally.result({ ok: true });
    assert.deepEqual([r.costUsd, r.durationMs, r.harnessCostUsd, r.questionsAsked, r.tokens.input], [3, 30, 0.5, 1, 12]);
    assert.deepEqual(r.models, ['claude-x']);
    assert.equal(r.error, 'rank-2: judge: no answer');
    assert.equal(r.e2e.pass, true);
  });

  it('keeps the limit that cut a run, and what that run cost', () => {
    const tally = new EvalTally();
    assert.equal(tally.add('rank-1', one({ costUsd: 1, aborted: 'You hit your weekly limit' })), undefined);
    assert.equal(tally.result({ ok: false }).aborted, 'You hit your weekly limit');
    assert.equal(tally.result({}).costUsd, 1);
  });
});
