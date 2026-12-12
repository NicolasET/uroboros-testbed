import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseArgs } from './args.ts';

describe('run arguments', () => {
  it('measures every mode but the implement, parts and solo evals when no mode is named', () => {
    assert.deepEqual(parseArgs(['--uroboros', 'v0.24.0']).modes, ['default', 'auto', 'small', 'medium', 'resume', 'models', 'goal', 'compat', 'verify', 'review']);
  });

  it('runs the hard evals only when they are named', () => {
    assert.deepEqual(parseArgs(['--modes', 'review-hard,verify-hard,implement-hard']).modes, ['review-hard', 'verify-hard', 'implement-hard']);
  });

  it('runs the solo eval only when it is named, a pilot naming its ideas', () => {
    assert.deepEqual(parseArgs(['--modes', 'solo']).modes, ['solo']);
    assert.deepEqual(parseArgs(['--modes', 'solo', '--cases', 'small']).cases, ['small']);
    assert.throws(() => parseArgs(['--orchestrator=sonnet:high', '--modes', 'solo']), /measures only/);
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
    assert.throws(() => parseArgs(['--reviewer=sonnet:high', '--modes', 'default']), /measures only review and review-hard/);
  });

  it("runs a role's hard eval when it is named, alone or with the original", () => {
    assert.deepEqual(parseArgs(['--reviewer=sonnet:high', '--modes', 'review-hard']).modes, ['review-hard']);
    assert.deepEqual(parseArgs(['--verifier=haiku:low', '--modes', 'verify,verify-hard']).modes, ['verify', 'verify-hard']);
    assert.deepEqual(parseArgs(['--implementer=sonnet:medium', '--modes', 'implement-hard']).modes, ['implement-hard']);
    assert.throws(() => parseArgs(['--verifier=haiku:low', '--modes', 'review-hard']), /measures only verify and verify-hard/);
  });

  it('puts the refuter on the review evals, the reviewer staying on the role model', () => {
    const args = parseArgs(['--refuter=sonnet:low']);
    assert.deepEqual(args.variant, { role: 'refuter', alias: 'sonnet', effort: 'low' });
    assert.deepEqual(args.modes, ['review']);
    assert.deepEqual(parseArgs(['--refuter=haiku:medium', '--modes', 'review,review-hard']).modes, ['review', 'review-hard']);
    assert.throws(() => parseArgs(['--refuter=sonnet:low', '--modes', 'verify']), /measures only review and review-hard/);
  });

  it('puts the orchestrator on the default and medium runs, the four roles staying on the role model', () => {
    const args = parseArgs(['--orchestrator=sonnet:high']);
    assert.deepEqual(args.variant, { role: 'orchestrator', alias: 'sonnet', effort: 'high' });
    assert.deepEqual(args.modes, ['default', 'medium']);
    assert.deepEqual(parseArgs(['--orchestrator=haiku:max', '--modes', 'medium']).modes, ['medium']);
    assert.throws(() => parseArgs(['--orchestrator=sonnet:high', '--modes', 'small']), /measures only default and medium/);
    assert.throws(() => parseArgs(['--orchestrator=sonnet:high', '--refuter=sonnet:high']), /one role variant per run/);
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
