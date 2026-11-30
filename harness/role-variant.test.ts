import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fillState, promptFor, variantsFor, withImplementer } from './implement-eval.ts';
import { modelFlags, type RoleProfile } from './model-profile.ts';
import { variantName } from './role-variant.ts';

const roleModel: RoleProfile = { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: 'x' };
const sonnet: RoleProfile = { alias: 'sonnet', modelId: 'claude-sonnet-5-5', effort: 'high', claudeCodeVersion: 'x' };

describe('a role variant in what uroboros is told', () => {
  it('names the result directory after the role, the model and the effort', () => {
    assert.equal(variantName({ role: 'reviewer', alias: 'fable', effort: 'medium' }), 'reviewer-fable-medium');
  });

  it('keeps the flags of a run on the role model as they were', () => {
    assert.equal(modelFlags('1.1.0', roleModel), '--reviewer=opus:medium --implementer=opus:medium');
  });

  it("gives the implementer its own flag and leaves the reviewer's on the role model", () => {
    assert.equal(modelFlags('1.1.0', roleModel, sonnet), '--reviewer=opus:medium --implementer=sonnet:high');
    const [byDefault] = variantsFor('1.1.0');
    assert.equal(promptFor('1.1.0', roleModel, byDefault!, sonnet), '/uroboros:run --reviewer=opus:medium --implementer=sonnet:high');
  });

  it("names all four roles from the version that asks each one, the refuter and the verifier on the reviewer's model", () => {
    assert.equal(modelFlags('1.2.0', roleModel), '--reviewer=opus:medium --implementer=opus:medium --refuter=opus:medium --verifier=opus:medium');
    assert.equal(modelFlags('1.2.0', roleModel, sonnet), '--reviewer=opus:medium --implementer=sonnet:high --refuter=opus:medium --verifier=opus:medium');
  });

  it("records the implementer's choice in the state file, and nothing else", () => {
    const template = ['- Reviewer: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.', '- Implementer: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.'].join('\n');
    const state = fillState(template, { ALIAS: 'opus', EFFORT: 'medium', MODEL_ID: 'claude-opus-5-5' });
    assert.equal(
      withImplementer(state, sonnet),
      ['- Reviewer: opus / medium (user-given via flag) → claude-opus-5-5.', '- Implementer: sonnet / high (user-given via flag) → claude-sonnet-5-5.'].join('\n'),
    );
    assert.throws(() => withImplementer('- Reviewer: opus / medium', sonnet), /records no implementer choice/);
  });
});
