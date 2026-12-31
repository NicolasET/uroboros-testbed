// Measuring one rule, without a model: what is cut from the plugin and what makes a cut fail, what a plan asks for on each
// side, and what the runs are taken to show.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import type { StoredConfig, StoredRun } from './matrix-store.ts';
import { unitId, type Fingerprint, type MatrixCase, type MatrixConfig, type MatrixUnit } from './matrix-unit.ts';
import { parseRuleArgs } from './rule-args.ts';
import { compareRule, planRule, PURPOSE, renderRule, runsOf, summaryFile, type RuleInput, type Side } from './rule-compare.ts';
import { markIn } from './rule-mark.ts';
import { casesOfRule, cutText, parseRules, readRules, ruleWords, withoutRule, type RuleCase, type RuleSpec } from './rule-spec.ts';
import { containerName } from './unit-container.ts';

const config: MatrixConfig = { role: 'reviewer', family: 'sonnet', modelId: 'claude-sonnet-5-6', effort: 'high' };
const CASES: RuleCase[] = [{ mode: 'review', case: 'skip', planted: true }, { mode: 'review', case: 'weakened', planted: true }, { mode: 'review', case: 'clean', planted: false }];
const print = (setting: string) => (): Fingerprint => ({ case: 'v1', setting });
const fingerprint = { with: print('whole'), without: print('cut') };

type Outcome = { hits: number; total: number; falsePositives: number };
const run = (side: Side, c: MatrixCase, rep: number, score: Outcome, extra: Partial<StoredRun> = {}): StoredRun => ({
  mode: c.mode, case: c.case, rep, purpose: PURPOSE[side], fingerprint: fingerprint[side](), uroboros: '1.21.0', sdkVersion: '1', startedAt: '2026-01-01T00:00:00Z',
  score: { ...score, detail: '' }, run: {}, costUsd: 0.4, harnessCostUsd: 0.1, durationMs: 1, models: [], ranOn: [], failures: [], ...extra,
});
/** `runs` runs of every case on each side: how many of a defect's are right, how many of a clean copy's are noisy. */
function stored(runs: number, right: Record<Side, number>, noisy: Record<Side, number> = { with: 0, without: 0 }): StoredConfig[] {
  const of = (side: Side) => CASES.flatMap((c) => Array.from({ length: runs }, (_, i) => run(side, c, i + 1, c.planted ? { hits: i < right[side] ? 1 : 0, total: 1, falsePositives: 0 } : { hits: 0, total: 0, falsePositives: i < noisy[side] ? 1 : 0 })));
  return [{ ...config, runs: [...of('with'), ...of('without')] }];
}
const input = (s: StoredConfig[], runs = 5): RuleInput => ({ config, cases: CASES, fingerprint, stored: s, runs });
const verdict = (s: StoredConfig[], margin = 0.1) => compareRule(input(s), margin);

describe('the text of a rule', () => {
  const cut = { file: 'r.md', from: '**Gate:** read', to: 'the check.' };
  it('is cut whole, with the space that joined it to the next one', () => {
    assert.deepEqual(cutText('A first. **Gate:** read the diff; restore the check. **Next:** more.\n', cut), { left: 'A first. **Next:** more.\n', taken: '**Gate:** read the diff; restore the check.' });
    assert.equal(cutText('- one\n- **P**. all\n- two\n', { file: 'r.md', from: '- **P**', to: 'all' }).left, '- one\n- two\n');
    assert.equal(cutText('one (`a`); two (`b`). Three', { file: 'r.md', from: '; two', to: '(`b`)' }).left, 'one (`a`). Three');
  });
  it('is not guessed when a version words it another way, or says it twice', () => {
    assert.throws(() => cutText('nothing of it', cut), /0 times, not once/);
    assert.throws(() => cutText('**Gate:** read, the check. **Gate:** read', cut), /2 times, not once/);
    assert.throws(() => cutText('**Gate:** read and stop', cut), /no "the check\."/);
    assert.throws(() => cutText('**Gate:** read the check. Then the check.', cut), /2 times, not once: the cut could end at another one/);
  });
  it('can be one phrase', () => {
    assert.equal(cutText('each guarantee, and each edge case, error or input it names', { file: 'r.md', from: 'and each edge case,' }).left, 'each guarantee, error or input it names');
  });

  const made: string[] = [];
  after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  it('leaves the plugin as it was and a copy beside it, and says who still names the rule', () => {
    const root = mkdtempSync(join(tmpdir(), 'rule-'));
    made.push(root);
    const plugin = join(root, 'v1.21.0-abc');
    const files = { 'references/r.md': 'A. **Gate integrity:** read the check. B.\r\n', 'references/loop.md': 'see Gate integrity\n', 'skills/run/SKILL.md': 'nothing\n', 'hooks/h.js': '// Gate integrity\n' };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(plugin, file)), { recursive: true });
      writeFileSync(join(plugin, file), text);
    }
    const rule = { name: 'gate', role: 'reviewer', why: '', cases: [], cut: [{ file: 'references/r.md', from: '**Gate integrity:**', to: 'the check.' }] } as RuleSpec;
    const { dir, words, named } = withoutRule(plugin, rule);
    assert.equal(readFileSync(join(dir, 'references/r.md'), 'utf8'), 'A. B.\n');
    assert.deepEqual([words, named], [5, ['references/loop.md']]);
    assert.ok(existsSync(join(dir, 'hooks/h.js')));
    assert.equal(readFileSync(join(plugin, 'references/r.md'), 'utf8'), files['references/r.md']);
    // A copy that is there may be mounted by another measurement: it is used and never written again, and a list makes none.
    writeFileSync(join(dir, 'mounted'), '');
    assert.equal(withoutRule(plugin, rule).dir, dir);
    assert.ok(existsSync(join(dir, 'mounted')));
    const longer = { ...rule, cut: [{ file: 'references/r.md', from: '**Gate integrity:**', to: 'B.' }] };
    assert.equal(ruleWords(plugin, longer), 6);
    assert.deepEqual(readdirSync(root).length, 2);
    assert.notEqual(withoutRule(plugin, longer).dir, dir);
    assert.throws(() => withoutRule(plugin, { ...rule, gone: ['B.'] }), /still says "B\." without gate/);
  });
});

describe('grid/rules.json', () => {
  it('names cases the matrix has, one of them at least with a defect', () => {
    const rules = readRules();
    assert.ok(rules.length);
    for (const rule of rules) assert.ok(casesOfRule(rule).some((c) => c.planted), rule.name);
  });
  it('refuses a rule that could not be measured', () => {
    const [first] = readRules();
    const bad = (change: object) => () => parseRules(JSON.stringify([{ ...first, ...change }]));
    assert.throws(bad({ cases: ['review/none'] }), /no case of the reviewer/);
    assert.throws(bad({ cases: ['review/clean'] }), /no case with a defect/);
    assert.throws(bad({ cut: [] }), /nothing to cut/);
    assert.throws(bad({ name: '../x' }), /no name for a folder/);
    assert.throws(bad({ role: 'nobody' }), /no role/);
    assert.throws(() => parseRules(JSON.stringify([first, first])), /there twice/);
  });
});

describe('the plan of a rule', () => {
  it('asks for every case on both sides, a round at a time', () => {
    const { units, reused } = planRule(input([], 2));
    assert.equal(units.length, CASES.length * 2 * 2);
    assert.deepEqual(units.map((u) => u.rep), [...units.map((u) => u.rep)].sort());
    assert.deepEqual(reused, { with: 0, without: 0 });
    assert.equal(new Set(units.map(unitId)).size, units.length);
    assert.equal(new Set(units.map(containerName)).size, units.length);
  });
  it('counts the runs of the matrix made on the same text, and none made on another', () => {
    const matrix = stored(5, { with: 5, without: 5 }).map((s) => ({ ...s, runs: s.runs.filter((r) => r.purpose === 'measure') }));
    const { units, reused } = planRule(input(matrix));
    assert.deepEqual(reused, { with: 15, without: 0 });
    assert.ok(units.every((u: MatrixUnit) => u.purpose === 'without'));
    const older = matrix.map((s) => ({ ...s, runs: s.runs.map((r) => ({ ...r, fingerprint: { case: 'v1', setting: 'an earlier text' } })) }));
    assert.equal(planRule(input(older)).units.length, 30);
    const others = [{ ...matrix[0]!, effort: 'low' as const }];
    assert.equal(runsOf('with', input(others)).length, 0);
  });
});

describe('what the runs show', () => {
  it('a rule the role needs is kept', () => {
    const { verdict: v, says } = verdict(stored(5, { with: 5, without: 0 }));
    assert.equal(v, 'keep');
    assert.match(says, /right in 10 of 10 runs with it and 0 of 10 without/);
  });
  it('the same in a few runs decides nothing, and says how many would', () => {
    const c = verdict(stored(5, { with: 5, without: 5 }));
    assert.equal(c.verdict, 'undecided');
    assert.match(c.says, /^the same so far: .* up to 28 points; and be keeping up to 44 points of noise away/);
    assert.equal(c.toSettle, 35);
    assert.equal(verdict(stored(35, { with: 35, without: 35 })).verdict, 'delete');
    // The two cases with a defect are settled at 18 runs; the one clean copy is not, and the rule may be keeping it quiet.
    const half = verdict(stored(18, { with: 18, without: 18 }));
    assert.equal(half.verdict, 'undecided');
    assert.match(half.says, /It could still be keeping up to 18 points of noise away/);
    assert.doesNotMatch(half.says, /be adding up to/);
    const planted = { ...input(stored(18, { with: 18, without: 18 })), cases: CASES.filter((one) => one.planted) };
    assert.equal(compareRule(planted, 0.1).verdict, 'delete');
    assert.equal(compareRule({ ...planted, stored: stored(17, { with: 17, without: 17 }) }, 0.1).toSettle, 18);
  });
  it('a case the role gets right less often without the rule is not hidden by the others', () => {
    const many: RuleCase[] = Array.from({ length: 10 }, (_, i) => ({ mode: 'review', case: `c${i}`, planted: true }));
    const runs = (['with', 'without'] as const).flatMap((side) => many.flatMap((c, n) => Array.from({ length: 10 }, (_, i) => run(side, c, i + 1, { hits: side === 'without' && n === 3 && i < 2 ? 0 : 1, total: 1, falsePositives: 0 }))));
    const c = compareRule({ config, cases: many, fingerprint, stored: [{ ...config, runs }], runs: 10 }, 0.1);
    assert.deepEqual([c.verdict, c.toWeigh, c.toSettle], ['undecided', true, undefined]);
    assert.match(c.says, /It could still matter in review\/c3, right less often without it/);
  });
  it('a small difference is not called the same', () => {
    assert.match(verdict(stored(5, { with: 5, without: 4 })).says, /^no difference shown yet/);
  });
  it('a rule the role does better without, or that only makes noise, is deleted', () => {
    assert.match(verdict(stored(10, { with: 2, without: 10 })).says, /does worse with the rule/);
    const noisy = verdict(stored(18, { with: 18, without: 18 }, { with: 14, without: 0 }));
    assert.deepEqual([noisy.verdict, /makes noise/.test(noisy.says)], ['delete', true]);
    // Noise alone does not delete a rule that may still be catching something.
    const early = verdict(stored(10, { with: 10, without: 10 }, { with: 8, without: 0 }));
    assert.deepEqual([early.verdict, /be adding up to 17 points/.test(early.says)], ['undecided', true]);
  });
  it('a rule that makes the role miss more and report less is a trade nobody settles with runs', () => {
    const c = verdict(stored(10, { with: 2, without: 10 }, { with: 0, without: 8 }));
    assert.deepEqual([c.verdict, c.toWeigh, /^it is a trade/.test(c.says)], ['undecided', true, true]);
  });
  it('a rule that keeps the role quiet on a clean copy is kept', () => {
    assert.match(verdict(stored(10, { with: 10, without: 10 }, { with: 0, without: 8 })).says, /from reporting what is not there/);
  });
  it('cases nobody gets right say nothing of the rule', () => {
    assert.equal(verdict(stored(40, { with: 0, without: 0 })).verdict, 'blind');
  });
  it('a side with a case not run yet has no verdict', () => {
    const half = stored(5, { with: 5, without: 5 }).map((s) => ({ ...s, runs: s.runs.filter((r) => r.purpose === 'measure' || r.case !== 'clean') }));
    assert.equal(verdict(half).verdict, 'unfinished');
  });
  it('a run that got only part of it right is not right', () => {
    const [s] = stored(5, { with: 5, without: 5 });
    s!.runs.forEach((r) => { if (r.purpose === 'without' && r.case === 'skip') r.score = { hits: 7, total: 8, falsePositives: 0, detail: '' }; });
    assert.equal(compareRule(input([s!]), 0.1).without.right.hits, 5);
  });
  it('each measurement has a summary of its own', () => {
    const names = [summaryFile('1.21.0', config, 0.1), summaryFile('1.22.0', config, 0.1), summaryFile('1.21.0', { ...config, effort: 'low' }, 0.1), summaryFile('1.21.0', config, 0.05)];
    assert.equal(names[0], 'summary-1.21.0-claude-sonnet-5-6-high-10.md');
    assert.equal(new Set(names).size, names.length);
  });
  it('the summary opens with the verdict and shows both sides of every case', () => {
    const s = input(stored(5, { with: 5, without: 0 }));
    const text = renderRule({ name: 'gate', why: 'Why.', words: 12, uroboros: '1.21.0', config, cases: CASES, runs: { with: runsOf('with', s), without: runsOf('without', s) }, comparison: compareRule(s, 0.1), margin: 0.1 });
    assert.match(text, /^# gate\n\n\*\*KEEP IT\*\* — the rule works/);
    assert.match(text, /\| review\/skip \| 5\/5 right \| 0\/5 right \|/);
    assert.match(text, /\| review\/clean \(clean\) \| 0\/5 with noise \| 0\/5 with noise \|/);
    assert.match(text, /\| Cost per run \| \$0\.50 \| \$0\.50 \|/);
  });
});

describe('the command', () => {
  const base = ['--uroboros', '.', '--tag', 'v1.21.0'];
  it('lists without a rule, and takes its numbers and its model as given', () => {
    assert.equal(parseRuleArgs(base).rule, undefined);
    const args = parseRuleArgs([...base, '--rule', 'gate-integrity', '--on', 'opus:medium', '--runs', '9', '--budget', '20', '--dry-run']);
    assert.deepEqual([args.on, args.runs, args.budget, args.margin, args.parallel, args.dryRun], [{ family: 'opus', effort: 'medium' }, 9, 20, 10, 4, true]);
  });
  it('refuses what it does not know', () => {
    for (const bad of [['--on', 'opus'], ['--on', 'opus:huge'], ['--runs', '0'], ['--nothing', '1'], ['--rule']]) assert.throws(() => parseRuleArgs([...base, ...bad]));
    assert.throws(() => parseRuleArgs(['--tag', 'v1.21.0']), /missing --uroboros/);
  });
  it('takes the model the plugin marks for the role at level 4', () => {
    const text = '| Role · family | 1 | 4 | 5 |\n|---|---|---|---|\n| Reviewer · Sonnet | low | high* | xhigh |\n| Reviewer · Opus | low | medium* | high |\n\n| Role | 1 | 4 | 5 |\n|---|---|---|---|\n| Reviewer | Sonnet | Sonnet* | Opus |\n';
    assert.deepEqual(markIn(text, 'reviewer'), { family: 'sonnet', effort: 'high' });
    assert.equal(markIn(text, 'orchestrator'), undefined);
    assert.equal(markIn('no table', 'reviewer'), undefined);
  });
});
