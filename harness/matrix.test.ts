// The matrix without a model: what a plan asks for as the store fills, a new model ships or a case changes; how the pool
// retries, waits for the limit and stops; what a container is told; and what the report can tell apart.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseMatrixArgs } from './matrix-args.ts';
import { estimate } from './matrix-cost.ts';
import { fingerprints, matrixCases, type Setting } from './matrix-fingerprint.ts';
import { drawCore, planMatrix, type MatrixCore, type PlanInput } from './matrix-plan.ts';
import { runPool, type Attempt } from './matrix-pool.ts';
import { levelOf } from './matrix-level.ts';
import { recommendation, renderMatrix, reportRole } from './matrix-report.ts';
import { MatrixStore } from './matrix-store.ts';
import { caseKey, unitId, type Fingerprint, type MatrixCase, type MatrixConfig, type MatrixUnit, type UnitResult } from './matrix-unit.ts';
import { readModels } from './models-file.ts';
import { redact, withoutCredentials } from './redact.ts';
import { casesOf, readRefuteLists } from './refute-eval.ts';
import { asReviewItem, scoreRefuter } from './refute-scoring.ts';
import { parseItems, toRefute } from './review-scoring.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';
import { sessionUser } from './session-user.ts';
import { distinct, effective, intraclass, wilson } from './statistics.ts';
import { dockerArgs, pinsFor, readAttempt, wrongModel } from './unit-container.ts';
import { scoreUnit } from './matrix-score.ts';
import type { UnitRun } from './matrix-unit.ts';
import { limitedFamily, refusedPaths, sessionErrors, troubleIn } from './unit-trouble.ts';

const CASES: Array<MatrixCase & { planted: boolean }> = [
  { mode: 'verify', case: 'easy', planted: true },
  { mode: 'verify', case: 'hard', planted: true },
  { mode: 'verify', case: 'clean', planted: false },
];
const EFFORTS = ['low', 'high'] as const;
const configs = (...ids: string[]): MatrixConfig[] => ids.flatMap((modelId) => EFFORTS.map((effort) => ({ role: 'verifier' as const, family: modelId.split('-')[0]!, modelId, effort })));
const OLD = configs('sonnet-1', 'opus-1');
const score = (hits: number, total = 1, falsePositives = 0) => ({ hits, total, falsePositives, detail: '' });
const result = (hits: number, total = 1, extra: Partial<UnitResult> = {}): UnitResult => ({ startedAt: '2026-01-01T00:00:00Z', score: score(hits, total), run: {}, costUsd: 1, harnessCostUsd: 0, durationMs: 60_000, models: [], ranOn: [], failures: [], ...extra });

/** A world whose case and setting fingerprints a test changes by hand. */
function world(changes: { cases?: Record<string, string>; setting?: string } = {}) {
  const fingerprint = (_: MatrixConfig, c: MatrixCase): Fingerprint => ({ case: changes.cases?.[c.case] ?? 'v1', setting: changes.setting ?? 's1' });
  return { fingerprint, casesOf: () => CASES };
}
/** Runs a plan to its end: `easy` is always caught, `hard` as `hard(unit)` says, a clean copy asks for nothing. */
function fill(store: MatrixStore, input: Omit<PlanInput, 'stored'>, hard: (u: MatrixUnit) => boolean = (u) => u.effort === 'high'): number {
  const { units } = planMatrix({ ...input, stored: store.all() });
  for (const u of units) store.add(u, { ...result(u.case === 'clean' ? 0 : u.case === 'easy' || hard(u) ? 1 : 0, u.case === 'clean' ? 0 : 1), fingerprint: input.fingerprint(u, u), uroboros: '1.20.0', sdkVersion: '1' });
  return units.length;
}
const newStore = () => new MatrixStore(mkdtempSync(join(tmpdir(), 'matrix-')));
const base = { configs: OLD, runs: 5, ...world() };

describe('the plan', () => {
  it('asks for every run once, every configuration’s first run before any second one', () => {
    const { units, reused, controls } = planMatrix({ ...base, stored: [] });
    assert.deepEqual([units.length, reused, controls.length], [4 * 3 * 5, 0, 0]);
    assert.equal(new Set(units.map(unitId)).size, units.length);
    assert.deepEqual(units.map((u) => u.rep), [...units.map((u) => u.rep)].sort());
  });

  it('asks for nothing when everything is stored, and only for what a cut left', () => {
    const store = newStore();
    fill(store, base);
    assert.equal(planMatrix({ ...base, stored: store.all() }).units.length, 0);
    const half = newStore();
    for (const u of planMatrix({ ...base, stored: [] }).units.slice(0, 25)) half.add(u, { ...result(1), fingerprint: base.fingerprint(u, u), uroboros: '1', sdkVersion: '1' });
    assert.equal(planMatrix({ ...base, stored: half.all() }).units.length, 35);
  });

  it('reads back from disk what it stored', () => {
    const dir = mkdtempSync(join(tmpdir(), 'matrix-'));
    fill(new MatrixStore(dir), base);
    assert.equal(planMatrix({ ...base, stored: new MatrixStore(dir).all() }).units.length, 0);
  });

  it('a case that changed is measured again alone, and so is a new one', () => {
    const store = newStore();
    fill(store, base);
    const { units, outdated } = planMatrix({ ...base, ...world({ cases: { hard: 'v2' } }), stored: store.all() });
    assert.deepEqual([...new Set(units.filter((u) => u.purpose === 'measure').map((u) => u.case))], ['hard']);
    assert.equal(units.filter((u) => u.purpose === 'measure').length, 4 * 5);
    assert.deepEqual(outdated, ['verifier verify/hard']);
  });

  it('a new model runs only the core and one control; the old models run nothing else', () => {
    const store = newStore();
    fill(store, base);
    const core = drawCore(OLD, { ...base, stored: store.all() });
    assert.deepEqual(core, { models: ['opus-1', 'sonnet-1'], cases: { verifier: ['verify/hard', 'verify/clean'] } });
    const later = { ...base, core, ...world({ setting: 's2' }), configs: configs('sonnet-2', 'opus-1') };
    const { units, controls } = planMatrix({ ...later, stored: store.all() });
    const measured = units.filter((u) => u.purpose === 'measure');
    assert.deepEqual([...new Set(measured.map((u) => u.modelId))], ['sonnet-2']);
    assert.equal(measured.length, 2 * 2 * 5);
    assert.equal(units.length - measured.length, 2 * 5);
    assert.equal(controls[0]?.state, 'pending');
    assert.equal(planMatrix({ ...later, full: true, stored: store.all() }).units.filter((u) => u.modelId === 'sonnet-2').length, 2 * 3 * 5);
  });

  it('the core counts runs, not items: a list that a weak model never gets whole is kept though it misses few of its items', () => {
    const lists: Array<MatrixCase & { planted: boolean }> = ['tie', 'apart'].map((name) => ({ mode: 'refute', case: name, planted: true }));
    const input = { configs: OLD, runs: 5, ...world(), casesOf: () => lists };
    const store = newStore();
    for (const u of planMatrix({ ...input, stored: [] }).units) store.add(u, { ...result(u.case === 'apart' && u.effort === 'low' ? 7 : 8, 8), fingerprint: input.fingerprint(u, u), uroboros: '1', sdkVersion: '1' });
    assert.deepEqual(drawCore(OLD, { ...input, stored: store.all() }).cases, { verifier: ['refute/apart'] });
  });

  it('a change in the plugin asks for the control alone, which then settles it', () => {
    const store = newStore();
    fill(store, base);
    const changed = { ...base, ...world({ setting: 's2' }) };
    const first = planMatrix({ ...changed, stored: store.all() });
    assert.ok(first.units.length > 0 && first.units.every((u) => u.purpose === 'control'));
    assert.equal(new Set(first.units.map((u) => `${u.modelId} ${u.effort}`)).size, 1);
    fill(store, changed);
    const after = planMatrix({ ...changed, stored: store.all() });
    assert.deepEqual([after.units.length, after.controls[0]?.state], [0, 'holds']);
  });

  it('a control that moved says so, and measures the role again only when told to', () => {
    const store = newStore();
    fill(store, base, () => true);
    const changed = { ...base, casesOf: () => CASES.slice(0, 2), ...{ fingerprint: world({ setting: 's2' }).fingerprint } };
    const { units } = planMatrix({ ...changed, stored: store.all() });
    for (const u of units) store.add(u, { ...result(0), fingerprint: changed.fingerprint(u, u), uroboros: '2', sdkVersion: '1' });
    assert.equal(planMatrix({ ...changed, stored: store.all() }).controls[0]?.state, 'moved');
    assert.equal(planMatrix({ ...changed, stored: store.all() }).units.length, 0);
    assert.equal(planMatrix({ ...changed, remeasure: ['verifier'], stored: store.all() }).units.length, 4 * 2 * 5);
  });

  it('refuses to draw a core from half a matrix', () => {
    assert.throws(() => drawCore(OLD, { ...base, stored: [] }), /needs the whole matrix/);
  });
});

describe('the pool', () => {
  const units = planMatrix({ ...base, stored: [] }).units.slice(0, 12);
  const pool = (run: (u: MatrixUnit) => Promise<Attempt>, extra = {}) => {
    const stored: string[] = [];
    let waits = 0;
    const report = runPool({ units, parallel: 4, run, store: (u) => stored.push(unitId(u)), wait: async () => void (waits += 1), log: () => {}, ...extra });
    return report.then((r) => ({ ...r, stored, waits }));
  };
  const done: Attempt = { kind: 'done', result: result(1) };
  const soon = () => new Promise((r) => setTimeout(r, 1));

  it('runs no more than it may at a time and stores each unit once', async () => {
    let [now, most] = [0, 0];
    const { stored } = await pool(async () => {
      most = Math.max(most, ++now);
      await soon();
      now -= 1;
      return done;
    });
    assert.equal(most, 4);
    assert.deepEqual([...stored].sort(), units.map(unitId).sort());
  });

  it('under the limit starts nothing new, asks with one unit at a time, and loses none', async () => {
    let calls = 0;
    let now = 0;
    let asking = 0;
    const { stored, waits } = await pool(async () => {
      const mine = ++calls;
      now += 1;
      if (mine > 6 && mine <= 9) asking = Math.max(asking, now);
      await soon();
      now -= 1;
      return mine > 2 && mine <= 9 ? { kind: 'limit', note: 'weekly' } : done;
    });
    assert.equal(asking, 1);
    assert.ok(waits >= 3);
    assert.equal(new Set(stored).size, units.length);
  });

  it('a family’s own limit holds back only the units that use it, and none is lost', async () => {
    let refusals = 0;
    const during: string[] = [];
    const { stored, waits } = await pool(async (u) => {
      await soon();
      if (u.family === 'opus' && refusals < 4) {
        refusals += 1;
        return { kind: 'limit', note: 'opus', family: 'opus' };
      }
      if (refusals < 4) during.push(u.family);
      return done;
    }, { uses: (u: MatrixUnit) => [u.family], probeEveryMs: 60_000 });
    assert.deepEqual([...stored].sort(), units.map(unitId).sort());
    assert.ok(during.length > 0 && during.every((f) => f === 'sonnet'));
    assert.ok(waits >= 1);
  });

  it('a limit on a family the unit does not use counts as everyone’s', async () => {
    let calls = 0;
    const { stored, waits } = await pool(async () => (++calls <= 5 ? { kind: 'limit', note: 'judge', family: 'haiku' } : (await soon(), done)));
    assert.ok(waits >= 1);
    assert.equal(new Set(stored).size, units.length);
  });

  it('starts nothing past the budget, counting what is running, and says so without failing', async () => {
    const { stored, stopped, failed, budgetSpent } = await pool(async () => (await soon(), done), { budget: { usd: 5, expected: () => 1 } });
    assert.deepEqual([stored.length, budgetSpent, stopped, failed.length], [5, 5, undefined, 0]);
  });

  it('tries a failure of the machinery again, and gives up on a unit without losing the rest', async () => {
    const bad = units[3]!;
    const { stored, failed, stopped } = await pool(async (u) => (u === bad ? { kind: 'infra', note: 'down' } : done));
    assert.deepEqual([stored.length, failed.length, stopped], [units.length - 1, 1, undefined]);
  });

  it('stops when nothing would get through', async () => {
    const rejected = await pool(async () => ({ kind: 'fatal', note: 'rejected' }));
    assert.deepEqual([rejected.stored.length, rejected.stopped], [0, 'rejected']);
    const broken = await pool(async () => Promise.reject(new Error('no docker')));
    assert.match(broken.stopped ?? '', /in a row/);
  });

  it('starts nothing more once asked to stop', async () => {
    let started = 0;
    const { stopped } = await pool(async () => (started++, done), { stopping: () => started >= 4 });
    assert.deepEqual([started, stopped], [4, 'asked to stop']);
  });
});

describe('a unit’s container', () => {
  const unit: MatrixUnit = { role: 'verifier', family: 'opus', modelId: 'claude-opus-5-7', effort: 'low', mode: 'verify', case: 'route', rep: 1, purpose: 'measure' };
  const today = { opus: 'claude-opus-5-7', sonnet: 'claude-sonnet-5-6', haiku: 'claude-haiku-5-5' };

  it('pins every alias to an exact model, the measured one to its own', () => {
    const pins = pinsFor(unit, readModels(), today);
    assert.deepEqual([pins.ANTHROPIC_DEFAULT_OPUS_MODEL, pins.ANTHROPIC_DEFAULT_SONNET_MODEL], ['claude-opus-5-7', 'claude-sonnet-5-6']);
    // Another role's session keeps the support model whatever Opus is the latest.
    assert.equal(pinsFor({ ...unit, family: 'haiku', modelId: 'claude-haiku-5-5' }, readModels(), today).ANTHROPIC_DEFAULT_OPUS_MODEL, readModels().support.modelId);
  });

  it('names the credential and never holds it, and mounts the plugin read-only', () => {
    const args = dockerArgs(unit, { pluginDir: '/p', outDir: '/o', pins: {} });
    assert.equal(args[args.indexOf('CLAUDE_CODE_OAUTH_TOKEN') - 1], '-e');
    assert.ok(args.includes('/p:/plugin:ro'));
    assert.ok(!args.some((a) => a.startsWith('CLAUDE_CODE_OAUTH_TOKEN=')));
  });

  it('reads what a run left: done, the limit, a broken machinery, a rejected credential, another model', () => {
    const read = (left?: Partial<UnitResult>, log = '', transcript = '') => {
      const dir = mkdtempSync(join(tmpdir(), 'unit-'));
      if (left) writeFileSync(join(dir, 'result.json'), JSON.stringify(result(1, 1, left)));
      writeFileSync(join(dir, 'transcript.jsonl'), transcript);
      return readAttempt(unit, dir, 1, log).kind;
    };
    const errorResult = (text: string) => JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: text });
    const ran = (model: string, effort = 'low') => ({ ranOn: [{ agent: 'uroboros:uroboros-verifier', model, effort }] });
    assert.equal(read(ran('claude-opus-5-7')), 'done');
    assert.equal(read({ aborted: "You've hit your weekly limit" }), 'limit');
    assert.equal(read({}, '', errorResult('API Error: 529 overloaded')), 'infra');
    assert.equal(read({}, '', errorResult('API Error: 401 authentication_error')), 'fatal');
    assert.equal(read(undefined, 'killed'), 'infra');
    assert.equal(read(ran('claude-opus-5-6')), 'fatal');
    assert.equal(read(ran('claude-opus-5-7', 'high')), 'fatal');
  });

  it('tells one family’s limit from the account’s', () => {
    const families = ['fable', 'opus', 'sonnet', 'haiku'];
    const event = (rateLimitType: string, status = 'rejected') => JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status, rateLimitType } });
    assert.equal(limitedFamily([event('seven_day_opus')], '', families), 'opus');
    assert.equal(limitedFamily([event('seven_day')], 'You have hit your limit for Opus', families), undefined);
    assert.equal(limitedFamily([event('seven_day_opus', 'allowed_warning')], '', families), undefined);
    assert.equal(limitedFamily([], 'You’ve hit your Fable limit', families), 'fable');
    assert.equal(troubleIn('You’ve hit your weekly Fable limit'), 'limit');
  });

  it('a session that ran out of time is the model’s own result, not a failure of the machinery', () => {
    assert.equal(troubleIn('timeout after 14400000 ms'), undefined);
    assert.equal(troubleIn('error_max_turns'), undefined);
    assert.deepEqual(sessionErrors('{"type":"result","is_error":false}\n'), []);
  });

  it('says what the fence refused a session, once each', () => {
    const refusal = (path: string) => `{"type":"user","message":{"content":[{"type":"tool_result","content":"${path} is outside this project. Work only inside /work/a.","is_error":true}]}}`;
    assert.deepEqual(refusedPaths([refusal('/work'), refusal('/work'), refusal('p://127.0.0.1:3411'), '{"type":"user"}'].join('\n')), ['/work', 'p://127.0.0.1:3411']);
  });

  it('an orchestrator is checked by the models its session used', () => {
    const u: MatrixUnit = { ...unit, role: 'orchestrator', mode: 'medium', case: 'default' };
    assert.equal(wrongModel(u, result(1, 1, { models: ['claude-opus-5-7[1m]'] })), undefined);
    assert.match(wrongModel(u, result(1, 1, { models: ['claude-opus-5-6'] })) ?? '', /ran on/);
  });
});

describe('the credential and the session’s user', () => {
  it('is taken out of what is written and of what the harness runs', () => {
    const env = { CLAUDE_CODE_OAUTH_TOKEN: 'sk-secret', PATH: '/bin' };
    assert.equal(redact('a sk-secret b sk-secret', env), 'a [CLAUDE_CODE_OAUTH_TOKEN] b [CLAUDE_CODE_OAUTH_TOKEN]');
    assert.deepEqual(withoutCredentials(env), { PATH: '/bin' });
  });

  it('is read from one variable, and refused when it is not a user', () => {
    assert.equal(sessionUser({}), undefined);
    assert.deepEqual(sessionUser({ UROBOROS_SESSION_USER: '1000:1000:/home/node' }), { uid: 1000, gid: 1000, home: '/home/node' });
    assert.throws(() => sessionUser({ UROBOROS_SESSION_USER: 'node' }));
  });
});

describe('the fingerprints and the cases', () => {
  const plugin = join(import.meta.dirname, '..', '..', 'uroboros');
  const setting: Setting = { pluginDir: plugin, version: '1.20.0', support: readModels().support, sdkVersion: '1' };
  const config = (role: VariantRole): MatrixConfig => ({ role, family: 'opus', modelId: 'claude-opus-5-6', effort: 'low' });

  it('every case of every role has a fingerprint of its own', { skip: !sourceAt(plugin) }, () => {
    const of = fingerprints(setting);
    const all = VARIANT_ROLES.flatMap((role) => matrixCases(role).map((c) => `${role}:${of(config(role), c).case}`));
    assert.equal(new Set(all).size, all.length);
    assert.deepEqual(VARIANT_ROLES.map((r) => [r, matrixCases(r).length]), [['reviewer', 24], ['verifier', 16], ['implementer', 2], ['refuter', 14], ['orchestrator', 2]]);
  });

  it('the support model or the SDK changes the setting and never the case', { skip: !sourceAt(plugin) }, () => {
    const c = matrixCases('reviewer')[0]!;
    const before = fingerprints(setting)(config('reviewer'), c);
    const after = fingerprints({ ...setting, sdkVersion: '2' })(config('reviewer'), c);
    assert.equal(before.case, after.case);
    assert.notEqual(before.setting, after.setting);
  });
});

/** The uroboros checkout beside this one, which not every machine has. */
function sourceAt(dir: string): boolean {
  try {
    return readModels() !== undefined && process.getBuiltinModule('node:fs').existsSync(join(dir, 'references', 'verifier-instructions.md'));
  } catch {
    return false;
  }
}

describe('the refuter eval', () => {
  const lists = readRefuteLists();

  it('has fourteen lists on cases that exist, each item written as a report writes it and sent to the refuter', () => {
    assert.equal(lists.length, 14);
    for (const list of lists) {
      assert.ok(casesOf(list).some((c) => c.name === list.on), list.name);
      const parsed = parseItems(`findings:\n${list.items.map((i) => i.text.join('\n')).join('\n')}\n`);
      assert.deepEqual(parsed.map((i) => i.id), list.items.map((i) => i.id), list.name);
      assert.equal(toRefute(parsed).length, list.items.length, list.name);
      for (const item of list.items) assert.ok(item.because && !asReviewItem(item).text.includes(item.because), `${list.name} ${item.id}`);
    }
  });

  it('a list on a defect holds a real item and a clean one holds none', () => {
    for (const list of lists) assert.equal(list.items.some((i) => i.truth === 'real'), list.on !== 'clean', list.name);
  });

  it('is right on a real item that still acts and on a false one that is refuted; a missing report is right on nothing', () => {
    const items = lists.find((l) => l.name === 'hard-late-save')!.items.filter((i) => ['F1', 'F3'].includes(i.id));
    const rights = (f1: string, f3: string) => scoreRefuter(items, `LOOP-REFUTER-RESULTS\nresults:\n  - id: F1\n    outcome: ${f1}\n  - id: F3\n    outcome: ${f3}\n`).map((i) => i.right);
    assert.deepEqual(rights('refuted\n    reason: unreachable', 'corroborated'), [true, true]);
    assert.deepEqual(rights('inconclusive', 'refuted\n    reason: unreachable'), [false, false]);
    assert.deepEqual(rights('refuted\n    reason: decided', 'refuted\n    reason: decided'), [true, true]);
    assert.deepEqual(scoreRefuter(items, undefined).map((i) => i.right), [false, false]);
  });
});

describe('a judge that never answered', () => {
  const review = (caught?: boolean, reported = true, findings = 1) => ({ review: { reported, status: findings ? 'FINDINGS' : 'CLEAN', findings, risks: 0, ...(caught === undefined ? {} : { caught }) } }) as unknown as UnitRun;

  it('leaves the run unscored, so it runs again; a missing or an empty report is still a miss', () => {
    assert.equal(scoreUnit('reviewer', 'review-hard', true, review()), undefined);
    assert.equal(scoreUnit('reviewer', 'review-hard', true, review(false))?.hits, 0);
    assert.equal(scoreUnit('reviewer', 'review-hard', true, review(undefined, false))?.hits, 0);
    assert.equal(scoreUnit('reviewer', 'review-hard', true, review(undefined, true, 0))?.hits, 0);
    const pipeline = { mode: 'default', e2e: { pass: true, checks: { 'session ended without error': true } } };
    assert.equal(scoreUnit('orchestrator', 'default', true, { pipeline } as unknown as UnitRun), undefined);
  });
});

describe('the report', () => {
  it('an interval stays open where the usual one collapses', () => {
    const { low, high } = wilson(5, 5);
    assert.ok(low > 0.55 && low < 0.58 && high === 1);
    assert.equal(distinct({ hits: 50, total: 50 }, { hits: 49, total: 50 }), false);
    assert.equal(distinct({ hits: 50, total: 50 }, { hits: 35, total: 50 }), true);
  });

  it('compares on the cases every model ran, and lists first what cannot be told apart from the best', () => {
    const store = newStore();
    fill(store, base, (u) => u.effort === 'high');
    const core: MatrixCore = { models: ['opus-1', 'sonnet-1'], cases: { verifier: ['verify/hard', 'verify/clean'] } };
    fill(store, { ...base, core, configs: configs('sonnet-2') }, () => true);
    const report = reportRole('verifier', store.all())!;
    assert.deepEqual([report.cases, report.leftOut], [['verify/clean', 'verify/hard'], ['verify/easy']]);
    assert.deepEqual(report.rows.map((r) => r.tied), [true, true, true, true, false, false]);
    assert.ok(report.rows.filter((r) => !r.tied).every((r) => r.config.effort === 'low' && r.config.modelId !== 'sonnet-2'));
    assert.match(renderMatrix(store.all()), /\| opus-1 \| low \| 0\/5 \| 0%–43% \| 0\/5 \|/);
  });

  it('runs that answer alike within a case are worth fewer than their number', () => {
    const alike = [[{ hits: 5, total: 5 }, { hits: 0, total: 5 }, { hits: 5, total: 5 }]];
    assert.equal(intraclass(alike), 1);
    assert.deepEqual(effective(alike[0]!, 1), { hits: 2, total: 3 });
    const mixed = [[{ hits: 3, total: 5 }, { hits: 3, total: 5 }, { hits: 3, total: 5 }]];
    assert.equal(intraclass(mixed), 0);
    assert.deepEqual(effective(mixed[0]!, 0), { hits: 9, total: 15 });
    assert.equal(intraclass([[{ hits: 5, total: 5 }, { hits: 5, total: 5 }]]), 1);
  });

  it('recommends only what the data shows, and says when it shows nothing', () => {
    const store = newStore();
    fill(store, base, () => true);
    const report = reportRole('verifier', store.all())!;
    assert.match(recommendation(report), /^No configuration is shown .* these cases alone\.$/);
    const sure = { ...report, general: true, rows: report.rows.map((r, i) => ({ ...r, tied: true, behind: i ? 0.04 : 0.2, costUsd: i })) };
    assert.match(recommendation(sure), new RegExp(`^Cheapest shown to be at most 5 points behind the best: ${sure.rows[1]!.config.modelId} at `));
  });

  it('every mode of the matrix has a level, and each table holds one level alone', () => {
    for (const role of VARIANT_ROLES) for (const c of matrixCases(role)) assert.ok(levelOf(c) >= 1 && levelOf(c) <= 5);
    assert.deepEqual([levelOf({ mode: 'review', case: 'x' }), levelOf({ mode: 'implement', case: 'x' }), levelOf({ mode: 'medium', case: 'x' })], [4, 3, 2]);
    const store = newStore();
    fill(store, base);
    assert.equal(reportRole('verifier', store.all(), 3), undefined);
    assert.match(renderMatrix(store.all()), /## verifier, level 4/);
  });

  it('leaves out runs of a case that has changed since', () => {
    const store = newStore();
    fill(store, base);
    const changed = { ...base, ...world({ cases: { hard: 'v2' } }) };
    for (const u of planMatrix({ ...changed, stored: store.all() }).units) store.add(u, { ...result(1, 1, { startedAt: '2026-02-01T00:00:00Z' }), fingerprint: changed.fingerprint(u, u), uroboros: '2', sdkVersion: '1' });
    assert.ok(reportRole('verifier', store.all())!.rows.every((r) => r.total === 10));
  });
});

describe('the command', () => {
  const need = ['--uroboros', '../uroboros', '--tag', 'v1.20.0'];
  it('reads its flags, and refuses part of the matrix in the shared store', () => {
    assert.equal(parseMatrixArgs([...need, '--parallel', '10']).parallel, 10);
    assert.throws(() => parseMatrixArgs([...need, '--runs', '1']), /--store/);
    assert.deepEqual(parseMatrixArgs([...need, '--store', 'x', '--configs', 'refuter:haiku:low']).configs, [{ role: 'refuter', family: 'haiku', effort: 'low' }]);
    assert.throws(() => parseMatrixArgs([...need, '--parallel', '0']));
    assert.equal(parseMatrixArgs([...need, '--budget', '500']).budget, 500);
    assert.equal(parseMatrixArgs(need).budget, undefined);
    assert.throws(() => parseMatrixArgs([...need, '--budget', '0']));
    assert.throws(() => parseMatrixArgs(['--tag', 'v1']), /--uroboros/);
  });

  it('estimates a family with no runs by the one it resembles', () => {
    const store = newStore();
    fill(store, base);
    const unit = { ...planMatrix({ ...base, stored: [] }).units.find((u) => u.family === 'opus')!, family: 'fable', modelId: 'fable-1' };
    assert.equal(estimate([unit], store.all()).usd, 1.7);
  });

  it('every configuration of the matrix takes its effort', () => {
    const { matrix, families } = readModels();
    for (const f of matrix.families) for (const e of matrix.efforts) assert.ok(families[f]?.efforts.includes(e), `${f} ${e}`);
    assert.equal(caseKey({ mode: 'verify', case: 'x' }), 'verify/x');
  });
});
