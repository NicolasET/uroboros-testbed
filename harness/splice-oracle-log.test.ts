import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { appendPilotExchanges } from './splice-oracle-log.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'splice-oracle-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const line = (mode: string, q: string) => JSON.stringify({ at: '2026-12-08T00:00:00.000Z', mode, questions: [{ question: q }], answers: ['No sé'] });

describe("a spliced pilot's oracle exchanges", () => {
  it("are added after the stored ones, only the spliced mode's", () => {
    const result = join(dir, 'result.jsonl');
    const pilot = join(dir, 'pilot.jsonl');
    writeFileSync(result, line('implement-hard', 'stored') + '\n');
    writeFileSync(pilot, [line('implement-hard', 'pilot'), line('default', 'other mode')].join('\n') + '\n');
    assert.equal(appendPilotExchanges(pilot, result, 'implement-hard'), 1);
    assert.deepEqual(readFileSync(result, 'utf8').trim().split('\n').map((l) => (JSON.parse(l) as { questions: Array<{ question: string }> }).questions[0]!.question), ['stored', 'pilot']);
  });

  it('change nothing when the pilot asked nothing', () => {
    const result = join(dir, 'result.jsonl');
    writeFileSync(result, line('review-hard', 'stored') + '\n');
    assert.equal(appendPilotExchanges(join(dir, 'none.jsonl'), result, 'review-hard'), 0);
    assert.equal(readFileSync(result, 'utf8'), line('review-hard', 'stored') + '\n');
  });
});
