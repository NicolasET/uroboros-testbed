// What every pool of containers needs around its plan, whatever the plan measures: the plugin exported from its tag, the
// releases today's aliases stand for, the image, and the pool itself with Ctrl-C and a budget. `matrix.ts` and `rule.ts`
// decide what runs and where it is stored.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, RUNS_DIR } from './config.ts';
import { execOrThrow } from './exec.ts';
import { estimate } from './matrix-cost.ts';
import { runPool, type PoolReport } from './matrix-pool.ts';
import type { StoredConfig } from './matrix-store.ts';
import { unitId, type MatrixUnit, type UnitResult } from './matrix-unit.ts';
import { resolveModelId } from './model-profile.ts';
import type { ModelsFile } from './models-file.ts';
import { checkImage, containerName, docker, IMAGE, LABEL, pinsFor, runInContainer, TOKEN } from './unit-container.ts';

export const MATRIX_RUNS = join(RUNS_DIR, 'matrix');
/** How often a pool under the account's limit asks whether it has passed. */
const LIMIT_CHECK_MS = 15 * 60 * 1000;
/** The same for one family's own limit, while the other families go on: its week seldom ends within the hour. */
const FAMILY_CHECK_MS = 60 * 60 * 1000;

/** The plugin exactly as tagged, exported from the checkout: what is being edited there never reaches a run. */
export async function exportPlugin(checkout: string, tag: string): Promise<{ dir: string; version: string }> {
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
  if (`v${version}` !== tag) throw new Error(`${tag} holds uroboros ${version}: only a release tag is measured`);
  return { dir, version };
}

/** The exact release each family's alias stands for today. */
export async function resolveToday(families: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(await Promise.all(families.map(async (f) => [f, (await resolveModelId(f)).replace(/\[.*\]$/, '')] as const)));
}

export const installedSdk = (): string =>
  (JSON.parse(readFileSync(join(ROOT, 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'package.json'), 'utf8')) as { version: string }).version;

export interface LaunchInput {
  units: MatrixUnit[];
  parallel: number;
  /** List dollars after which nothing new starts. */
  budget?: number;
  /** The measured uroboros version. */
  version: string;
  models: ModelsFile;
  today: Record<string, string>;
  /** Runs measured before: what the budget expects a running unit to cost. */
  costs: StoredConfig[];
  pluginDir(unit: MatrixUnit): string;
  /** The folder of `runs/matrix/` the units leave their transcripts in. */
  runsIn: string;
  store(unit: MatrixUnit, result: UnitResult): void;
}

/** Builds the image and runs the units, several at a time; every finished one is stored as it ends. */
export async function launch(input: LaunchInput): Promise<PoolReport> {
  if (!process.env[TOKEN]) throw new Error(`set ${TOKEN} in this terminal first (claude setup-token makes one)`);
  const left = (await docker(['ps', '-aq', '--filter', `label=${LABEL}`])).log.trim();
  if (left) throw new Error(`containers of another matrix are there (${left.split(/\s+/).length}): wait for it, or remove them with docker rm -f`);
  console.log('building the image…');
  const build = await docker(['build', '-q', '-t', IMAGE, '-f', 'docker/Dockerfile', '.'], undefined, ROOT);
  if (build.code !== 0) throw new Error(`docker build failed:\n${build.log.slice(-3000)}`);
  await checkImage();

  const { models, today, budget } = input;
  const before = input.costs.map((c) => ({ ...c, runs: [...c.runs] }));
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
    units: input.units,
    parallel: input.parallel,
    run: async (unit) => {
      const name = containerName(unit);
      running.add(name);
      try {
        const outDir = join(MATRIX_RUNS, input.runsIn, unitId(unit));
        return await runInContainer({ unit, version: input.version, support: models.support }, { pluginDir: input.pluginDir(unit), outDir, pins: pinsFor(unit, models, today) });
      } finally {
        running.delete(name);
      }
    },
    store: input.store,
    uses: (unit) => [unit.family, models.support.family],
    probeEveryMs: FAMILY_CHECK_MS,
    ...(budget ? { budget: { usd: budget, expected } } : {}),
    wait: () => new Promise((done) => setTimeout(done, stopping ? 0 : LIMIT_CHECK_MS)),
    log: (line) => console.log(`${new Date().toISOString().slice(11, 19)} ${line}`),
    stopping: () => stopping,
  });
  for (const { unit, note } of report.failed) console.log(`gave up on ${unitId(unit)}: ${note}`);
  console.log(`${report.done} run(s) stored${report.stopped ? `; stopped: ${report.stopped}` : ''}${report.budgetSpent !== undefined ? `; the budget of $${budget} is spent ($${report.budgetSpent.toFixed(0)}): the same command goes on` : ''}`);
  if (report.failed.length || report.stopped) process.exitCode = 1;
  return report;
}
