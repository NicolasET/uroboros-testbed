import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { MIGRATION_WORK, ORDERS_WORK, PAUSE_WORK, versionedState } from './fixed-state.ts';
import { recordedSize } from './flow.ts';
import { HARD_DIR } from './hard-scenario.ts';
import { IMPLEMENT_DIR } from './implement-eval.ts';
import { REVIEW_DIR } from './review-eval.ts';
import { levelLine, recordedLevel } from './run-level.ts';
import { VERIFY_DIR } from './verify-eval.ts';

const NOW = '1.20.0';
const states = {
  review: { text: readFileSync(join(REVIEW_DIR, 'feature-goal', 'loop-state.md'), 'utf8'), work: PAUSE_WORK, stage: 'building', level: 2 },
  verify: { text: readFileSync(join(VERIFY_DIR, 'feature-goal', 'loop-state.md'), 'utf8'), work: PAUSE_WORK, stage: 'building', level: 2 },
  'review-hard': { text: readFileSync(join(HARD_DIR, 'feature-goal', 'state', 'review.md'), 'utf8'), work: MIGRATION_WORK, stage: 'building', level: 4 },
  'verify-hard': { text: readFileSync(join(HARD_DIR, 'feature-goal', 'state', 'verify.md'), 'utf8'), work: MIGRATION_WORK, stage: 'building', level: 4 },
  implement: { text: readFileSync(join(IMPLEMENT_DIR, 'feature-goal', 'loop-state.md'), 'utf8'), work: ORDERS_WORK, stage: 'planned', level: 3 },
  'implement-hard': { text: readFileSync(join(HARD_DIR, 'feature-goal', 'state', 'implement.md'), 'utf8'), work: MIGRATION_WORK, stage: 'planned', level: 4 },
} as const;

describe('the fixed state files as the measured version leaves them', () => {
  for (const [mode, { text, work, stage, level }] of Object.entries(states)) {
    it(`${mode}: unchanged before 1.5.0, whole at ${NOW}`, () => {
      assert.equal(versionedState(text, '1.4.1', work, stage), text);
      const state = versionedState(text, NOW, work, stage);
      assert.equal(recordedLevel(state), level);
      for (const line of ['WORK', 'LEVEL', 'GUARANTEES', 'BREAKERS']) assert.equal(state.match(new RegExp(`^${line}: `, 'gm'))?.length, 1, line);
      // A build already reported is a run resumed on the measured version; a plan alone is a run started on it.
      assert.equal(/; resumed on 1\.20\.0 at round 1$/m.test(state), stage === 'building');
      assert.equal(/^ACCEPTANCE TESTS: none — the build had started$/m.test(state), stage === 'building');
    });
  }

  it('adds each record only from the version that writes it', () => {
    const at = (version: string) => versionedState(states.review.text, version, PAUSE_WORK, 'building');
    assert.doesNotMatch(at('1.10.0'), /GUARANTEES/);
    assert.match(at('1.11.0'), /GUARANTEES: none — started before 1\.11\.0\nBREAKERS: none/);
    assert.doesNotMatch(at('1.17.1'), /ACCEPTANCE TESTS/);
  });

  it('refuses a state with no SIZE line, or completed twice', () => {
    assert.throws(() => versionedState('FEATURE: x\n', NOW, PAUSE_WORK, 'building'), /no SIZE line/);
    assert.throws(() => versionedState(versionedState(states.review.text, NOW, PAUSE_WORK, 'building'), NOW, PAUSE_WORK, 'building'), /already records/);
  });
});

describe('the level a run records', () => {
  it('counts the size 1 to 4, plus 1 for hard work, and the last line holds', () => {
    assert.equal(levelLine('medium', 'feature'), 'LEVEL: 2 — medium');
    assert.equal(levelLine('very large', 'hard'), 'LEVEL: 5 — very large, hard work');
    assert.throws(() => levelLine('huge', 'feature'));
    assert.equal(recordedLevel('LEVEL: 2 — medium\n- **LEVEL:** 3 — large\nLEVEL:\n'), 3);
    assert.equal(recordedLevel('LEVELS: 3'), undefined);
  });

  it('reads very large before large', () => {
    assert.equal(recordedSize('SIZE: very large — Reach: a whole area (set by the user)'), 'very large');
  });
});
