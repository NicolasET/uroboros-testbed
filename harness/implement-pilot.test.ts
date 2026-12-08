import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { implementPlan } from './implement-pilot.ts';

const variants = [{ name: 'default' }, { name: 'parallel=3' }];

describe('what an implement eval runs', () => {
  it('runs every variant the full number of times without --cases', () => {
    assert.deepEqual(implementPlan(variants, 3), { variants, runs: 3 });
  });

  it('runs only the named variants, once each, in a pilot', () => {
    assert.deepEqual(implementPlan(variants, 3, ['default']), { variants: [{ name: 'default' }], runs: 1 });
    assert.deepEqual(implementPlan(variants, 3, ['parallel=3', 'default']), { variants, runs: 1 });
  });

  it('refuses a pilot that names no variant of the eval', () => {
    assert.throws(() => implementPlan(variants, 3, ['clean']), /names no variant/);
  });
});
