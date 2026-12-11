import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { execOrThrow } from './exec.ts';
import { measureChanges, parseNumstat, summarizeChanges } from './solo-changes.ts';

describe('the size of a change', () => {
  it('reads added and removed lines per file, a binary file counting none', () => {
    assert.deepEqual(parseNumstat('3\t1\tsrc/app.ts\n-\t-\tlogo.png\n\n0\t7\ttest/old.test.ts\n'), [
      { path: 'src/app.ts', added: 3, removed: 1 },
      { path: 'logo.png', added: 0, removed: 0 },
      { path: 'test/old.test.ts', added: 0, removed: 7 },
    ]);
  });

  it('counts the process files apart and names what changed outside src/ and test/', () => {
    const size = summarizeChanges([
      { path: 'src/search.ts', added: 10, removed: 2 },
      { path: 'test/search.test.ts', added: 30, removed: 0 },
      { path: '.uroboros/max-price/goal.md', added: 40, removed: 0 },
      { path: '.uroboros/max-price/loop-state.md', added: 90, removed: 0 },
      { path: 'README.md', added: 4, removed: 1 },
      { path: '.gitignore', added: 1, removed: 0 },
    ]);
    assert.deepEqual(size, { files: 4, added: 45, removed: 3, processFiles: 2, elsewhere: ['.gitignore', 'README.md'] });
  });

  it('measures a workspace against its first commit: committed, uncommitted and new files, ignored ones left out', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'uro-testbed-solo-changes-'));
    const git = (...args: string[]) => execOrThrow('git', args, dir);
    const write = (path: string, text: string) => {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), text);
    };
    await git('init', '--quiet', '--initial-branch', 'main');
    await git('config', 'user.email', 'testbed@uroboros.local');
    await git('config', 'user.name', 'uroboros testbed');
    write('.gitignore', 'node_modules/\n');
    write('src/app.ts', 'one\ntwo\nthree\n');
    write('src/gone.ts', 'a\nb\n');
    await git('add', '-A');
    await git('commit', '--quiet', '-m', 'fixture');

    // Committed on a feature branch, as the loop leaves its work.
    await git('checkout', '--quiet', '-b', 'goal/x');
    write('src/app.ts', 'one\n2\nthree\nfour\n');
    await git('commit', '--quiet', '-am', 'change');
    // Left uncommitted, as a session with no plugin may leave its work.
    rmSync(join(dir, 'src/gone.ts'));
    write('test/app.test.ts', 'x\ny\nz');
    write('.uroboros/x/goal.md', 'goal\n');
    write('node_modules/dep/index.js', 'ignored\n');

    assert.deepEqual(await measureChanges(dir), { files: 3, added: 5, removed: 3, processFiles: 1, elsewhere: [] });
  });
});
