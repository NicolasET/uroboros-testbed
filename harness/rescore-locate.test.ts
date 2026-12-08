import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { runStart, storedRunDir } from './rescore-locate.ts';

describe('finding the run a stored mode was measured in', () => {
  it("reads a run directory's start from its name, for its own label only", () => {
    assert.equal(runStart('1.3.0-2026-12-07T20-08-47-762Z', '1.3.0'), '2026-12-07T20:08:47.762Z');
    assert.equal(runStart('1.3.0+61907c2.dirty-2026-12-03T22-31-34-801Z', '1.3.0'), undefined);
    assert.equal(runStart('grid-1.3.0.log', '1.3.0'), undefined);
  });

  it('takes the last run that started before the mode and holds its directory', () => {
    const runs = mkdtempSync(join(tmpdir(), 'rescore-runs-'));
    try {
      for (const [name, mode] of [
        ['1.3.0-2026-12-07T14-58-04-762Z', 'review'],
        ['1.3.0-2026-12-07T20-08-47-762Z', 'review-hard'],
        ['1.3.0-2026-12-07T21-02-16-561Z', 'review'],
        ['1.3.0+61907c2.dirty-2026-12-07T21-30-00-000Z', 'review'],
      ] as const) mkdirSync(join(runs, name, mode), { recursive: true });
      assert.equal(storedRunDir(runs, '1.3.0', 'review', '2026-12-07T20:30:00.000Z'), join(runs, '1.3.0-2026-12-07T14-58-04-762Z'));
      assert.equal(storedRunDir(runs, '1.3.0', 'review', '2026-12-07T21:02:20.000Z'), join(runs, '1.3.0-2026-12-07T21-02-16-561Z'));
      assert.equal(storedRunDir(runs, '1.3.0', 'review-hard', '2026-12-07T20:08:50.320Z'), join(runs, '1.3.0-2026-12-07T20-08-47-762Z'));
      assert.throws(() => storedRunDir(runs, '1.3.0', 'verify', '2026-12-08T00:00:00.000Z'), /no run of 1\.3\.0 holds verify/);
    } finally {
      rmSync(runs, { recursive: true, force: true });
    }
  });
});
