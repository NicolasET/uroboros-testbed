import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { parseSpliceArgs } from './splice-args.ts';

describe('the arguments of npm run splice', () => {
  it('reads the result, the pilot, the reason, the run to replace and a dry run, in any order', () => {
    assert.deepEqual(parseSpliceArgs(['--pilot', 'runs/p', 'results/1.3.0', '--why', ' stopped on a point now decided ', '--run', '2', '--dry-run']), {
      resultDir: resolve('results/1.3.0'),
      pilotRunDir: resolve('runs/p'),
      why: 'stopped on a point now decided',
      target: { kind: 'run', run: 2 },
      dryRun: true,
    });
    assert.deepEqual(parseSpliceArgs(['results/1.3.0', '--pilot', 'runs/p', '--why', 'clean copy']).target, { kind: 'cases' });
  });

  it('refuses a call without a result, a pilot or a reason, and a run that is not a number from 1', () => {
    assert.throws(() => parseSpliceArgs(['--pilot', 'runs/p', '--why', 'x']), /usage: npm run splice/);
    assert.throws(() => parseSpliceArgs(['results/1.3.0', '--why', 'x']), /usage/);
    assert.throws(() => parseSpliceArgs(['results/1.3.0', '--pilot', 'runs/p', '--why', '  ']), /usage/);
    assert.throws(() => parseSpliceArgs(['results/1.3.0', '--pilot', 'runs/p', '--why', 'x', '--run', '0']), /--run takes the stored run's number/);
  });
});
