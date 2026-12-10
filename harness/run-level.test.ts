import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { recordedSize } from './flow.ts';
import { isGroupDispatch, readGroupDispatches } from './group-dispatches.ts';
import { HARD_DIR } from './hard-scenario.ts';
import { classificationOf, IMPLEMENT_DIR, implementChecks, planGroups, variantsFor, type ImplementRun } from './implement-eval.ts';
import { levelOf, parseLevelLine, recordedLevel } from './run-level.ts';
import { classifiedState } from './state-classification.ts';

describe('the level a run records (uroboros 1.5.0+)', () => {
  it('reads a LEVEL line as intake writes it, in the forms a run may use', () => {
    assert.deepEqual(parseLevelLine('SIZE: large\nLEVEL: 4 — large, hard work\n'), { level: 4, line: 'LEVEL: 4 — large, hard work' });
    assert.equal(parseLevelLine('- **LEVEL:** 2 — medium')?.level, 2);
    assert.equal(parseLevelLine('**LEVEL**: 3 — large')?.level, 3);
    assert.equal(parseLevelLine('LEVEL:'), undefined);
    assert.equal(parseLevelLine('LEVELS: 3'), undefined);
    assert.equal(recordedLevel('LEVEL: 2 — medium\n...\nLEVEL: 3 — large\n'), 3, 'a size changed mid-run records a new level: the last one holds');
  });

  it('counts the size 1 to 4 and adds 1 for hard work', () => {
    assert.deepEqual(levelOf('medium', 'feature'), { level: 2, line: 'LEVEL: 2 — medium' });
    assert.deepEqual(levelOf('large', 'feature'), { level: 3, line: 'LEVEL: 3 — large' });
    assert.deepEqual(levelOf('large', 'hard'), { level: 4, line: 'LEVEL: 4 — large, hard work' });
    assert.deepEqual(levelOf('very large', 'feature'), { level: 4, line: 'LEVEL: 4 — very large' });
    assert.throws(() => levelOf('huge', 'feature'));
  });

  it('reads a very large size, before large', () => {
    assert.equal(recordedSize('SIZE: very large — Reach: a whole area (set by the user)'), 'very large');
    assert.equal(recordedSize('SIZE: large — Reach: several flows (set by the run)'), 'large');
  });
});

const IMPLEMENT_STATE = readFileSync(join(IMPLEMENT_DIR, 'feature-goal', 'loop-state.md'), 'utf8');
const HARD_STATE = readFileSync(join(HARD_DIR, 'feature-goal', 'state', 'implement.md'), 'utf8');
const ORDERS_WORK = 'WORK: feature — no signal of the list (set by the run; confirmed at the shared-understanding check)';
const MIGRATION_WORK = 'WORK: hard — Migration of stored data: the listings stored in data/listings.csv move to JSON Lines (set by the run; confirmed at the shared-understanding check)';
const linesFrom = (state: string) => state.split('\n').filter((l) => /^(SIZE|WORK|LEVEL):/.test(l));

describe('the state files of the resumed runs', () => {
  it('stay as they are before 1.5.0', () => {
    assert.equal(classifiedState(IMPLEMENT_STATE, '1.4.1', classificationOf(ORDERS_WORK)), IMPLEMENT_STATE);
    assert.throws(() => classifiedState(IMPLEMENT_STATE, '1.4.1', classificationOf(ORDERS_WORK, { name: 'very-large', flags: [], userSize: 'very large' })), /no very large size/);
  });

  it('record the type of work and the level the maintainer fixed from 1.5.0: the orders feature at 3, the migration at 4', () => {
    assert.deepEqual(linesFrom(classifiedState(IMPLEMENT_STATE, '1.5.0', classificationOf(ORDERS_WORK))), [
      'SIZE: large — Reach: three actions that share the route table and one rule for which orders change (set by the run; confirmed at the shared-understanding check)',
      ORDERS_WORK,
      'LEVEL: 3 — large',
    ]);
    assert.deepEqual(linesFrom(classifiedState(HARD_STATE, '1.5.0', classificationOf(MIGRATION_WORK))).slice(1), [MIGRATION_WORK, 'LEVEL: 4 — large, hard work']);
  });

  it('record the size the user gave as very large on the very-large variant, at level 4', () => {
    const [veryLarge] = variantsFor('1.5.0').filter((v) => v.userSize);
    assert.deepEqual(linesFrom(classifiedState(IMPLEMENT_STATE, '1.5.0', classificationOf(ORDERS_WORK, veryLarge))), [
      'SIZE: very large — Reach: three actions that share the route table and one rule for which orders change (set by the user)',
      ORDERS_WORK,
      'LEVEL: 4 — very large',
    ]);
  });

  it('refuse a state file with no SIZE line or one that already records the level', () => {
    assert.throws(() => classifiedState('FEATURE: x\n', '1.5.0', classificationOf(ORDERS_WORK)), /no SIZE line/);
    assert.throws(() => classifiedState('SIZE: large — x (set by the run)\nLEVEL: 3 — large\n', '1.5.0', classificationOf(ORDERS_WORK)), /already records/);
  });
});

describe('the very large route of the implement eval', () => {
  it('is a variant from 1.5.0 only', () => {
    assert.deepEqual(variantsFor('1.4.1').map((v) => v.name), ['default', 'parallel=3']);
    assert.deepEqual(variantsFor('1.5.0').map((v) => v.name), ['default', 'parallel=3', 'very-large']);
  });

  it("counts the plan's groups", () => {
    assert.equal(planGroups(readFileSync(join(IMPLEMENT_DIR, 'feature-goal', 'plan.md'), 'utf8')), 4);
  });

  it('counts the implementer dispatches whose prompt carries a GROUP line', () => {
    const call = (subagent: string, prompt: string) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'x', name: 'Agent', input: { subagent_type: subagent, prompt } }] } });
    const path = join(mkdtempSync(join(tmpdir(), 'uro-testbed-groups-')), 'transcript.jsonl');
    writeFileSync(path, [
      call('uroboros:uroboros-implementer', 'INSTRUCTIONS: /p/references/implementer-instructions.md\nGOAL_FILE: /w/goal.md\nGROUP: G1 — AC-14'),
      call('uroboros:uroboros-implementer', 'INSTRUCTIONS: x\n**GROUP:** G2 — AC-1 … AC-5'),
      call('uroboros:uroboros-implementer', 'INSTRUCTIONS: x\nWAVE: G3, G4'),
      call('uroboros:uroboros-reviewer', 'INSTRUCTIONS: x\nGROUP: G1'),
    ].join('\n') + '\n');
    assert.equal(readGroupDispatches(path), 2);
    assert.equal(isGroupDispatch({ input: { subagent_type: 'uroboros:uroboros-implementer', prompt: 'the GROUP: line is not at a line start' } }), false);
  });

  it('checks a group dispatch per plan group in each very large run', () => {
    const run = (groupDispatches?: number) => ({ dispatches: 4, gateGreen: true, everyTaskChecked: true, ...(groupDispatches !== undefined ? { groupDispatches } : {}) }) as ImplementRun;
    const key = 'a very large run dispatches an implementer per group (4, `GROUP:`)';
    assert.equal(implementChecks([run(), run(4)], 2, '1.5.0', 4)[key], true);
    assert.equal(implementChecks([run(), run(1)], 2, '1.5.0', 4)[key], false);
    assert.equal(key in implementChecks([run(), run()], 2, '1.4.1', 4), false, 'no very large run, no check');
  });
});
