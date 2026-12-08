import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { storedCell, type MarkedCell } from './model-protocol.ts';
import type { RoleQuestionScore } from './model-questions.ts';
import { modelsSection } from './models-report.ts';
import type { ModeResult } from './results.ts';

const cell = (family: string, effort: string): MarkedCell => ({ family, effort });
const ROLES = ['refuter', 'reviewer', 'implementer', 'verifier'] as const;

/** A stored models result with the protocol as the eval version wrote it, and one interactive run. */
function stored(recommended: unknown, run: Record<string, unknown> = {}): ModeResult {
  const role = (r: string): RoleQuestionScore => ({ role: r as RoleQuestionScore['role'], asked: 1, expected: 1, twoQuestions: true, labels: true, markOnRow: true, markDescribed: true, noOtherMark: true, dispatches: 0, ranOnAnswer: 0 });
  return {
    mode: 'models',
    e2e: { pass: true, checks: {} },
    modelsEval: {
      version: 1,
      choices: {},
      protocol: { recommended, measuredReleases: { sonnet: '5.5' } },
      frontmatter: Object.fromEntries(ROLES.map((r) => [r, cell('opus', 'medium')])),
      currentModels: { opus: 'claude-opus-5-5' },
      marksExpected: true,
      runs: [{ name: 'medium', auto: false, workspace: 'w', durationMs: 60000, costUsd: 1, questionsAsked: 0, checks: {}, score: { marksExpected: true, roles: ROLES.map(role), marksOutside: 0, refused: 0, ...run } }],
    },
  } as unknown as ModeResult;
}

const markLine = (lines: string[]) => lines.find((l) => l.includes('(the mark)'))!;

describe('the models eval section of a stored result', () => {
  it('reads a role\'s marked cell from both stored shapes', () => {
    assert.deepEqual(storedCell(cell('sonnet', 'high'), 'hard'), cell('sonnet', 'high'), 'v1: one row for both types');
    assert.deepEqual(storedCell({ feature: cell('sonnet', 'low'), hard: cell('opus', 'medium') }, 'hard'), cell('opus', 'medium'));
    assert.equal(storedCell(undefined, 'feature'), undefined);
    assert.equal(storedCell({ feature: 'x' }, 'feature'), undefined);
  });

  it('prints the marks of a models eval v1 result (uroboros 1.2.0, 1.3.0) as its row', () => {
    const v1 = { refuter: cell('sonnet', 'medium'), reviewer: cell('opus', 'medium'), implementer: cell('sonnet', 'high'), verifier: cell('sonnet', 'high') };
    assert.equal(markLine(modelsSection(stored(v1))), '| its row (the mark) | sonnet · medium | opus · medium | sonnet · high | sonnet · high |');
  });

  it('prints the cell of the type of work the run recorded for a v2 result', () => {
    const v2 = Object.fromEntries(ROLES.map((r) => [r, { feature: cell('sonnet', 'low'), hard: r === 'implementer' || r === 'verifier' ? cell('opus', 'medium') : cell('sonnet', 'low') }]));
    const result = stored(v2, { marksByWork: true, work: 'hard', workRecorded: true, workBeforeQuestions: true });
    (result.modelsEval!.runs[0] as { work?: unknown }).work = { type: 'hard', line: 'WORK: hard — x' };
    assert.equal(markLine(modelsSection(result)), '| its cell for hard (the mark) | sonnet · low | sonnet · low | opus · medium | opus · medium |');
  });
});
