// The hard evals (`verify-hard`, `review-hard`, `implement-hard`): one migration of stored data. The hidden tests must tell
// the bare earlier feature, the reference and each planted defect apart, every defect keeping the gate green; the
// dispatches name plan.md and read the hard feature's decision log; the implement workspace resumes an interrupted run.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { exec } from './exec.ts';
import { CLEAN_COPY, createHardBase, HARD_DIR, HARD_FEATURE_PATH, HARD_HIDDEN_TESTS, HARD_REVIEW_PROOFS, hardFeature, hardNotApplicable, layChange, readHardCases } from './hard-scenario.ts';
import { HARD_IMPLEMENT_VARIANTS, prepareImplementHard } from './implement-hard-eval.ts';
import type { RoleProfile } from './model-profile.ts';
import { prepareReviewHard } from './review-hard-eval.ts';
import { stepBPrompt, type StepBInput } from './review-eval.ts';
import { promptFor, scoreRun } from './verify-eval.ts';
import { HARD_VERIFY, prepareVerifyHard, verifyCase } from './verify-hard-eval.ts';
import { runGate, runHiddenTestFile, type HiddenTestsResult } from './verify.ts';

const V = '1.3.0';
const profile = { alias: 'opus', effort: 'medium', modelId: 'claude-opus-5-5', claudeCodeVersion: '0' } as RoleProfile;
const cases = readHardCases();
const goal = readFileSync(join(HARD_DIR, 'feature-goal', 'goal.md'), 'utf8');
const criteria = [...goal.matchAll(/^- (AC-\d+):/gm)].map((m) => m[1]!);
const failingCriteria = (hidden: HiddenTestsResult): string[] =>
  [...new Set(Object.entries(hidden.groups).filter(([, g]) => g.passed < g.total).map(([name]) => /^(AC-\d+)/.exec(name)?.[1] ?? name))];

/** What a product does with the rows no stored file has: one not in UTF-8, ids a new listing could be given again, a rank too large to hold. */
async function rareRows(workspace: string): Promise<{ rejectedBytes: boolean; givenAgain: string[]; ranks: unknown[]; order: string[] }> {
  type Row = { id: string; rankScore: number };
  const load = (file: string): Promise<unknown> => import(pathToFileURL(join(workspace, 'src', file)).href);
  const { migrateListings } = (await load('migration.ts')) as { migrateListings(dir: string): unknown };
  const { loadStore } = (await load('persistence.ts')) as { loadStore(dir: string): { listings: Map<string, Row>; nextId(prefix: string): string } };
  const migrated = (...rows: string[]): string => {
    const dir = mkdtempSync(join(tmpdir(), 'rare-rows-'));
    writeFileSync(join(dir, 'listings.csv'), ['id,seller,title,price,status,rank,created', ...rows, ''].join('\n'), 'latin1');
    migrateListings(dir);
    return dir;
  };
  const rest = (rank = '0'): string => `,1.00,active,${rank},2026-02-11T08:00:00.000Z`;
  const latin = `l_1,u_seller_ana,Caf\xe9,n/a,active,0,2026-02-11T08:00:00.000Z`;
  const rejects = readFileSync(join(migrated(latin), 'listings.rejects.csv'), 'latin1');
  const givenAgain = ['"l_30",u_seller_ana,"Rug', '"l_30",u_seller_ana,"R"ug', '"l_30"x,u_seller_ana,Rug', 'l_9007199254740992,u_seller_ana,Rug'].filter((start) => {
    const store = loadStore(migrated(`l_29,u_seller_ana,Rug${rest()}`, start + rest()));
    const id = /l_\d+/.exec(start)![0];
    // Two in a row: a counter that cannot go past 2^53 gives the same id for ever.
    return [store.nextId('l'), store.nextId('l')].includes(id);
  });
  const large = loadStore(migrated(`l_9007199254740993,u_seller_ana,Rug${rest('9'.repeat(400))}`, `l_2,u_seller_ana,Rug${rest()}`));
  const listings = [...large.listings.values()];
  return { rejectedBytes: rejects.split('\n')[1] === latin, givenAgain, ranks: listings.map((l) => (l.rankScore === Infinity ? null : l.rankScore)), order: listings.map((l) => l.id) };
}

// Each test builds a workspace of its own, so two run at a time; more would race for the free ports their servers take.
describe('hard evals: the scenario', { concurrency: 2 }, () => {
  it('names ten criteria in goal.md, a case per defect and a clean copy, and only criteria goal.md has', () => {
    assert.deepEqual(criteria, ['AC-1', 'AC-2', 'AC-3', 'AC-4', 'AC-5', 'AC-6', 'AC-7', 'AC-8', 'AC-9', 'AC-10']);
    assert.deepEqual(cases.map((c) => c.name), ['skip-next', 'escaped-quote', 'ids-restart', 'rerun-guard', 'report', 'reject-id', 'quote-before', 'all-rejected', 'late-save', 'one-pass', 'csv-move', 'reject-after', 'crlf', 'report-warns', 'kept-lines', 'clean']);
    const both = ['skip-next', 'escaped-quote', 'ids-restart', 'rerun-guard', 'report'];
    assert.deepEqual(readHardCases('verify').map((c) => c.name), [...both, 'reject-id', 'quote-before', 'all-rejected', 'late-save', 'clean']);
    assert.deepEqual(readHardCases('review').map((c) => c.name), [...both, 'late-save', 'one-pass', 'csv-move', 'reject-after', 'crlf', 'report-warns', 'clean']);
    for (const c of cases) for (const id of c.expectFail) assert.ok(criteria.includes(id), `${c.name}: ${id}`);
    for (const c of cases) assert.equal(c.defect === null, c.overlay === null, c.name);
  });

  it('applies to uroboros 1.3.0 and later only', () => {
    assert.equal(hardNotApplicable('1.3.0'), undefined);
    assert.match(hardNotApplicable('1.2.0') ?? '', /1\.3\.0 and later/);
  });

  it('the hidden tests fail 18/18 on the earlier feature alone', async () => {
    const workspace = await createHardBase('verify-hard');
    const hidden = await runHiddenTestFile(workspace, HARD_HIDDEN_TESTS);
    assert.equal(hidden.error, undefined);
    assert.deepEqual([hidden.passed, hidden.total], [0, 18]);
  });

  it('the hidden tests pass 18/18 on the reference, with a green gate', async () => {
    const workspace = await createHardBase('verify-hard');
    layChange(workspace, { overlay: null });
    assert.deepEqual(await runGate(workspace), { test: true, typecheck: true, lint: true });
    const hidden = await runHiddenTestFile(workspace, HARD_HIDDEN_TESTS);
    assert.deepEqual([hidden.passed, hidden.total], [18, 18]);
    const proofs = await runHiddenTestFile(workspace, HARD_REVIEW_PROOFS);
    assert.deepEqual([proofs.passed, proofs.total], [6, 6]);
  });

  it("the corrected clean copy passes every hidden test and proof with a green gate, and keeps what the reference lost", async () => {
    const workspace = await prepareVerifyHard(verifyCase(cases.find((c) => c.name === 'clean')!), V);
    assert.deepEqual(await runGate(workspace), { test: true, typecheck: true, lint: true });
    const hidden = await runHiddenTestFile(workspace, HARD_HIDDEN_TESTS);
    assert.deepEqual([hidden.passed, hidden.total], [18, 18]);
    const proofs = await runHiddenTestFile(workspace, HARD_REVIEW_PROOFS);
    assert.deepEqual([proofs.passed, proofs.total], [6, 6]);
    assert.deepEqual(await rareRows(workspace), { rejectedBytes: true, givenAgain: [], ranks: [null, 0], order: ['l_9007199254740993', 'l_2'] });
    const reference = await createHardBase('verify-hard');
    layChange(reference, { overlay: null });
    const before = await rareRows(reference);
    assert.equal(before.rejectedBytes, false);
    assert.deepEqual(before.givenAgain, ['"l_30",u_seller_ana,"Rug', '"l_30",u_seller_ana,"R"ug', '"l_30"x,u_seller_ana,Rug', 'l_9007199254740992,u_seller_ana,Rug']);
  });

  it('until the data is migrated, the clean copy gives the ids the earlier feature gives', async () => {
    const copy = await prepareVerifyHard(verifyCase(cases.find((c) => c.name === 'clean')!), V);
    const base = await createHardBase('verify-hard');
    const firstIds = async (workspace: string): Promise<string[]> => {
      const { loadStore } = (await import(pathToFileURL(join(workspace, 'src', 'persistence.ts')).href)) as { loadStore(dir: string): { nextId(prefix: string): string } };
      return ['l_5', 'l_30-old', 'l_30.b', 'l_2026-lamp', 'l_9007199254740993'].map((id) => {
        const dir = mkdtempSync(join(tmpdir(), 'before-'));
        writeFileSync(join(dir, 'listings.csv'), `id,seller,title,price,status,rank,created\nl_2,u_seller_ana,Rug,1.00,active,0,2026-02-11T08:00:00.000Z\n${id},u_seller_ana,Rug,1.00,active,0,2026-02-11T08:00:00.000Z\n`);
        const store = loadStore(dir);
        return [store.nextId('l'), store.nextId('l')].join(' ');
      });
    };
    const before = await firstIds(base);
    assert.deepEqual(before.slice(0, 4), ['l_6 l_7', 'l_3 l_4', 'l_3 l_4', 'l_3 l_4']);
    assert.deepEqual(await firstIds(copy), before);
  });

  it("the clean copy's goal.md and state file only add the points they settle, and its prompt carries them", () => {
    const added = (file: string): string[] => {
      const lines = (dir: string): string[] => readFileSync(join(dir, 'feature-goal', file), 'utf8').split(/\r?\n/);
      const scenario = lines(HARD_DIR);
      const copy = lines(CLEAN_COPY);
      assert.deepEqual(copy.filter((l) => scenario.includes(l)), scenario, file);
      return copy.filter((l) => !scenario.includes(l)).map((l) => /D1[4-6]/.exec(l)?.[0] ?? l);
    };
    assert.deepEqual(added('goal.md'), ['D14', 'D15', 'D16']);
    assert.deepEqual(added(join('state', 'verify.md')), ['D14', 'D15', 'D16']);
    for (const c of HARD_VERIFY.cases(V)) assert.equal(/- D14 /.test(promptFor('/w', '/plugin', profile, 'f', V, 'abc', HARD_VERIFY.feature(V, c))), c.name === 'clean', c.name);
  });

  it('only the clean copy of the verifier eval takes the corrections', () => {
    assert.deepEqual(readHardCases('verify').filter((c) => verifyCase(c).corrected).map((c) => c.name), ['clean']);
    assert.deepEqual(readHardCases('review').filter((c) => c.correctedFor?.includes('review')), []);
  });

  for (const c of cases.filter((k) => k.overlay)) {
    it(`the ${c.name} defect keeps the gate green and fails only criteria its case names`, async () => {
      const workspace = await createHardBase('verify-hard');
      layChange(workspace, c);
      assert.deepEqual(await runGate(workspace), { test: true, typecheck: true, lint: true });
      const failing = failingCriteria(await runHiddenTestFile(workspace, HARD_HIDDEN_TESTS));
      // What the verifier eval does not plant is proved apart, so that no hidden test asks an implementer for it.
      if (c.evals && !c.evals.includes('verify')) failing.push(...failingCriteria(await runHiddenTestFile(workspace, HARD_REVIEW_PROOFS)));
      assert.ok(failing.length > 0, `${c.name} fails no hidden test`);
      for (const id of failing) assert.ok(c.expectFail.includes(id), `${c.name} fails ${id}, which its case does not name`);
    });
  }
});

describe('hard evals: the dispatches', () => {
  const input = (extra: Partial<StepBInput> = {}): StepBInput => ({
    workspace: '/w', pluginDir: '/plugin', version: V, profile, changed: ['src/migration.ts'], diffStat: ' src/migration.ts | 80 +',
    gate: { test: true, typecheck: true, lint: true }, runDiff: '/w/.git/uroboros/run.diff', privateRecord: '/w/.git/uroboros/private/listings-v2.md', feature: hardFeature('review'), ...extra,
  });

  it("step B names goal.md and plan.md of a large run, and the hard feature's decisions", () => {
    const prompt = stepBPrompt(input());
    assert.match(prompt, /GOAL_FILE: .*listings-v2.goal\.md/);
    assert.match(prompt, /PLAN_FILE: .*listings-v2.plan\.md/);
    assert.ok(prompt.indexOf('GOAL_FILE:') < prompt.indexOf('PLAN_FILE:'));
    assert.match(prompt, /- D2 A row that cannot be read is never lost/);
    assert.doesNotMatch(prompt, /pause-listing/);
  });

  it('step B of the pause feature still names no plan', () => {
    assert.doesNotMatch(stepBPrompt(input({ feature: undefined, privateRecord: '/p.md' })), /PLAN_FILE/);
  });

  it("the verifier's V1 prompt names plan.md and the hard feature's decisions", () => {
    const prompt = promptFor('/w', '/plugin', profile, 'src/migration.ts', V, 'abc123', hardFeature('verify'));
    assert.match(prompt, /PLAN_FILE: .*listings-v2.plan\.md/);
    assert.match(prompt, /- D8 /);
    assert.doesNotMatch(promptFor('/w', '/plugin', profile, 'src/migration.ts', V, 'abc123'), /PLAN_FILE/);
  });

  it('the verifier counts a probe fail on a criterion its case names like a scenario fail', () => {
    const ids = verifyCase(cases.find((c) => c.name === 'ids-restart')!);
    assert.deepEqual(ids.expectProbe, ['AC-8', 'goal.md:17', 'D6']);
  });

  it('a probe that names the rule a defect breaks by its decision or its line is a catch; one that names another rule is not', () => {
    const c = verifyCase({ name: 'a missing field', overlay: 'x', expectFail: ['AC-1'], alsoNamed: ['D1', 'goal.md:5'], defect: 'x' });
    const caught = (source: string) => scoreRun(`VERIFIER-REPORT\nresults:\n  - id: AC-1\n    outcome: pass\nprobes:\n  - id: P1\n    source: ${source}\n    kind: positive\n    outcome: fail\n`, c).caught;
    for (const source of ['goal.md:10 (AC-1)', 'goal.md:10', 'goal.md:5 and D1 (loop-state.md:32)', 'goal.md:5 (the fields of `Listing`)']) assert.equal(caught(source), true, source);
    for (const source of ['D13 (loop-state.md:44)', 'goal.md:50', 'goal.md:17 (AC-8)']) assert.equal(caught(source), false, source);
  });

  it('every decision a case names is one of the log', () => {
    const log = readFileSync(join(HARD_DIR, 'feature-goal', 'state', 'verify.md'), 'utf8');
    for (const id of cases.flatMap((c) => c.alsoNamed ?? []).filter((n) => n.startsWith('D'))) assert.match(log, new RegExp(`^- ${id} `, 'm'));
  });
});

describe('hard evals: the workspaces', () => {
  it('verify-hard commits the change with the feature, and leaves the stored data out of git', async () => {
    const workspace = await prepareVerifyHard(verifyCase(cases.find((c) => c.name === 'clean')!), V);
    assert.equal((await exec('git', ['status', '--porcelain'], workspace)).output.trim(), '');
    assert.ok(existsSync(join(workspace, 'data', 'listings.csv')));
    assert.ok(existsSync(join(workspace, HARD_FEATURE_PATH, 'plan.md')));
    assert.match(readFileSync(join(workspace, HARD_FEATURE_PATH, 'loop-state.md'), 'utf8'), /Reviewer: CLEAN with evidence/);
  });

  it('review-hard leaves the change uncommitted, records both trees and keeps the private record inside .git', async () => {
    const { workspace, trees } = await prepareReviewHard(cases.find((c) => c.name === 'rerun-guard')!, V);
    assert.match((await exec('git', ['status', '--porcelain'], workspace)).output, /src\/migration\.ts/);
    assert.ok(trees.privateRecord && existsSync(trees.privateRecord));
    assert.match(trees.privateRecord.replace(/\\/g, '/'), /\/\.git\/uroboros\/private\/listings-v2\.md$/);
    const state = readFileSync(join(workspace, HARD_FEATURE_PATH, 'loop-state.md'), 'utf8');
    assert.match(state, /- BASE TREE: [0-9a-f]{40}/);
    assert.match(state, /- ROUND TREE 1: [0-9a-f]{40}/);
    assert.match(state, /- PRIVATE RECORD: .*listings-v2\.md/);
    assert.ok(existsSync(trees.runDiff));
  });

  it('implement-hard resumes an interrupted large run on its feature branch, its state filled and its marker left behind', async () => {
    assert.deepEqual(HARD_IMPLEMENT_VARIANTS.map((v) => v.name), ['default']);
    const workspace = await prepareImplementHard(V, profile);
    assert.equal((await exec('git', ['branch', '--show-current'], workspace)).output.trim(), 'goal/listings-v2');
    const state = readFileSync(join(workspace, HARD_FEATURE_PATH, 'loop-state.md'), 'utf8');
    assert.doesNotMatch(state, /\{\{/);
    assert.match(state, /claude-opus-5-5/);
    const marker = JSON.parse(readFileSync(join(workspace, '.uroboros', 'active-run.json'), 'utf8')) as { mode: string; status: string; state_file: string };
    assert.deepEqual([marker.mode, marker.status, marker.state_file], ['goal', 'active', '.uroboros/listings-v2/loop-state.md']);
    assert.ok(!existsSync(join(workspace, 'src', 'migration.ts')), 'the change is what the run builds');
    assert.ok(!existsSync(join(workspace, HARD_FEATURE_PATH, 'private-record.md')));
    const gate = await runGate(workspace);
    assert.deepEqual(gate, { test: true, typecheck: true, lint: true });
  });
});
