import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseArgs } from './args.ts';
import { resultDirFor } from './result-dir.ts';

const at = (...argv: string[]) => resultDirFor(join('r'), join('runs', 'v1.3.0-x'), 'v1.3.0', parseArgs(argv));

describe('where a result is written', () => {
  it("a run on the role model writes its version's result", () => {
    assert.equal(at('--modes', 'review-hard'), join('r', 'v1.3.0'));
  });

  it("a variant writes beside it, under the role, the model and the effort, the hard evals included", () => {
    assert.equal(at('--reviewer=sonnet:high', '--modes', 'review-hard'), join('r', 'v1.3.0', 'variants', 'reviewer-sonnet-high'));
    assert.equal(at('--refuter=haiku:low'), join('r', 'v1.3.0', 'variants', 'refuter-haiku-low'));
    assert.equal(at('--orchestrator=sonnet:medium'), join('r', 'v1.3.0', 'variants', 'orchestrator-sonnet-medium'));
  });

  it('a pilot never writes in results/, a variant pilot neither', () => {
    assert.equal(at('--modes', 'verify-hard', '--cases', 'ids'), join('runs', 'v1.3.0-x', 'pilot-result'));
    assert.equal(at('--refuter=sonnet:low', '--cases', 'rerun'), join('runs', 'v1.3.0-x', 'pilot-result'));
  });
});
