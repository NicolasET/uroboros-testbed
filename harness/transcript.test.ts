import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { reportIn, subagentReports } from './transcript.ts';

// Every header that passes through subagentReports: review-eval.ts reads the first two, verifier.ts the third.
const HEADERS = ['LOOP-REVIEW-FINDINGS', 'LOOP-REFUTER-RESULTS', 'VERIFIER-REPORT'];
const block = (header: string) => `${header}\nphase: implement\nmodel: claude-opus-5-5`;

describe('reading a subagent report as the plugin reads it', () => {
  for (const header of HEADERS) {
    it(`${header}: reads it bare, in a fence, or after a sentence of prose`, () => {
      assert.equal(reportIn(block(header), header), block(header));
      assert.equal(reportIn('```\n' + block(header) + '\n```', header), '```\n' + block(header) + '\n```');
      assert.equal(reportIn('````text ' + block(header), header), '````text ' + block(header));
      assert.equal(reportIn(`The code confirms the defect.\n\n${block(header)}`, header), block(header));
      assert.equal(reportIn(`The code confirms the defect.\n\n\`\`\`\n${block(header)}\n\`\`\``, header), `\`\`\`\n${block(header)}\n\`\`\``);
    });
    it(`${header}: finds no report when the header only appears inside a sentence`, () => {
      assert.equal(reportIn(`The subagent returns a ${header} report.`, header), undefined);
      assert.equal(reportIn('No block here.', header), undefined);
    });
  }

  it('takes reports only from task notifications, in order, the 1.3.0 runs the harness missed included', () => {
    const dir = mkdtempSync(join(tmpdir(), 'transcript-'));
    try {
      const path = join(dir, 'transcript.jsonl');
      const header = 'LOOP-REFUTER-RESULTS';
      const lines = [
        { type: 'system', subtype: 'task_notification', summary: block(header) },
        { type: 'user', message: { content: block(header) } },
        { type: 'system', subtype: 'task_notification', summary: `Toggle is new in the diff and no recorded item asks for it.\n\n${block(header)}` },
        { type: 'system', subtype: 'task_notification', summary: `It returns a ${header} block.` },
      ];
      writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n'));
      assert.deepEqual(subagentReports(path, header), [block(header), block(header)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
