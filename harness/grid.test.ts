import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cellArgv, cellName, parseCell, parseCells, type GridCell } from './grid-cell.ts';
import { MAX_ABORTS_IN_A_ROW, runGrid, type CellRun } from './grid-loop.ts';
import { cellOutcome, resultDirOf } from './grid-outcome.ts';
import { formatEvent, nextCell, parseEvents, type CellOutcome, type StatusEvent } from './grid-queue.ts';
import { cellRows } from './grid-rows.ts';
import { verdictFor } from './grid-verdict.ts';
import { pluginGuard, type Run } from './plugin-guard.ts';
import type { ModeResult, RunResult } from './results.ts';

describe('a grid cell', () => {
  it('reads the testbed arguments it stands for, and names its log', () => {
    const cell = parseCell('  --verifier=haiku:medium   --modes verify-hard --cases ids-restart,clean ');
    assert.equal(cell.line, '--verifier=haiku:medium --modes verify-hard --cases ids-restart,clean');
    assert.deepEqual(cell.args.variant, { role: 'verifier', alias: 'haiku', effort: 'medium' });
    assert.deepEqual(cell.args.cases, ['ids-restart', 'clean']);
    assert.equal(cellName(cell), 'verifier-haiku-medium.verify-hard.ids-restart+clean');
    assert.deepEqual(cellArgv(cell, '../uroboros'), ['--uroboros', '../uroboros', '--verifier=haiku:medium', '--modes', 'verify-hard', '--cases', 'ids-restart,clean']);
  });

  it('names a baseline cell base', () => {
    assert.equal(cellName(parseCell('--modes implement')), 'base.implement');
  });

  it('refuses what the testbed refuses, a --uroboros of its own, and a cell without modes', () => {
    assert.throws(() => parseCell('--verifier=haiku:medium --modes review'), /measures only/);
    assert.throws(() => parseCell('--uroboros v1.0.0 --modes review'), /never names --uroboros/);
    assert.throws(() => parseCell('--reviewer=sonnet:low'), /names its modes/);
  });

  it('skips blank lines and comments in a cells file', () => {
    const cells = parseCells('# stage 0\n--modes implement\n\n--reviewer=sonnet:low --modes review # a pilot\r\n');
    assert.deepEqual(cells.map((c) => c.line), ['--modes implement', '--reviewer=sonnet:low --modes review']);
  });
});

describe('the grid queue', () => {
  const cells = parseCells('--modes implement\n--modes review\n--modes verify');
  const event = (e: StatusEvent['event'], line: string): StatusEvent => ({ at: 't', event: e, line });

  it('runs the first cell in file order that has not finished, a cut or failed one included', () => {
    assert.equal(nextCell(cells, [])?.line, '--modes implement');
    assert.equal(nextCell(cells, [event('DONE', '--modes implement'), event('ABORTED', '--modes review')])?.line, '--modes review');
    assert.equal(nextCell(cells, [event('DONE', '--modes implement'), event('ERROR', '--modes review')])?.line, '--modes review');
    assert.equal(nextCell(cells, cells.map((c) => event('DONE', c.line))), undefined);
  });

  it('writes and reads back status lines', () => {
    const e: StatusEvent = { at: '2026-12-03T00:00:00Z', event: 'DONE', line: '--modes review', note: 'runs/grid-x.log' };
    assert.deepEqual(parseEvents(`${formatEvent(e)}\n${formatEvent(event('START', '--modes verify'))}\n`), [e, event('START', '--modes verify')]);
  });
});

describe('how a cell run ended', () => {
  it('reads done, cut by the account limit, or failed', () => {
    assert.equal(cellOutcome(0, 'x\nresults: C:/r/1.3.0\ntranscripts: y'), 'done');
    assert.equal(cellOutcome(0, '[review] aborted by the account limit; later modes not started.\nresults: r'), 'aborted');
    assert.equal(cellOutcome(1, 'Error: effort probe answered "You\'ve hit your weekly limit"'), 'aborted');
    assert.equal(cellOutcome(1, 'Error: ENOENT'), 'error');
    assert.equal(cellOutcome(0, 'no results line'), 'error');
  });

  it('does not take a summary that quotes a limit for a cut run', () => {
    assert.equal(cellOutcome(0, `the run's idea mentions a rate limit\n${'.'.repeat(3000)}\nresults: r`), 'done');
  });

  it('finds where the result went', () => {
    assert.equal(resultDirOf('a\nresults: C:/x/pilot-result\ntranscripts: t'), 'C:/x/pilot-result');
    assert.equal(resultDirOf('nothing'), undefined);
  });
});

describe('the plugin guard', () => {
  const fake = (status: string, tag: string, tagCode = 0): Run => async (_c, args) => (args[0] === 'status' ? { code: 0, output: status } : { code: tagCode, output: tag });

  it('passes a clean checkout at the tag', async () => {
    assert.equal(await pluginGuard('../uroboros', 'v1.3.0', fake('', 'v1.3.0\n')), undefined);
  });

  it('stops on uncommitted changes, another tag, or no tag', async () => {
    assert.match((await pluginGuard('../uroboros', 'v1.3.0', fake(' M skills/run/SKILL.md\n', 'v1.3.0'))) ?? '', /uncommitted/);
    assert.match((await pluginGuard('../uroboros', 'v1.3.0', fake('', 'v1.2.0'))) ?? '', /not at v1\.3\.0/);
    assert.match((await pluginGuard('../uroboros', 'v1.3.0', fake('', 'fatal: no tag exactly matches', 128))) ?? '', /not at v1\.3\.0/);
  });
});

describe('the grid loop', () => {
  function harness(lines: string, outcomes: CellOutcome[], guard: (string | undefined)[] = []) {
    const events: StatusEvent[] = [];
    const ran: string[] = [];
    let i = 0;
    const deps = {
      cells: () => parseCells(lines),
      events: () => events,
      record: (e: StatusEvent) => void events.push(e),
      guard: async () => guard.shift(),
      runCell: async (cell: GridCell): Promise<CellRun> => {
        ran.push(cell.line);
        return { outcome: outcomes[i++] ?? 'done', log: `log-${i}` };
      },
      now: () => 't',
    };
    return { deps, events, ran };
  }

  it('runs every cell once, in order, and records each log', async () => {
    const { deps, events, ran } = harness('--modes implement\n--modes review', ['done', 'done']);
    assert.equal(await runGrid(deps), 'no pending cell');
    assert.deepEqual(ran, ['--modes implement', '--modes review']);
    assert.deepEqual(events.filter((e) => e.event === 'DONE').map((e) => e.note), ['log-1', 'log-2']);
  });

  it('runs a cut cell again, and stops after two cuts in a row', async () => {
    const once = harness('--modes implement\n--modes review', ['aborted', 'done', 'done']);
    assert.equal(await runGrid(once.deps), 'no pending cell');
    assert.deepEqual(once.ran, ['--modes implement', '--modes implement', '--modes review']);
    const twice = harness('--modes implement\n--modes review', ['aborted', 'aborted']);
    assert.match(await runGrid(twice.deps), new RegExp(`cut ${MAX_ABORTS_IN_A_ROW} runs in a row`));
    assert.deepEqual(twice.ran, ['--modes implement', '--modes implement']);
    assert.equal(twice.events.at(-1)?.event, 'STOP');
  });

  it('stops on a failed run without running the next cell', async () => {
    const { deps, ran } = harness('--modes implement\n--modes review', ['error']);
    assert.match(await runGrid(deps), /a run failed/);
    assert.deepEqual(ran, ['--modes implement']);
  });

  it('stops before a cell when the plugin changed, running nothing', async () => {
    const { deps, ran, events } = harness('--modes implement', [], ['has uncommitted changes']);
    assert.match(await runGrid(deps), /plugin changed/);
    assert.deepEqual(ran, []);
    assert.equal(events.some((e) => e.event === 'START'), false);
  });
});

const base: Omit<ModeResult, 'mode'> = { startedAt: 't', durationMs: 60000, costUsd: 1, harnessCostUsd: 0.5, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, models: [], questionsAsked: 0, e2e: { pass: true, checks: {} } };
const reviewRun = (r: Partial<{ caught: boolean; caughtAfterRefuter: boolean; status: string; surviving: number }>) => ({ reported: true, findings: 0, risks: 0, gateGreen: true, touched: false, costUsd: 0, durationMs: 0, ...r });

describe('a cell verdict', () => {
  const review: ModeResult = {
    ...base,
    mode: 'review',
    reviewerEval: {
      version: 1,
      cases: [
        { name: 'ids-restart', planted: true, runs: [reviewRun({ caught: true, caughtAfterRefuter: true }), reviewRun({ caught: true, caughtAfterRefuter: false }), reviewRun({ caught: true, caughtAfterRefuter: true })] },
        { name: 'clean', planted: false, runs: [reviewRun({ status: 'CLEAN', surviving: 0 }), reviewRun({ status: 'FINDINGS', surviving: 1 }), reviewRun({ status: 'CLEAN', surviving: 0 })] },
      ],
    },
  };

  it('reads the reviewer before the refuter and the clean copies as reported CLEAN', () => {
    assert.deepEqual(verdictFor('reviewer', review), { lost: ['clean CLEAN 2/3'], detail: 'ids-restart 3/3 · clean CLEAN 2/3' });
  });

  it('reads the refuter after it, and what survives on the clean copies', () => {
    assert.deepEqual(verdictFor('refuter', review).lost, ['ids-restart 2/3 after the refuter', 'clean: 1 item(s) survive']);
  });

  it('keeps the clean copy of review-hard as data that decides nothing, its scenario leaving two points undecided', () => {
    const hard: ModeResult = { ...review, mode: 'review-hard' };
    assert.deepEqual(verdictFor('reviewer', hard), { lost: [], detail: 'ids-restart 3/3 · clean CLEAN 2/3 (data only: the scenario leaves two points undecided)' });
    assert.deepEqual(verdictFor('refuter', hard).lost, ['ids-restart 2/3 after the refuter']);
  });

  it('reads the verifier on its defects and its clean copy, not-run aside', () => {
    const run = (caught: boolean | undefined, strayFails: number, notRun = 0) => ({ reported: true, caught, strayFails, notRun, touched: false, costUsd: 0, durationMs: 0 });
    const verify: ModeResult = { ...base, mode: 'verify', verifierEval: { version: 4, cases: [{ name: 'rank', expectFail: true, runs: [run(true, 2), run(false, 0)] }, { name: 'clean', expectFail: false, runs: [run(undefined, 0, 3)] }] } };
    assert.deepEqual(verdictFor('verifier', verify), { lost: ['rank 1/2'], detail: 'rank 1/2 · clean false failures 0 (not-run 3)' });
  });

  it('reads the implementer run by run: hidden tests, gate, marker', () => {
    const run = (passed: number, gateGreen: boolean, complete: boolean) => ({ hidden: { passed, total: 13, groups: {} }, gateGreen, everyTaskChecked: complete }) as never;
    const implement: ModeResult = { ...base, mode: 'implement-hard', implementEval: { version: 1, variants: [{ name: 'default', flags: [], runs: [run(13, true, true), run(13, true, false)] }] } };
    assert.deepEqual(verdictFor('implementer', implement).lost, ['default run 2: not complete']);
  });

  it('reads the orchestrator on its pipeline measures', () => {
    const run: ModeResult = { ...base, mode: 'default', ambiguity: { detected: 4, total: 5, verdicts: [], judgeCostUsd: 0 }, hidden: { passed: 11, total: 11, groups: {} }, earlier: { changed: { surfaced: 2, total: 2, verdicts: [] }, kept: { reasked: false, evidence: '' } } };
    assert.deepEqual(verdictFor('orchestrator', run).lost, ['ambiguities 4/5']);
  });

  it('never scores a mode the account limit cut', () => {
    assert.deepEqual(verdictFor('reviewer', { ...review, aborted: 'limit' }).lost, ['aborted by the account limit: measures nothing']);
  });
});

describe('the grid table', () => {
  const run = (variant?: RunResult['variant']): RunResult =>
    ({ label: '1.3.0', scenarioVersion: 9, uroboros: {} as never, profile: { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: 'x' }, sdkVersion: 'x', startedAt: 't', modes: [{ ...base, mode: 'review', reviewerEval: { version: 4, cases: [] } }], ...(variant ? { variant } : {}) }) as RunResult;

  it('reads a baseline for every role its modes measure', () => {
    assert.deepEqual(cellRows(run(), false).map((r) => `${r.role} ${r.model} ${r.effort} ${r.mode}`), ['reviewer claude-opus-5-5 medium review', 'refuter claude-opus-5-5 medium review']);
  });

  it('reads a variant for its own role, with its model, its effort and the cost of session and judge', () => {
    const rows = cellRows(run({ role: 'refuter', alias: 'haiku', effort: 'low', modelId: 'claude-haiku-5-5' }), true);
    assert.deepEqual(rows.map((r) => [r.role, r.model, r.effort, r.pilot, r.costUsd, r.minutes]), [['refuter', 'claude-haiku-5-5', 'low', true, 1.5, 1]]);
  });
});
