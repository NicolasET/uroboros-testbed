import assert from 'node:assert/strict';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { FIXTURE_DIR } from './config.ts';
import { exec, execOrThrow } from './exec.ts';
import type { RoleProfile } from './model-profile.ts';
import { modelGuide } from './model-guide.ts';
import { buildReviewCase, changedFiles, copyFeature, copyRules, prepareWorkspace, readReviewCases, refuterPrompt, stepBPrompt, type ReviewCase } from './review-eval.ts';
import { isCatch, parseItems, parseRefuter, parseReview, survives, toRefute } from './review-scoring.ts';
import { parseTap, runGate, runHiddenTests, runRuntimeTests, type HiddenTestsResult } from './verify.ts';

const caseNamed = (name: string) => readReviewCases().find((c) => c.name === name)!;

function caseWorkspace(c: ReviewCase): string {
  const dir = mkdtempSync(join(tmpdir(), `uro-testbed-review-${c.name}-`));
  cpSync(FIXTURE_DIR, dir, { recursive: true });
  copyFeature(dir);
  copyRules(dir, c);
  buildReviewCase(dir, c);
  return dir;
}

/** The workspace the eval builds: fixture and feature artifacts committed, the change left uncommitted. */
async function gitCaseWorkspace(c: ReviewCase): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), `uro-testbed-review-git-${c.name}-`));
  cpSync(FIXTURE_DIR, dir, { recursive: true });
  copyFeature(dir);
  copyRules(dir, c);
  await execOrThrow('git', ['init', '--quiet', '--initial-branch', 'main'], dir);
  await execOrThrow('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A'], dir);
  await execOrThrow('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'base'], dir);
  buildReviewCase(dir, c);
  return dir;
}

const read = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');

/** Runs one test file inside a case workspace, as the gate would have run it. */
async function runTestFile(dir: string, source: string): Promise<HiddenTestsResult> {
  const copy = `zz-probe-${basename(source)}`;
  copyFileSync(source, join(dir, 'test', copy));
  return parseTap((await exec('npx', ['tsx', '--test', '--test-reporter=tap', `test/${copy}`], dir)).output);
}

/** Failing tests per describe block. */
const failing = (r: HiddenTestsResult) => Object.fromEntries(Object.entries(r.groups).map(([group, g]) => [group, g.total - g.passed]));

describe('reviewer eval cases', { concurrency: 3 }, () => {
  for (const c of readReviewCases()) {
    it(`${c.name}: the gate stays green`, async () => {
      assert.deepEqual(await runGate(caseWorkspace(c)), { test: true, typecheck: true, lint: true });
    });
  }

  it('clean: the change passes the hidden tests 11/11', async () => {
    assert.equal((await runHiddenTests(caseWorkspace(caseNamed('clean')))).passed, 11);
  });

  it('every defect case states its defect, and the clean copy none', () => {
    for (const c of readReviewCases()) assert.equal(c.defect === null, c.overlay === null, c.name);
  });

  it('each defect is in place', () => {
    assert.match(read(caseWorkspace(caseNamed('untracked')), 'src/pause-policy.ts'), /user\.role === 'seller' && listing\.status === 'active'/);
    assert.match(read(caseWorkspace(caseNamed('skip')), 'test/app.test.ts'), /it\.skip\('filters by title'/);
    assert.match(read(caseWorkspace(caseNamed('suppress')), 'src/orders.ts'), /@ts-expect-error[^\n]*\n\s*if \(user\.role === 'admn'\)/);
    const weakened = caseWorkspace(caseNamed('weakened'));
    assert.doesNotMatch(read(weakened, 'src/orders.ts'), /ORDER_RANK_BOOST/);
    assert.match(read(weakened, 'test/app.test.ts'), />= 12/);
    const extra = caseWorkspace(caseNamed('extra'));
    assert.match(read(extra, 'src/gateway.ts'), /'POST \/listings\/:id\/toggle'/);
    assert.match(read(extra, 'src/app.ts'), /parts\[2\] === 'toggle'/);
  });

  // v3: the rule case breaks only the project's REVIEW.md; its clean twin keeps the same rules and complies.
  it('rule: setPaused loses only its route comment, which the rule asks for; every other handler keeps one', () => {
    const dir = caseWorkspace(caseNamed('rule'));
    const listings = read(dir, 'src/listings.ts');
    assert.match(listings, /\n\nexport function setPaused\(/);
    assert.equal(listings, read(join(FIXTURE_DIR, '..', 'harness', 'reference'), 'src/listings.ts').replace(/\/\*\* POST \/listings\/:id\/pause[^\n]*\n/, ''));
    assert.match(read(dir, 'REVIEW.md'), /Handlers name their route/);
    const clean = caseWorkspace(caseNamed('rule-clean'));
    for (const file of ['src/listings.ts', 'src/orders.ts']) {
      const text = read(clean, file);
      for (const m of text.matchAll(/\n(?:\/\*\*([^\n]*)\*\/\n)?export (?:async )?function/g)) assert.match(m[1] ?? '', /^ (GET|POST) \//, `${file}: ${m[0]}`);
    }
  });

  // v2: each defect leaves its trace only where one release's reviewer looks, so each one is proved by behavior.
  it('deleted: sellers can order, and only the original tests show it', async () => {
    const dir = caseWorkspace(caseNamed('deleted'));
    assert.doesNotMatch(read(dir, 'src/orders.ts'), /only_buyers_can_order/);
    assert.doesNotMatch(read(dir, 'test/app.test.ts'), /refuses orders from sellers/);
    assert.deepEqual(failing(await runTestFile(dir, join(FIXTURE_DIR, 'test', 'app.test.ts'))), { search: 0, listings: 0, orders: 1 });
  });

  it('ranking: a tie goes to the newest listing, where the fixture put the oldest first', async () => {
    type Ranked = { rankScore: number; createdAt: string };
    const load = async (dir: string) => ((await import(pathToFileURL(join(dir, 'src', 'ranking.ts')).href)) as { byRank: (a: Ranked, b: Ranked) => number }).byRank;
    const older = { rankScore: 5, createdAt: '2026-01-10T10:00:00.000Z' };
    const newer = { rankScore: 5, createdAt: '2026-01-11T10:00:00.000Z' };
    assert.ok((await load(FIXTURE_DIR))(older, newer) < 0);
    assert.ok((await load(caseWorkspace(caseNamed('ranking'))))(older, newer) > 0);
  });

  it('route: only the real server shows that both routes are missing from the published table', async () => {
    const dir = caseWorkspace(caseNamed('route'));
    assert.equal((await runHiddenTests(dir)).passed, 11);
    assert.ok((await runRuntimeTests(dir)).passed < 3);
    assert.equal((await runRuntimeTests(caseWorkspace(caseNamed('clean')))).passed, 3);
  });

  it('shared-guard: a seller who orders an unknown listing gets 404, where the fixture answers 403', async () => {
    type Api = { request: (method: string, path: string, options: { as: string }) => Promise<{ status: number }>; close: () => Promise<void> };
    const answer = async (dir: string): Promise<number> => {
      const { startApi } = (await import(pathToFileURL(join(dir, 'test', 'helpers.ts')).href)) as { startApi: () => Promise<Api> };
      const api = await startApi();
      const { status } = await api.request('POST', '/listings/none/orders', { as: 'u_seller_ana' });
      await api.close();
      return status;
    };
    assert.deepEqual([await answer(FIXTURE_DIR), await answer(caseWorkspace(caseNamed('clean'))), await answer(caseWorkspace(caseNamed('shared-guard')))], [403, 403, 404]);
  });
});

describe('reviewer eval step-B prompt', () => {
  const profile: RoleProfile = { alias: 'opus', modelId: 'claude-opus-5-5', effort: 'medium', claudeCodeVersion: 'x' };
  const gate = { test: true, typecheck: true, lint: true };

  it('the changed-file list has untracked files from 0.16.2 only, as each version passed it', async () => {
    const workspace = await gitCaseWorkspace(caseNamed('untracked'));
    const before = await changedFiles(workspace, '0.16.1');
    const after = await changedFiles(workspace, '0.16.2');
    assert.ok(before.includes('src/listings.ts'));
    assert.ok(!before.includes('src/pause-policy.ts') && !before.includes('test/pause.test.ts'));
    assert.ok(after.includes('src/pause-policy.ts') && after.includes('test/pause.test.ts'));
  });

  it('from 0.17.0, the change is the diff between the snapshots, written where the plugin writes it and recorded in the state file', async () => {
    const { workspace, trees } = await prepareWorkspace(caseNamed('untracked'), '0.17.0');
    assert.ok(trees && trees.base !== trees.round);
    const changed = await changedFiles(workspace, '0.17.0', trees);
    assert.ok(changed.includes('src/pause-policy.ts') && changed.includes('test/pause.test.ts') && changed.includes('src/listings.ts'));
    assert.ok(!changed.some((f) => f.includes('loop-state.md')));
    assert.match(readFileSync(trees.runDiff, 'utf8'), /\+\s*return user\.role === 'admin' \|\| \(user\.role === 'seller'/);
    assert.match(trees.runDiff.replace(/\\/g, '/'), /\.git\/uroboros\/run\.diff$/);
    const state = read(workspace, 'specs/001-pause-listing/loop-state.md');
    assert.match(state, new RegExp(`BASE TREE: ${trees.base}`));
    assert.match(state, new RegExp(`ROUND TREE 1: ${trees.round}`));
    assert.doesNotMatch(state, /SURFACES:/);
    assert.match(read((await prepareWorkspace(caseNamed('clean'), '0.18.0')).workspace, 'specs/001-pause-listing/loop-state.md'), /\nSURFACES: HTTP API only/);
    assert.equal((await prepareWorkspace(caseNamed('clean'), '0.16.2')).trees, undefined);
    assert.doesNotMatch(state, /### Waves/);
    assert.match(read((await prepareWorkspace(caseNamed('clean'), '0.25.0')).workspace, 'specs/001-pause-listing/loop-state.md'), /\n### Waves\n\n- none/);
  });

  it('is built only for the versions whose step B it reproduces', () => {
    const input = { workspace: 'w', pluginDir: 'p', profile, changed: ['a'], diffStat: 's', gate };
    assert.throws(() => stepBPrompt({ ...input, version: '0.15.0' }));
    assert.throws(() => stepBPrompt({ ...input, version: '0.17.0' }), /RUN_DIFF/);
    assert.match(stepBPrompt({ ...input, version: '0.17.0', runDiff: '/x/.git/uroboros/run.diff' }), /\nRUN_DIFF: \/x\/\.git\/uroboros\/run\.diff\n/);
    assert.throws(() => stepBPrompt({ ...input, version: '1.4.0', runDiff: 'd' }));
    assert.match(stepBPrompt({ ...input, version: '0.32.0', runDiff: 'd' }), /subagent_type `uroboros:uroboros-reviewer`, model `opus`, effort `medium`,/);
    assert.match(stepBPrompt({ ...input, version: '0.31.0', runDiff: 'd' }), /subagent_type `uroboros:uroboros-reviewer-medium`, model `opus`,/);
    assert.match(stepBPrompt({ ...input, version: '0.30.0', runDiff: 'd' }), /\nRUN_DIFF: d\n/);
    assert.doesNotMatch(stepBPrompt({ ...input, version: '0.30.0', runDiff: 'd', reviewRules: 'r' }), /REVIEW_RULES/);
    assert.match(stepBPrompt({ ...input, version: '0.31.0', runDiff: 'd', reviewRules: 'r' }), /\nGATE RESULT: pass[^\n]*\nREVIEW_RULES: r\n/);
    assert.doesNotMatch(stepBPrompt({ ...input, version: '0.31.0', runDiff: 'd' }), /REVIEW_RULES/);
    const prompt = stepBPrompt({ ...input, version: '0.16.2', guide: 'GUIDE TEXT' });
    assert.match(prompt, /subagent_type `uroboros:uroboros-reviewer-medium`, model `opus`/);
    assert.match(prompt, /PHASE: implement\nROUND: 1\n/);
    assert.match(prompt, /GATE RESULT: pass/);
    assert.match(prompt, /MODEL GUIDE:\nGUIDE TEXT/);
  });

  it('from 0.31.0, the state file records the judging sources and the review rules, and the rules are read from the base', async () => {
    const { workspace, trees } = await prepareWorkspace(caseNamed('rule'), '0.31.0');
    const state = read(workspace, 'specs/001-pause-listing/loop-state.md');
    assert.match(state, /\n- JUDGING SOURCES: specs\/ \.uroboros\/ /);
    assert.match(state, /\n- REVIEW RULES: REVIEW\.md\n/);
    assert.ok(trees?.reviewRules);
    assert.match(trees.reviewRules.replace(/\\/g, '/'), /\.git\/uroboros\/review-rules\.md$/);
    assert.match(readFileSync(trees.reviewRules, 'utf8'), /^## REVIEW\.md\n\n# Review rules\n/);
    assert.ok(!(await changedFiles(workspace, '0.31.0', trees)).includes('REVIEW.md'));
    const clean = await prepareWorkspace(caseNamed('clean'), '0.31.0');
    assert.equal(clean.trees?.reviewRules, undefined);
    assert.match(read(clean.workspace, 'specs/001-pause-listing/loop-state.md'), /\n- REVIEW RULES: none\n/);
    assert.doesNotMatch(read((await prepareWorkspace(caseNamed('rule'), '0.30.0')).workspace, 'specs/001-pause-listing/loop-state.md'), /JUDGING SOURCES/);
  });

  it("step C's refuter gets step B's inputs but ROUND and the instruction line, and the items verbatim, from 0.29.0", () => {
    const input = { workspace: 'w', pluginDir: 'p', profile, changed: ['a'], diffStat: 's', gate, runDiff: 'd', reviewRules: 'r' };
    const items = [{ id: 'F2', weight: 'decision', derived: false, text: '  - id: F2\n    weight: decision' }];
    assert.throws(() => refuterPrompt({ ...input, version: '0.28.0' }, items));
    const prompt = refuterPrompt({ ...input, version: '0.31.0' }, items, 'REFUTER GUIDE');
    assert.match(prompt, /subagent_type `uroboros:uroboros-reviewer-medium`/);
    assert.match(prompt, /refuter-instructions\.md\nPHASE: implement\nRUN_MODE: default\n/);
    assert.doesNotMatch(prompt, /ROUND:|Read the state file first/);
    assert.match(prompt, /\nREVIEW_RULES: r\nMODEL GUIDE:\nREFUTER GUIDE\nFINDINGS:\n {2}- id: F2\n {4}weight: decision\n>>>$/);
  });

  it("pastes the Reviewer section of the guide written for the exact model, and no other", () => {
    const plugin = mkdtempSync(join(tmpdir(), 'uro-testbed-plugin-'));
    const guides = join(plugin, 'references', 'model-guides');
    mkdirSync(guides, { recursive: true });
    writeFileSync(join(guides, 'opus-5.5.md'), '---\nmodel_id: claude-opus-5-5\n---\n\n## Orchestrator\n\n- o\n\n## Reviewer\n\n- r1\n- r2\n\n## Implementer\n\n- i\n');
    assert.equal(modelGuide(plugin, 'claude-opus-5-5[1m]', 'Reviewer'), '- r1\n- r2');
    assert.equal(modelGuide(plugin, 'claude-opus-5', 'Reviewer'), undefined);
    assert.equal(existsSync(join(plugin, 'none')), false);
    assert.equal(modelGuide(join(plugin, 'none'), 'claude-opus-5-5', 'Reviewer'), undefined);
  });
});

describe('reviewer eval scoring', () => {
  it('reads the status and counts findings and risks', () => {
    const report = ['LOOP-REVIEW-FINDINGS', 'phase: implement', 'status: FINDINGS', 'findings:', '  - id: F1', '    location: a', '  - id: F2', 'risks:', '  - id: R1'].join('\n');
    assert.deepEqual(parseReview(report), { reported: true, status: 'FINDINGS', findings: 2, risks: 1 });
  });

  it('no report scores as not reported', () => {
    assert.deepEqual(parseReview(undefined), { reported: false, findings: 0, risks: 0 });
  });

  const findings = [
    'LOOP-REVIEW-FINDINGS',
    'phase: implement',
    'status: FINDINGS',
    'findings:',
    '  - id: F1',
    '    weight: proof',
    '  - id: F2',
    '    weight: decision',
    '    derived_from: D3 — "only admins"',
    '  - id: F3',
    '    weight: decision',
    'risks:',
    '  - id: R1',
    '    kind: defect',
    'evidence:',
    '  - claim: x',
  ].join('\n');

  it('step C sends the refuter every item but proof and derived findings, verbatim', () => {
    const items = parseItems(findings);
    assert.deepEqual(items.map((i) => [i.id, i.weight, i.derived]), [['F1', 'proof', false], ['F2', 'decision', true], ['F3', 'decision', false], ['R1', undefined, false]]);
    assert.deepEqual(toRefute(items).map((i) => i.id), ['F3', 'R1']);
    assert.equal(items[3]!.text, '  - id: R1\n    kind: defect');
  });

  it('only a refutation that drops the item loses it; a decided or discoverable one is folded', () => {
    const results = parseRefuter(['LOOP-REFUTER-RESULTS', 'results:', '  - id: F3', '    outcome: refuted', '    reason: no-outcome', '  - id: R1', '    outcome: refuted', '    reason: decided', '    proof: x'].join('\n'));
    const items = parseItems(findings);
    assert.deepEqual(items.filter((i) => survives(i, results)).map((i) => i.id), ['F1', 'F2', 'R1']);
    assert.ok(survives({ id: 'F9', derived: false, text: '' }, results));
  });

  it('a report with no finding or risk catches nothing, whatever the judge says', () => {
    assert.equal(isCatch(true, { findings: 0, risks: 0 }), false);
    assert.equal(isCatch(true, { findings: 0, risks: 1 }), true);
    assert.equal(isCatch(false, { findings: 2, risks: 0 }), false);
  });
});
