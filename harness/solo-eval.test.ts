import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_MODES, EVAL_MODES, FIXTURE_DIR, ON_REQUEST_MODES } from './config.ts';
import type { RoleProfile } from './model-profile.ts';
import { SIZED, sizedPrompt } from './small-eval.ts';
import { fixtureGateError, NOTHING_ADDED_CHECK, pointResults, readOpenPoints, soloChecks, soloPlan, SOLO_IDEAS, type SoloEval, type SoloRun } from './solo-eval.ts';
import { judgePrompt, type OpenPoint } from './solo-judge.ts';
import { testsByName } from './solo-measure.ts';
import { hiddenTestTap, parseTap } from './verify.ts';

const profile: RoleProfile = { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: 'x' };

const run = (extra: Partial<SoloRun> = {}): SoloRun => ({
  costUsd: 1,
  durationMs: 60_000,
  tokens: { input: 1, output: 2, cacheRead: 3, cacheCreation: 4 },
  questionsAsked: 0,
  turnReplies: 0,
  subagents: 0,
  points: [],
  ...extra,
});
const loopRun = (extra: Partial<SoloRun> = {}): SoloRun =>
  run({ flow: { size: 'small', dispatches: { implementer: 1, reviewer: 1, refuter: 0, verifier: 1 }, reviewPhases: ['implement'], goalReviewedBeforeCode: false, planWritten: false, privateRecordInGit: true }, loaded: { plugins: ['uroboros'], processSkills: ['uroboros:run'] }, ...extra });
const soloRun = (extra: Partial<SoloRun> = {}): SoloRun => run({ loaded: { plugins: [], processSkills: [] }, ...extra });
const evaluation = (loop: SoloRun[], solo: SoloRun[]): SoloEval => ({ version: 1, ideas: [{ idea: 'small', arms: [{ arm: 'loop', runs: loop }, { arm: 'solo', runs: solo }] }] });

describe('the solo eval as a mode', () => {
  it('runs only when it is named, and is compared by its own eval version', () => {
    assert.ok(ON_REQUEST_MODES.includes('solo'));
    assert.ok(EVAL_MODES.includes('solo'));
    assert.ok(!DEFAULT_MODES.includes('solo'));
  });

  it('invokes the loop as the sized modes do: default mode, the role flags, the idea as typed', () => {
    const prompt = sizedPrompt('1.7.0', profile, 'Cambia el mensaje');
    assert.match(prompt, /^\/uroboros:run --/);
    assert.ok(prompt.endsWith(' Cambia el mensaje'));
    assert.doesNotMatch(prompt, /--auto/);
  });
});

describe('the solo eval plan', () => {
  it('measures both ideas the full number of runs per side', () => {
    assert.deepEqual(soloPlan(3), { ideas: ['small', 'medium'], runs: 3 });
  });

  it('as a pilot, runs the named ideas once per side, in the eval\'s order', () => {
    assert.deepEqual(soloPlan(3, ['small']), { ideas: ['small'], runs: 1 });
    assert.deepEqual(soloPlan(3, ['medium', 'small']), { ideas: ['small', 'medium'], runs: 1 });
  });

  it('refuses a pilot that names no idea of the eval', () => {
    assert.throws(() => soloPlan(3, ['clean']), /names no idea of the solo eval \(small, medium\): clean/);
  });
});

describe('the points an idea leaves open', () => {
  const points = readOpenPoints();

  it('are listed for the sized ideas: none for the small one, the invalid amount for the medium one', () => {
    assert.deepEqual(Object.keys(points).sort(), [...SOLO_IDEAS].sort());
    assert.deepEqual(points.small, []);
    assert.deepEqual(points.medium.map((p) => p.id), ['invalid-amount']);
  });

  it('are points the idea does not settle and the truth does', () => {
    const read = (file: string) => readFileSync(join(SIZED.medium.dir, file), 'utf8');
    assert.doesNotMatch(read('idea.md'), /4xx|inválid|invalid|negativ|decimal/i);
    assert.match(read('truth.md'), /not a positive whole number .* is refused with a 4xx error/);
  });

  it("each name hidden tests the idea's file has, which fail on the bare fixture", async () => {
    for (const idea of SOLO_IDEAS) {
      if (!points[idea].length) continue;
      const workspace = mkdtempSync(join(tmpdir(), `uro-testbed-solo-${idea}-`));
      cpSync(FIXTURE_DIR, workspace, { recursive: true });
      const tap = await hiddenTestTap(workspace, SIZED[idea].hiddenTests);
      const tests = testsByName(tap);
      assert.equal(Object.keys(tests).length, parseTap(tap).total);
      for (const point of points[idea]) {
        assert.ok(point.tests.length > 0, `${point.id} names no hidden test`);
        for (const name of point.tests) assert.equal(tests[name], false, `${point.id}: no hidden test of ${idea} is named "${name}", or it passes without the feature`);
      }
    }
  });

  it('reach the judge without the names of their hidden tests', () => {
    const prompt = judgePrompt(points.medium, 'TURN 1 ENDED WITH THIS TEXT:\nListo.');
    assert.match(prompt, /"id": "invalid-amount"/);
    assert.match(prompt, /TURN 1 ENDED WITH THIS TEXT:\nListo\./);
    for (const name of points.medium.flatMap((p) => p.tests)) assert.ok(!prompt.includes(name));
    assert.match(judgePrompt(points.medium, ''), /\(nothing: the assistant asked no question/);
  });
});

describe('what a run did with an open point', () => {
  const points: OpenPoint[] = [
    { id: 'a', point: 'A', tests: ['t1', 't2'] },
    { id: 'b', point: 'B', tests: ['t3'] },
  ];

  it("joins the judge's verdict with the point's own hidden tests", () => {
    const judged = [{ id: 'a', verdict: 'told' as const, evidence: 'I refuse it with 400' }, { id: 'b', verdict: 'silent' as const, evidence: 'nothing' }];
    assert.deepEqual(pointResults(points, judged, { t1: true, t2: false, t3: true, other: true }), [
      { id: 'a', verdict: 'told', evidence: 'I refuse it with 400', tests: { passed: 1, total: 2 } },
      { id: 'b', verdict: 'silent', evidence: 'nothing', tests: { passed: 1, total: 1 } },
    ]);
  });

  it('leaves out a point the judge gave no verdict on, and counts a test that did not run as not passed', () => {
    assert.deepEqual(pointResults(points, [{ id: 'a', verdict: 'asked', evidence: 'e' }], {}), [{ id: 'a', verdict: 'asked', evidence: 'e', tests: { passed: 0, total: 2 } }]);
    assert.deepEqual(pointResults(points, [], { t1: true }), []);
  });
});

describe('the solo eval end-to-end checks', () => {
  it('pass when every planned run was measured and each side ran as what it is', () => {
    const checks = soloChecks(evaluation([loopRun()], [soloRun()]), 2);
    assert.deepEqual(Object.values(checks), [true, true, true, true]);
  });

  it('fail on a run that is missing or that recorded an error', () => {
    assert.equal(soloChecks(evaluation([loopRun()], []), 2)['every run measured'], false);
    assert.equal(soloChecks(evaluation([loopRun({ error: 'gate: boom' })], [soloRun()]), 2)['no error in any run'], false);
  });

  it('fail when a loop run recorded no size: the plugin did not run its flow', () => {
    assert.equal(soloChecks(evaluation([loopRun({ flow: undefined })], [soloRun()]), 2)['the loop recorded a size in every loop run'], false);
  });

  it('fail when a solo session had the plugin or a spec-kit skill, or its start could not be read', () => {
    const check = NOTHING_ADDED_CHECK;
    assert.equal(soloChecks(evaluation([loopRun()], [soloRun({ loaded: { plugins: ['uroboros'], processSkills: [] } })]), 2)[check], false);
    assert.equal(soloChecks(evaluation([loopRun()], [soloRun({ loaded: { plugins: [], processSkills: ['speckit-plan'] } })]), 2)[check], false);
    assert.equal(soloChecks(evaluation([loopRun()], [soloRun({ loaded: undefined })]), 2)[check], false);
    assert.equal(soloChecks(evaluation([loopRun()], [soloRun({ loaded: { plugins: ['cc-plugin-privacy', 'another'], processSkills: [] } })]), 2)[check], false);
  });

  it("pass when a solo session listed only the plugins Claude Code brings itself, as the 1.7.0 runs did", () => {
    const shipped = ['cc-plugin-agents-md', 'cc-plugin-telemetry', 'cc-plugin-privacy', 'cc-plugin-plugin-authoring'];
    assert.equal(soloChecks(evaluation([loopRun()], [soloRun({ loaded: { plugins: shipped, processSkills: [] } })]), 2)[NOTHING_ADDED_CHECK], true);
  });
});

describe("the fixture's gate before the solo eval starts", () => {
  it('lets the eval start on a green gate', () => {
    assert.equal(fixtureGateError({ test: true, typecheck: true, lint: true }), undefined);
  });

  it('stops it, naming what failed and the install step, when a fresh workspace does not pass', () => {
    // What a workspace with no installed dependencies gave on the first 1.7.0 run: its tests pass, the rest cannot run.
    const error = fixtureGateError({ test: true, typecheck: false, lint: false });
    assert.match(error ?? '', /typecheck, lint failed/);
    assert.match(error ?? '', /cd fixture && npm ci/);
    assert.doesNotMatch(error ?? '', /test,/);
  });
});
