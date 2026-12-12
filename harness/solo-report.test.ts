import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ModeResult } from './results.ts';
import type { SoloEval, SoloRun } from './solo-eval.ts';
import { share, soloCell, soloSection } from './solo-report.ts';

const run = (costUsd: number, extra: Partial<SoloRun> = {}): SoloRun => ({
  costUsd,
  durationMs: costUsd * 300_000,
  tokens: { input: 1, output: 2000, cacheRead: 3, cacheCreation: 4 },
  questionsAsked: 0,
  turnReplies: 0,
  subagents: 0,
  gate: { test: true, typecheck: true, lint: true },
  hidden: { passed: 4, total: 4, groups: {} },
  changes: { files: 2, added: 30, removed: 1, processFiles: 0, elsewhere: [] },
  points: [],
  loaded: { plugins: ['cc-plugin-privacy'], processSkills: [] },
  ...extra,
});

const mode = (soloEval: SoloEval, checks: Record<string, boolean> = { 'every run measured': true }): ModeResult => ({
  mode: 'solo',
  startedAt: 'x',
  durationMs: 1_800_000,
  costUsd: 12.5,
  harnessCostUsd: 0.4,
  tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
  models: [],
  questionsAsked: 0,
  e2e: { pass: Object.values(checks).every(Boolean), checks },
  soloEval,
});

describe('a cell of the solo table', () => {
  it('shows the median, then every run; one run alone; nothing as a dash', () => {
    assert.equal(soloCell([run(3), run(1), run(2)], (r) => r.costUsd, (n) => n.toFixed(2)), '2.00 (3.00 · 1.00 · 2.00)');
    assert.equal(soloCell([run(3)], (r) => r.costUsd, (n) => n.toFixed(2)), '3.00');
    assert.equal(soloCell([], (r) => r.costUsd, String), '-');
    assert.equal(soloCell([run(1, { changes: undefined })], (r) => r.changes?.files, String), '-');
  });
});

describe("the solo side as a share of the loop's", () => {
  it('compares the medians', () => {
    assert.equal(share([run(4), run(2), run(3)], [run(1), run(0.9), run(5)], (r) => r.costUsd), '33%');
    assert.equal(share([run(2)], [run(3)], (r) => r.costUsd), '150%');
  });

  it('is a dash when a side has no run or the loop cost nothing', () => {
    assert.equal(share([], [run(1)], (r) => r.costUsd), '-');
    assert.equal(share([run(1)], [], (r) => r.costUsd), '-');
    assert.equal(share([run(0)], [run(1)], (r) => r.costUsd), '-');
  });
});

describe('the solo section of summary.md', () => {
  const flow = { size: 'medium' as const, dispatches: { implementer: 1, reviewer: 2, refuter: 1, verifier: 1 }, reviewPhases: ['goal', 'implement'], goalReviewedBeforeCode: true, planWritten: false, privateRecordInGit: true };
  const asked = { id: 'invalid-amount', verdict: 'asked' as const, evidence: '¿Qué hago con un\nmonto inválido?', tests: { passed: 2, total: 2 } };
  const silent = { id: 'invalid-amount', verdict: 'silent' as const, evidence: 'nothing mentions it', tests: { passed: 0, total: 2 } };
  const section = soloSection(
    mode({
      version: 1,
      ideas: [
        { idea: 'small', arms: [{ arm: 'loop', runs: [run(2, { flow: { ...flow, size: 'small' } })] }, { arm: 'solo', runs: [run(0.5)] }] },
        {
          idea: 'medium',
          arms: [
            { arm: 'loop', runs: [run(4, { flow, subagents: 5, questionsAsked: 3, points: [asked], changes: { files: 3, added: 60, removed: 2, processFiles: 2, elsewhere: [] } }), run(3, { flow, subagents: 5, points: [asked] })] },
            { arm: 'solo', runs: [run(1, { turnReplies: 1, points: [silent], hidden: { passed: 2, total: 4, groups: {} }, changes: { files: 3, added: 20, removed: 0, processFiles: 0, elsewhere: ['README.md'] } }), run(1.2, { points: [asked], error: 'gate: boom' })] },
          ],
        },
      ],
    }),
  ).join('\n');

  it('has one table per idea, a column per side, the median and every run in each cell', () => {
    assert.match(section, /#### small\n\n\| \| loop \(the plugin\) \| solo \(no plugin\) \|/);
    assert.match(section, /#### medium/);
    assert.match(section, /\| cost \(USD, estimate\) \| 3\.50 \(4\.00 · 3\.00\) \| 1\.10 \(1\.00 · 1\.20\) \|/);
    assert.match(section, /\| subagents dispatched \| 5 \(5 · 5\) \| 0 \(0 · 0\) \|/);
    assert.match(section, /\| turns that ended on a question, answered \| 0 \(0 · 0\) \| 0\.5 \(1 · 0\) \|/);
    assert.match(section, /\| hidden tests \| 4\/4 · 4\/4 \| 2\/4 · 4\/4 \|/);
    assert.match(section, /\| size the loop recorded \| medium · medium \| - · - \|/);
    assert.match(section, /\| process files under `\.uroboros\/` \| 2 · 0 \| 0 · 0 \|/);
  });

  it('shows what each run did with the open point, its hidden tests and the evidence', () => {
    assert.match(section, /\| open point `invalid-amount`: asked, told or silent \(its hidden tests\) \| asked \(2\/2\) · asked \(2\/2\) \| silent \(0\/2\) · asked \(2\/2\) \|/);
    assert.match(section, /- loop 1 · `invalid-amount` asked — ¿Qué hago con un monto inválido\?/);
    assert.match(section, /- solo 1 · `invalid-amount` silent — nothing mentions it/);
    assert.doesNotMatch(section.split('#### medium')[0]!, /open point/);
  });

  it('names what a solo run started with when it is a process of its own, and says nothing otherwise', () => {
    assert.doesNotMatch(section, /started with a process of its own/);
    const started = soloSection(
      mode({
        version: 1,
        ideas: [{ idea: 'small', arms: [{ arm: 'loop', runs: [run(2, { loaded: { plugins: ['uroboros'], processSkills: ['uroboros:run'] } })] }, { arm: 'solo', runs: [run(1), run(1, { loaded: { plugins: ['cc-plugin-privacy', 'another'], processSkills: ['speckit-plan'] } }), run(1, { loaded: undefined })] }] }],
      }),
    ).join('\n');
    assert.match(started, /A solo run started with a process of its own:\n\n- solo 2: plugin another, skill speckit-plan\n- solo 3: its start was not read/);
    assert.doesNotMatch(started, /- solo 1: plugin|- loop/);
  });

  it('gives the solo side as a share of the loop, names files changed elsewhere, and lists errors', () => {
    assert.match(section, /Solo as a share of the loop, by the medians: cost 25%, duration 25%\./);
    assert.match(section, /Solo as a share of the loop, by the medians: cost 31%, duration 31%\./);
    assert.match(section, /Changed outside `src\/` and `test\/`:\n\n- solo 1: `README\.md`/);
    assert.match(section, /Errors:\n\n- solo 2: `gate: boom`/);
    assert.match(section, /Sessions cost 12\.50 USD and took 30\.0 min in all; the oracle, the user at the turn ends and the judge cost 0\.40 USD more\./);
  });

  it('opens with the end-to-end verdict, naming what failed', () => {
    assert.match(section, /^End to end: pass\. Each cell: the median, then every run\./);
    const failing = soloSection(mode({ version: 1, ideas: [] }, { 'every run measured': false, 'no error in any run': true })).join('\n');
    assert.match(failing, /^End to end: FAIL \(every run measured\)\./);
  });
});

describe('a summary with the solo eval', () => {
  it('names its eval version, shows its section in place of the plain table, and says what it does not prove', async () => {
    const { renderSummary } = await import('./report.ts');
    const result = mode({ version: 1, ideas: [{ idea: 'small', arms: [{ arm: 'loop', runs: [run(2)] }, { arm: 'solo', runs: [run(1)] }] }] });
    const summary = renderSummary(
      { label: '1.7.0', scenarioVersion: 9, soloEvalVersion: 1, uroboros: { requested: 'v1.7.0', version: '1.7.0', commit: 'c8c1d7b', dirty: false, label: '1.7.0' }, profile: { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: '2' }, sdkVersion: '0', startedAt: '2026-12-11T00:00:00.000Z', modes: [result] },
      new Map(),
    );
    assert.match(summary, / · solo eval: v1 · started: /);
    assert.match(summary, /### solo\n\nEnd to end: pass\./);
    assert.match(summary, /#### small\n\n\| \| loop \(the plugin\) \| solo \(no plugin\) \|/);
    assert.doesNotMatch(summary, /\| ambiguities detected \|/);
    assert.match(summary, /- What the loop buys on other work: the solo eval compares/);
  });
});
