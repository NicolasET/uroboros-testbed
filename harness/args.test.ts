import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseArgs } from './args.ts';

describe('run arguments', () => {
  it('measures every mode but the implement and parts evals when no mode is named', () => {
    assert.deepEqual(parseArgs(['--uroboros', 'v0.24.0']).modes, ['default', 'auto', 'small', 'medium', 'resume', 'models', 'goal', 'compat', 'verify', 'review']);
  });

  it('runs the implement eval when it is named, and refuses an unknown mode', () => {
    assert.deepEqual(parseArgs(['--modes', 'implement']).modes, ['implement']);
    assert.throws(() => parseArgs(['--modes', 'fast']), /unknown mode/);
  });

  it('takes the eval cases of a pilot', () => {
    assert.deepEqual(parseArgs(['--modes', 'review,verify', '--cases', 'rule, rank']).cases, ['rule', 'rank']);
    assert.equal(parseArgs([]).cases, undefined);
  });
});

describe('a role variant', () => {
  it('runs the eval of the role it changes, and no other mode', () => {
    const args = parseArgs(['--uroboros', 'v1.1.0', '--reviewer=sonnet:high']);
    assert.deepEqual(args.variant, { role: 'reviewer', alias: 'sonnet', effort: 'high' });
    assert.deepEqual(args.modes, ['review']);
    assert.deepEqual(parseArgs(['--verifier=fable:medium', '--modes', 'verify']).modes, ['verify']);
    assert.deepEqual(parseArgs(['--implementer=opus:high']).modes, ['implement']);
    assert.throws(() => parseArgs(['--reviewer=sonnet:high', '--modes', 'default']), /measures the review mode only/);
  });

  it('refuses two roles at once, an unknown model and an unknown effort', () => {
    assert.throws(() => parseArgs(['--reviewer=sonnet:high', '--verifier=sonnet:high']), /one role variant per run/);
    assert.throws(() => parseArgs(['--reviewer=gpt:high']), /unknown model "gpt"/);
    assert.throws(() => parseArgs(['--reviewer=sonnet:extreme']), /unknown effort "extreme"/);
    assert.throws(() => parseArgs(['--reviewer=sonnet']), /unknown effort ""/);
  });

  it('leaves a run without one as it was', () => {
    assert.equal(parseArgs(['--modes', 'review']).variant, undefined);
  });
});
