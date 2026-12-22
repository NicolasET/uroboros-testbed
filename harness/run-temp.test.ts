import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSweep } from './run-temp.ts';

describe('what a gate left in the run’s temporary folder', () => {
  it('counts the caches of Node and tsx as there before the change, and anything else as new', () => {
    assert.deepEqual(parseSweep('TEMP DIR: /t/uroboros-run-ab\nTEMP LEFT: none\n'), { dir: '/t/uroboros-run-ab', left: 'none', added: 'none' });
    assert.equal(parseSweep('TEMP DIR: /t/x\nTEMP LEFT: 2 entries, 6.8 MB — node-compile-* ×1, tsx-* ×1\n').added, 'none');
    assert.equal(parseSweep('TEMP DIR: /t/x\nTEMP LEFT: 3 entries, 3 KB — listings-* ×2, tsx-0 ×1\n').added, 'listings-* ×2');
  });

  it('refuses a folder the plugin could not use', () => {
    assert.throws(() => parseSweep('TEMP DIR: unavailable — a link\n'), /unavailable/);
  });
});
