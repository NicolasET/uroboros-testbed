// `npm run rescore -- <result dir> --uroboros <plugin dir> [--dry-run]`: scores a stored result again with today's
// reader and eval versions, without measuring anything again. It reads the transcripts of the runs that measured each
// reviewer and verifier eval mode of `<result dir>/metrics.json` and of every variant beside it, and writes each
// `metrics.json` and `summary.md` back. A model is asked only about a report today's reader finds and the stored result
// did not: the judge, and the refuter when none ran on it, in the run's own kept workspace and only once its dispatch
// is shown to be the live one. `--dry-run` writes nothing and asks no model: it lists what a rescore would ask.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RUNS_DIR, SCENARIO_DIR } from './config.ts';
import { execOrThrow } from './exec.ts';
import { Oracle } from './oracle.ts';
import { rebuiltInput, replayRefuter, type ReplayContext } from './refuter-replay.ts';
import { previousModes, renderSummary } from './report.ts';
import { rescoreResult, storedRoles, type RescoreDeps } from './rescore-result.ts';
import { storedRunDir } from './rescore-locate.ts';
import type { FirstReading } from './rescore-review.ts';
import type { RunResult } from './results.ts';
import { judgeCatch } from './review-judge.ts';
import { assertIsolatedRoot } from './workspace.ts';

interface RescoreArgs {
  resultDir: string;
  pluginDir: string;
  dryRun: boolean;
}

function parseRescoreArgs(argv: string[]): RescoreArgs {
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const pluginDir = value('--uroboros');
  const resultDir = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--uroboros');
  if (!resultDir || !pluginDir) throw new Error('usage: npm run rescore -- <result dir> --uroboros <plugin dir> [--dry-run]');
  return { resultDir: resolve(resultDir), pluginDir: resolve(pluginDir), dryRun: argv.includes('--dry-run') };
}

/** The result's own metrics.json and every variant's beside it. */
function metricsFiles(resultDir: string): string[] {
  const variants = join(resultDir, 'variants');
  const nested = existsSync(variants) ? readdirSync(variants).map((v) => join(variants, v, 'metrics.json')) : [];
  return [join(resultDir, 'metrics.json'), ...nested].filter(existsSync);
}

/** The plugin a refuter would run from must be the commit the result measured, with nothing uncommitted. */
async function assertSamePlugin(pluginDir: string, run: RunResult): Promise<void> {
  const head = (await execOrThrow('git', ['rev-parse', 'HEAD'], pluginDir)).trim();
  const dirty = (await execOrThrow('git', ['status', '--porcelain'], pluginDir)).trim();
  if (head !== run.uroboros.commit || dirty || run.uroboros.dirty) throw new Error(`${pluginDir} is not uroboros ${run.label} as measured (${run.uroboros.commit}, clean)`);
}

function depsFor(run: RunResult, args: RescoreArgs): RescoreDeps {
  const roles = storedRoles(run);
  return {
    runDirOf: (mode) => storedRunDir(RUNS_DIR, run.label, mode.mode, mode.startedAt),
    firstReading: (mode, runDir, suite): FirstReading => {
      const ctx: ReplayContext = {
        mode: mode.mode,
        version: run.uroboros.version,
        pluginDir: args.pluginDir,
        feature: suite.feature(run.uroboros.version),
        ...roles,
        oracle: new Oracle(readFileSync(join(SCENARIO_DIR, 'truth.md'), 'utf8'), join(runDir, 'oracle-log.jsonl')),
      };
      if (!args.dryRun) {
        return {
          judge: (defect, report) => {
            console.log(`[${mode.mode}] judging a report read for the first time`);
            return judgeCatch(defect, report);
          },
          refute: (runPath, items, stored) => {
            console.log(`[${mode.mode}] refuter on ${items.length} item(s) of ${runPath}`);
            return replayRefuter(runPath, items, ctx, stored);
          },
        };
      }
      return {
        judge: async () => {
          console.log(`[${mode.mode}] would judge a report read for the first time`);
          return { caught: false, evidence: '(dry run)', ids: [], costUsd: 0 };
        },
        refute: async (runPath, items, stored) => {
          const input = await rebuiltInput(join(runPath, 'transcript.jsonl'), ctx, stored);
          console.log(`[${mode.mode}] would run the refuter on ${items.length} item(s) in ${input.workspace}: its step B prompt matches the stored one`);
          return { costUsd: 0, durationMs: 0, modelUsage: {}, touched: false };
        },
      };
    },
  };
}

async function main(): Promise<void> {
  const args = parseRescoreArgs(process.argv.slice(2));
  assertIsolatedRoot();
  for (const path of metricsFiles(args.resultDir)) {
    const stored = JSON.parse(readFileSync(path, 'utf8')) as RunResult;
    await assertSamePlugin(args.pluginDir, stored);
    const { run, changes } = await rescoreResult(stored, depsFor(stored, args));
    for (const c of changes) {
      console.log(`${path}: ${c.mode} v${c.version.from} → v${c.version.to} (${c.runDir}); changed: ${c.changed.join(', ') || 'nothing'}`);
    }
    if (args.dryRun || !changes.length) continue;
    writeFileSync(path, JSON.stringify(run, null, 2) + '\n');
    writeFileSync(join(path, '..', 'summary.md'), renderSummary(run, previousModes(run)));
  }
}

await main();
