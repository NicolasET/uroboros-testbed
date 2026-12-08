import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseWorkLine, readRunWork } from './run-work.ts';

const workspace = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), 'uro-testbed-work-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};

describe('the type of work a run recorded', () => {
  it('reads the first word after WORK:, with or without list and bold marks', () => {
    assert.deepEqual(parseWorkLine('SIZE: medium\nWORK: hard — migration of stored data: CSV to JSON Lines (set by the run)\n'), {
      type: 'hard',
      line: 'WORK: hard — migration of stored data: CSV to JSON Lines (set by the run)',
    });
    assert.equal(parseWorkLine('- **WORK:** feature — no signal of the list (set by the run)')?.type, 'feature');
    assert.equal(parseWorkLine('**WORK**: hard — concurrency: two writers (set by the run)')?.type, 'hard');
    assert.equal(parseWorkLine('WORK:\nSIZE: medium'), undefined, 'a bare placeholder has no type');
    assert.equal(parseWorkLine('WORK hard on the parser'), undefined, 'no colon, no WORK line');
    assert.equal(parseWorkLine('WORK: unknown'), undefined);
    assert.equal(parseWorkLine('the type of work is hard'), undefined);
  });

  it('reads the state file the marker names before any other loop-state.md', () => {
    const dir = workspace({
      '.uroboros/active-run.json': '\uFEFF' + JSON.stringify({ status: 'active', state_file: '.uroboros/zz-search/loop-state.md' }),
      '.uroboros/aa-older/loop-state.md': 'WORK: feature — no signal of the list (set by the run)\n',
      '.uroboros/zz-search/loop-state.md': 'WORK: hard — performance target: answer in 200 ms (set by the run)\n',
    });
    assert.equal(readRunWork(dir)?.type, 'hard');
  });

  it("reads the feature's loop-state.md first, the intake draft when intake has not ended, and nothing otherwise", () => {
    const both = workspace({ '.uroboros/search/loop-state.md': 'WORK: hard — concurrency: two writers (set by the user)\n', '.uroboros/intake.md': 'WORK: feature — no signal of the list (set by the run)\n' });
    assert.equal(readRunWork(both)?.type, 'hard');
    assert.equal(readRunWork(workspace({ '.uroboros/intake.md': 'SESSION: x\nWORK: feature — no signal of the list (set by the run)\n' }))?.type, 'feature');
    assert.equal(readRunWork(workspace({ '.uroboros/intake.md': 'SESSION: x\n' })), undefined);
    assert.equal(readRunWork(workspace({})), undefined);
  });
});
