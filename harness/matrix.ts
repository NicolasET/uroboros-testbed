// The model matrix: every role on every model and effort of `grid/models.json`, five runs per case, several at a time.
// `npm run matrix -- --uroboros ../uroboros --tag v1.20.0 --dry-run` says what is missing and why; without `--dry-run`
// it runs that and nothing else, one container per session, and stores each run as it ends (`results/matrix/`).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT } from './config.ts';
import { parseMatrixArgs, type MatrixArgs } from './matrix-args.ts';
import { estimate } from './matrix-cost.ts';
import { fingerprints, matrixCases, type Setting } from './matrix-fingerprint.ts';
import { exportPlugin, installedSdk, launch, resolveToday } from './matrix-launch.ts';
import { drawCore, planMatrix, type MatrixCore, type MatrixPlan, type PlanInput } from './matrix-plan.ts';
import { renderMatrix } from './matrix-report.ts';
import { MATRIX_DIR, MatrixStore } from './matrix-store.ts';
import { caseKey, MATRIX_MODES, type MatrixConfig } from './matrix-unit.ts';
import { readModels, type ModelsFile } from './models-file.ts';
import { VARIANT_ROLES } from './role-variant.ts';

const CORE_FILE = join(ROOT, 'grid', 'core.json');

function configsOf(models: ModelsFile, today: Record<string, string>, args: MatrixArgs): MatrixConfig[] {
  const all = VARIANT_ROLES.flatMap((role) =>
    models.matrix.families.flatMap((family) =>
      models.matrix.efforts.filter((e) => models.families[family]!.efforts.includes(e)).map((effort) => ({ role, family, modelId: today[family]!, effort })),
    ),
  );
  const wanted = args.configs;
  return wanted ? all.filter((c) => wanted.some((w) => w.role === c.role && w.family === c.family && w.effort === c.effort)) : all;
}

const rate = ({ hits, total }: { hits: number; total: number }): string => (total ? `${hits}/${total}` : 'nothing yet');

export function describePlan(plan: MatrixPlan, cost: { usd: number; hours: number }, parallel: number): string {
  const lines = [`${plan.units.length} run(s) to do, ${plan.reused} reused`];
  const byRole = new Map<string, number>();
  for (const u of plan.units) {
    const key = u.purpose === 'control' ? `${u.role}: control on ${u.modelId} ${u.effort}` : `${u.role}: ${u.modelId}`;
    byRole.set(key, (byRole.get(key) ?? 0) + 1);
  }
  for (const [key, n] of [...byRole].sort()) lines.push(`  ${key} — ${n}`);
  if (plan.outdated.length) lines.push(`measured before on a case that has changed since: ${plan.outdated.join(', ')}`);
  for (const c of plan.controls) {
    const on = `${c.role} control (${c.config.modelId} ${c.config.effort}): before ${rate(c.before)}, now ${rate(c.now)}`;
    if (c.state === 'holds') lines.push(`${on} — what was stored still holds`);
    if (c.state === 'pending') lines.push(`${on} — pending`);
    if (c.state === 'moved') lines.push(`${on} — MOVED: what was stored for the ${c.role} does not compare with today's runs. Measure it again: --remeasure ${c.role}`);
  }
  if (plan.units.length) lines.push(`about $${cost.usd.toFixed(0)} at list prices and ${(cost.hours / parallel).toFixed(1)} h with ${parallel} at a time (${cost.hours.toFixed(0)} h one by one)`);
  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = parseMatrixArgs(process.argv.slice(2));
  const models = readModels();
  const plugin = await exportPlugin(args.uroboros, args.tag);
  const today = await resolveToday(models.matrix.families);
  const sdkVersion = installedSdk();
  const setting: Setting = { pluginDir: plugin.dir, version: plugin.version, support: models.support, sdkVersion };
  const fingerprint = fingerprints(setting);
  const store = new MatrixStore(args.store ?? MATRIX_DIR);
  const configs = configsOf(models, today, args);
  const wantedCases = args.cases;
  const casesOf = (role: MatrixConfig['role']) => matrixCases(role).filter((c) => MATRIX_MODES[role].includes(c.mode) && (!wantedCases || wantedCases.includes(caseKey(c))));
  const runs = args.runs ?? models.matrix.runs;
  // A trial measures what it is told, whatever the core says.
  const core = !args.store && existsSync(CORE_FILE) ? (JSON.parse(readFileSync(CORE_FILE, 'utf8')) as MatrixCore) : undefined;
  console.log(`uroboros ${plugin.version} · ${models.matrix.families.map((f) => `${f} = ${today[f]}`).join(' · ')} · support ${models.support.modelId} at ${models.support.effort} · SDK ${sdkVersion}`);

  if (args.core) {
    writeFileSync(CORE_FILE, `${JSON.stringify(drawCore(configs, { casesOf, fingerprint, stored: store.all(), runs }), null, 2)}\n`);
    console.log(`wrote ${CORE_FILE}`);
    return;
  }

  const input = (): PlanInput => ({ configs, casesOf, fingerprint, stored: store.all(), core, runs, full: args.full, remeasure: args.remeasure });
  const plan = planMatrix(input());
  console.log(describePlan(plan, estimate(plan.units, store.all()), args.parallel));
  if (args.dryRun || !plan.units.length) return;

  await launch({
    units: plan.units,
    parallel: args.parallel,
    ...(args.budget ? { budget: args.budget } : {}),
    version: plugin.version,
    models,
    today,
    costs: store.all(),
    pluginDir: () => plugin.dir,
    runsIn: args.store ? `trial-${basename(args.store)}` : plugin.version,
    store: (unit, result) => store.add(unit, { ...result, fingerprint: fingerprint(unit, unit), uroboros: plugin.version, sdkVersion }),
  });
  writeFileSync(join(args.store ?? MATRIX_DIR, 'summary.md'), renderMatrix(store.all()));
  const after = planMatrix(input());
  console.log(describePlan(after, estimate(after.units, store.all()), args.parallel));
}

await main();
