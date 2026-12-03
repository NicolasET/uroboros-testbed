import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { checkEndToEnd } from './checks.ts';
import { markerComplete } from './implement-eval.ts';
import { BOM_NOTE, markerFields, markerRows, readRunMarker } from './run-marker.ts';

const MARKER = '{"mode": "goal", "status": "complete", "session_id": "s"}';
const UNREADABLE = 'marker readable as the hooks read it (not: a byte-order mark (U+FEFF) before the JSON)';

function workspace(marker?: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'uro-testbed-marker-'));
  if (marker !== undefined) {
    mkdirSync(join(dir, '.uroboros'), { recursive: true });
    writeFileSync(join(dir, '.uroboros', 'active-run.json'), marker);
  }
  return dir;
}

const session = { costUsd: 0, durationMs: 0, modelUsage: {}, finalText: '' };

describe('the run marker', () => {
  it('reads a marker the way the hooks do', () => {
    assert.deepEqual(readRunMarker(workspace(MARKER), '1.2.0'), { found: true, status: 'complete', bom: false });
    assert.deepEqual(readRunMarker(workspace(), '1.3.0'), { found: false });
    assert.deepEqual(markerRows(workspace(MARKER), '1.2.0'), { check: ['marker closed as complete', true] });
    assert.deepEqual(markerRows(workspace(MARKER), '1.3.0'), { check: ['marker closed as complete', true], note: [BOM_NOTE, true] });
    assert.deepEqual(markerRows(workspace(), '1.3.0'), { check: ['marker closed as complete', false] });
  });

  it('before 1.3.0, reports a byte-order mark before the JSON as unreadable, as those hooks failed on it', () => {
    const dir = workspace(`﻿${MARKER}`);
    assert.deepEqual(readRunMarker(dir, '1.2.0'), { found: true, unreadable: 'a byte-order mark (U+FEFF) before the JSON' });
    assert.deepEqual(markerRows(dir, '1.2.0'), { check: [UNREADABLE, false] });
    const broken = readRunMarker(workspace('{"status": '), '1.3.0');
    assert.ok('unreadable' in broken && broken.unreadable.length > 0);
  });

  it('from 1.3.0, reads it as its hooks do and reports the mark apart', () => {
    const dir = workspace(`﻿${MARKER}`);
    assert.deepEqual(readRunMarker(dir, '1.3.0'), { found: true, status: 'complete', bom: true });
    assert.deepEqual(markerRows(dir, '1.3.0'), { check: ['marker closed as complete', true], note: [BOM_NOTE, false] });
    assert.deepEqual(readRunMarker(workspace(`﻿﻿${MARKER}`), '1.3.0'), { found: true, unreadable: 'a byte-order mark (U+FEFF) before the JSON' }, 'the hooks drop one mark only');
  });

  it("gives the evals the marker's fields as the hooks read them, and closes the implement eval's run on a marked marker from 1.3.0", () => {
    const marked = workspace(`﻿${MARKER}`);
    assert.deepEqual(markerFields(marked, '1.3.0'), { mode: 'goal', status: 'complete', session_id: 's' });
    assert.equal(markerComplete(marked, '1.3.0'), true);
    assert.equal(markerFields(marked, '1.2.0'), undefined, 'before 1.3.0 the hooks cannot read it');
    assert.equal(markerComplete(marked, '1.2.0'), false);
    assert.equal(markerFields(workspace(), '1.3.0'), undefined);
    assert.equal(markerFields(workspace('{"status": '), '1.3.0'), undefined);
    assert.equal(markerComplete(workspace(MARKER), '1.2.0'), true);
  });

  it('runs the end-to-end checks past an unreadable marker, and never counts the note', async () => {
    const before = await checkEndToEnd({ mode: 'auto', version: '1.2.0', idea: 'una idea', workspace: workspace(`﻿${MARKER}`), session, questionsAsked: 0 });
    assert.equal(before.checks[UNREADABLE], false);
    assert.ok('goal.md exists' in before.checks && 'no question after the up-front batch' in before.checks, 'the other rows still run');
    assert.equal(before.notes, undefined);

    const after = await checkEndToEnd({ mode: 'auto', version: '1.3.0', idea: 'una idea', workspace: workspace(`﻿${MARKER}`), session, questionsAsked: 0 });
    assert.equal(after.checks['marker closed as complete'], true);
    assert.deepEqual(after.notes, { [BOM_NOTE]: false });
    assert.ok(!(BOM_NOTE in after.checks), 'a note never decides pass or fail');
  });
});
