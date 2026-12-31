// One rule of the plugin measured: the same cases with the rule and without it, on one uroboros tag, one model and one
// effort. `npm run rule -- --uroboros ../uroboros --tag v1.21.0` lists the rules that can be measured; with `--rule <name>
// --dry-run` it says what is missing and about what it costs; without `--dry-run` it runs that, stores each run as it ends
// (`results/rules/<rule>/`) and says whether to keep the rule or delete it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RESULTS_DIR } from './config.ts';
import { estimate } from './matrix-cost.ts';
import { fingerprints, type Setting } from './matrix-fingerprint.ts';
import { exportPlugin, installedSdk, launch, resolveToday } from './matrix-launch.ts';
import { MatrixStore } from './matrix-store.ts';
import type { MatrixConfig } from './matrix-unit.ts';
import { readModels } from './models-file.ts';
import { parseRuleArgs } from './rule-args.ts';
import { compareRule, planRule, renderRule, runsOf, SIDES, summaryFile, VERDICT, type RuleInput, type Side } from './rule-compare.ts';
import { roleMark } from './rule-mark.ts';
import { casesOfRule, readRules, ruleWords, withoutRule } from './rule-spec.ts';

const args = parseRuleArgs(process.argv.slice(2));
const models = readModels();
const rules = readRules();
const matrix = new MatrixStore();
const plugin = await exportPlugin(args.uroboros, args.tag);
const firstRuns = args.runs ?? models.matrix.runs;

if (!args.rule) {
  console.log(`The rules of grid/rules.json on uroboros ${plugin.version}, and what a first look at each costs with nothing stored (${firstRuns} runs per case on each side):`);
  for (const rule of rules) {
    const on = roleMark(plugin.dir, rule.role);
    try {
      const words = ruleWords(plugin.dir, rule);
      const units = rule.cases.flatMap(() => Array.from({ length: firstRuns * SIDES.length }, () => ({ role: rule.role, family: on.family, effort: on.effort }) as never));
      console.log(`  ${rule.name} — ${rule.role}, ${words} words, ${rule.cases.length} cases, about $${estimate(units, matrix.all()).usd.toFixed(0)}: ${rule.why}`);
    } catch (e) {
      console.log(`  ${rule.name} — not on this version: ${(e as Error).message}`);
    }
  }
  process.exit(0);
}

const rule = rules.find((r) => r.name === args.rule);
if (!rule) throw new Error(`no rule "${args.rule}" in grid/rules.json (one of ${rules.map((r) => r.name).join(', ')})`);
const cut = withoutRule(plugin.dir, rule);
const today = await resolveToday(models.matrix.families);
const { family, effort } = args.on ?? roleMark(plugin.dir, rule.role);
const config: MatrixConfig = { role: rule.role, family, modelId: today[family]!, effort };
const sdkVersion = installedSdk();
const pluginDir: Record<Side, string> = { with: plugin.dir, without: cut.dir };
const fingerprintOf = (side: Side) => fingerprints({ pluginDir: pluginDir[side], version: plugin.version, support: models.support, sdkVersion } satisfies Setting);
const fingerprint = { with: fingerprintOf('with'), without: fingerprintOf('without') };
const dir = join(RESULTS_DIR, 'rules', rule.name);
const store = new MatrixStore(dir);
const cases = casesOfRule(rule);
const input = (runs = firstRuns): RuleInput => ({ config, cases, fingerprint, stored: [...store.all(), ...matrix.all()], runs });

const cost = (runs?: number): string => {
  const { units } = planRule(input(runs));
  const { usd, hours } = estimate(units, matrix.all());
  return `${units.length} run(s), about $${usd.toFixed(0)} at list prices and ${(hours / args.parallel).toFixed(1)} h with ${args.parallel} at a time`;
};

function sum(): void {
  const comparison = compareRule(input(), args.margin / 100);
  if (comparison.verdict === 'unfinished') return;
  // Cut short, one case has more runs than another and the verdict can still turn: it is said, never written down.
  const missing = planRule(input()).units.length;
  console.log(`${missing ? `PROVISIONAL, ${missing} run(s) missing — ` : ''}${VERDICT[comparison.verdict]}: ${comparison.says}.`);
  if (comparison.verdict === 'undecided' && !comparison.toWeigh) {
    console.log(comparison.toSettle
      ? `If both sides go on alike, ${comparison.toSettle} runs per case would show that it adds ${args.margin} points at most (--runs ${comparison.toSettle}): ${cost(comparison.toSettle)}.`
      : `No reasonable number of runs would show that it adds ${args.margin} points at most: a case that depends more on the rule would.`);
  }
  if (args.dryRun || missing) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, summaryFile(plugin.version, config, args.margin / 100)), renderRule({ name: rule!.name, why: rule!.why, words: cut.words, uroboros: plugin.version, config, cases, runs: { with: runsOf('with', input()), without: runsOf('without', input()) }, comparison, margin: args.margin / 100 }));
}

console.log(`${rule.name} (${cut.words} words) · uroboros ${plugin.version} · ${config.role} on ${config.modelId} at ${config.effort} · SDK ${sdkVersion}`);
if (cut.named.length) console.log(`still named in ${cut.named.join(', ')}: a mention without the rule may still say part of it`);
const plan = planRule(input());
console.log(`${cost()}; ${plan.reused.with} with the rule and ${plan.reused.without} without it reused`);
if (args.dryRun) sum();
else {
  if (plan.units.length) {
    await launch({
      units: plan.units,
      parallel: args.parallel,
      ...(args.budget ? { budget: args.budget } : {}),
      version: plugin.version,
      models,
      today,
      costs: matrix.all(),
      pluginDir: (unit) => pluginDir[unit.purpose === 'without' ? 'without' : 'with'],
      runsIn: `rule-${rule.name}-${plugin.version}`,
      store: (unit, result) => store.add(unit, { ...result, fingerprint: fingerprint[unit.purpose === 'without' ? 'without' : 'with'](unit, unit), uroboros: plugin.version, sdkVersion }),
    });
  }
  sum();
}
