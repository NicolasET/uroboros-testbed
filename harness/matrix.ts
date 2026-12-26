// The model matrix: every role on every model and effort of `grid/models.json`, five runs per case, several at a time.
// `npm run matrix -- --uroboros ../uroboros --tag v1.20.0 --dry-run` says what is missing and why; without `--dry-run`
// it runs that and nothing else, one container per session, and stores each run as it ends (`results/matrix/`).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT, RUNS_DIR } from './config.ts';
import { execOrThrow } from './exec.ts';
import { parseMatrixArgs, type MatrixArgs } from './matrix-args.ts';
import { estimate } from './matrix-cost.ts';
import { fingerprints, matrixCases, type Setting } from './matrix-fingerprint.ts';
import { drawCore, planMatrix, type MatrixCore, type MatrixPlan, type PlanInput } from './matrix-plan.ts';
import { renderMatrix } from './matrix-report.ts';
import { runPool } from './matrix-pool.ts';
import { MATRIX_DIR, MatrixStore } from './matrix-store.ts';
import { caseKey, configKey, MATRIX_MODES, unitId, type MatrixConfig, type MatrixUnit } from './matrix-unit.ts';
import { resolveModelId } from './model-profile.ts';
import { readModels, type ModelsFile } from './models-file.ts';
import { VARIANT_ROLES } from './role-variant.ts';
import { checkImage, containerName, docker, IMAGE, LABEL, pinsFor, runInContainer, TOKEN } from './unit-container.ts';

const MATRIX_RUNS = join(RUNS_DIR, 'matrix');
const CORE_FILE = join(ROOT, 'grid', 'core.json');
/** How often a pool under the account's limit asks whether it has passed. */
const LIMIT_CHECK_MS = 15 * 60 * 1000;
/** The same for one family's own limit, while the other families go on: its week seldom ends within the hour. */
const FAMILY_CHECK_MS = 60 * 60 * 1000;

/** The plugin exactly as tagged, exported from the checkout: what is being edited there never reaches a run. */
async function exportPlugin(checkout: string, tag: string): Promise<{ dir: string; version: string }> {
  const commit = await execOrThrow('git', ['rev-list', '-n', '1', `refs/tags/${tag}`], checkout);
  const dir = join(MATRIX_RUNS, 'plugins', `${tag}-${commit.slice(0, 10)}`);
  if (!existsSync(join(dir, '.claude-plugin'))) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    await execOrThrow('git', ['-c', 'core.autocrlf=false', 'archive', '--format=tar', '-o', join(dir, 'plugin.tar'), commit], checkout);
    await execOrThrow('tar', ['-xf', 'plugin.tar'], dir);
    rmSync(join(dir, 'plugin.tar'));
  }
  const { version } = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8')) as { version: string };
  if (`v${version}` !== tag) throw new Error(`${tag} holds uroboros ${version}: a matrix is measured on a release tag`);
  return { dir, version };
}

/** The exact release each family's alias stands for today. */
async function resolveToday(families: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(await Promise.all(families.map(async (f) => [f, (await resolveModelId(f)).replace(/\[.*\]$/, '')] as const)));
}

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
  const sdkVersion = (JSON.parse(readFileSync(join(ROOT, 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'package.json'), 'utf8')) as { version: string }).version;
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
  if (!process.env[TOKEN]) throw new Error(`set ${TOKEN} in this terminal first (claude setup-token makes one)`);

  const left = (await docker(['ps', '-aq', '--filter', `label=${LABEL}`])).log.trim();
  if (left) throw new Error(`containers of another matrix are there (${left.split(/\s+/).length}): wait for it, or remove them with docker rm -f`);
  console.log('building the image…');
  const build = await docker(['build', '-q', '-t', IMAGE, '-f', 'docker/Dockerfile', '.'], undefined, ROOT);
  if (build.code !== 0) throw new Error(`docker build failed:\n${build.log.slice(-3000)}`);
  await checkImage();

  const before = store.all().map((c) => ({ ...c, runs: [...c.runs] }));
  const expected = (unit: MatrixUnit): number => estimate([unit], before).usd;
  let stopping = false;
  const running = new Set<string>();
  process.on('SIGINT', () => {
    if (stopping) process.exit(130);
    stopping = true;
    console.log(`stopping: ${running.size} run(s) cut, everything finished is stored`);
    if (running.size) void docker(['rm', '-f', ...running]);
  });
  const report = await runPool({
    units: plan.units,
    parallel: args.parallel,
    run: async (unit) => {
      const name = containerName(unit);
      running.add(name);
      try {
        const outDir = join(MATRIX_RUNS, args.store ? `trial-${basename(args.store)}` : plugin.version, unitId(unit));
        return await runInContainer({ unit, version: plugin.version, support: models.support }, { pluginDir: plugin.dir, outDir, pins: pinsFor(unit, models, today) });
      } finally {
        running.delete(name);
      }
    },
    store: (unit, result) => store.add(unit, { ...result, fingerprint: fingerprint(unit, unit), uroboros: plugin.version, sdkVersion }),
    uses: (unit) => [unit.family, models.support.family],
    probeEveryMs: FAMILY_CHECK_MS,
    ...(args.budget ? { budget: { usd: args.budget, expected: (unit) => expected(unit) } } : {}),
    wait: () => new Promise((done) => setTimeout(done, stopping ? 0 : LIMIT_CHECK_MS)),
    log: (line) => console.log(`${new Date().toISOString().slice(11, 19)} ${line}`),
    stopping: () => stopping,
  });
  for (const { unit, note } of report.failed) console.log(`gave up on ${unitId(unit)}: ${note}`);
  console.log(`${report.done} run(s) stored${report.stopped ? `; stopped: ${report.stopped}` : ''}${report.budgetSpent !== undefined ? `; the budget of $${args.budget} is spent ($${report.budgetSpent.toFixed(0)}): the same command goes on` : ''}`);
  writeFileSync(join(args.store ?? MATRIX_DIR, 'summary.md'), renderMatrix(store.all()));
  const after = planMatrix(input());
  console.log(describePlan(after, estimate(after.units, store.all()), args.parallel));
  if (report.failed.length || report.stopped) process.exitCode = 1;
}

await main();
