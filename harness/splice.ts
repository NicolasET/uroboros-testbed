// `npm run splice -- <result dir> --pilot <run dir> --why "<reason>" [--run <n>] [--dry-run]`: grafts a pilot's runs
// (`--cases`, kept in `<run dir>/pilot-result/`) into the stored result of the same uroboros version — the root result,
// or the variant the pilot ran — without editing it by hand. A reviewer or verifier pilot replaces every run of each case
// it ran; an implement pilot replaces run `--run <n>` of its variant. The mode's totals and end-to-end checks are
// recomputed (`harness/splice-mode.ts`), the mode records what was replaced, from where and why (`replaced`), and
// `metrics.json`, `summary.md` and the oracle log are written back. `--dry-run` writes nothing.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { ROOT, RUNS_DIR } from './config.ts';
import { previousModes, renderSummary } from './report.ts';
import { storedRunDir } from './rescore-locate.ts';
import type { RunResult } from './results.ts';
import { variantName } from './role-variant.ts';
import { runUsage } from './run-usage.ts';
import { parseSpliceArgs } from './splice-args.ts';
import { modeChecks } from './splice-checks.ts';
import { splicableMode } from './splice-guard.ts';
import { spliceMode } from './splice-mode.ts';
import { appendPilotExchanges } from './splice-oracle-log.ts';

const readRun = (path: string): RunResult => JSON.parse(readFileSync(path, 'utf8')) as RunResult;

function main(): void {
  const args = parseSpliceArgs(process.argv.slice(2));
  const pilotResult = join(args.pilotRunDir, 'pilot-result');
  const pilot = readRun(join(pilotResult, 'metrics.json'));
  const metricsPath = pilot.variant ? join(args.resultDir, 'variants', variantName(pilot.variant), 'metrics.json') : join(args.resultDir, 'metrics.json');
  const stored = readRun(metricsPath);
  const modes = splicableMode(stored, pilot);
  const storedRuns = storedRunDir(RUNS_DIR, stored.label, modes.stored.mode, modes.stored.startedAt);
  const from = relative(ROOT, args.pilotRunDir).split('\\').join('/');
  const { result, replaced } = spliceMode({
    stored: modes.stored,
    pilot: modes.pilot,
    target: args.target,
    usage: (source, name) => runUsage(join(source === 'stored' ? storedRuns : args.pilotRunDir, modes.stored.mode, name)),
    checks: (m) => modeChecks(m, stored.uroboros.version),
    provenance: { from, why: args.why, at: new Date().toISOString() },
  });
  const next: RunResult = { ...stored, modes: stored.modes.map((m) => (m === modes.stored ? result : m)) };
  console.log(`${metricsPath}: ${result.mode} — replaced ${replaced.join(', ')} (stored in ${storedRuns}) with ${from}; e2e ${modes.stored.e2e.pass ? 'pass' : 'FAIL'} → ${result.e2e.pass ? 'pass' : 'FAIL'}; cost ${modes.stored.costUsd.toFixed(2)} → ${result.costUsd.toFixed(2)}`);
  if (args.dryRun) return;
  writeFileSync(metricsPath, JSON.stringify(next, null, 2) + '\n');
  writeFileSync(join(dirname(metricsPath), 'summary.md'), renderSummary(next, previousModes(next)));
  const added = appendPilotExchanges(join(pilotResult, 'oracle-log.jsonl'), join(dirname(metricsPath), 'oracle-log.jsonl'), result.mode);
  if (added) console.log(`oracle log: ${added} exchange(s) of the pilot added`);
}

main();
