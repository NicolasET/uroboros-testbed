// Runs one unit of the matrix inside its container (docker/Dockerfile) and leaves `out/result.json`. The request comes as
// `out/request.json`; the plugin is mounted at /plugin, read-only; the aliases are pinned by the container's environment.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeProjectsDir, readSubagentMetas } from './claude-session-files.ts';
import { ROOT, SCENARIO_DIR } from './config.ts';
import { HARD_IMPLEMENT } from './implement-hard-eval.ts';
import { implementOnce, ORDER_IMPLEMENT } from './implement-eval.ts';
import { matrixCases } from './matrix-fingerprint.ts';
import { scoreUnit } from './matrix-score.ts';
import type { RanOn, UnitRequest, UnitResult, UnitRun } from './matrix-unit.ts';
import type { RoleProfile } from './model-profile.ts';
import type { OneRun } from './one-run.ts';
import { Oracle } from './oracle.ts';
import { runMode } from './pipeline-run.ts';
import { redact } from './redact.ts';
import { readRefuteLists, refuteOnce } from './refute-eval.ts';
import { PAUSE_REVIEW, reviewOnce, type ReviewSuite } from './review-eval.ts';
import { HARD_REVIEW } from './review-hard-eval.ts';
import { runSizedMode } from './small-eval.ts';
import { HARD_VERIFY } from './verify-hard-eval.ts';
import { PAUSE_VERIFY, verifyOnce } from './verify-eval.ts';
import { assertIsolatedRoot } from './workspace.ts';

const OUT = join(ROOT, 'out');
const PLUGIN = '/plugin';

const named = <C extends { name: string }>(cases: C[], name: string): C => {
  const found = cases.find((c) => c.name === name);
  if (!found) throw new Error(`no case "${name}"`);
  return found;
};

/** The unit through its eval's own single-run function, as `npm run testbed` runs it. */
async function measure({ unit, version, support }: UnitRequest): Promise<{ one: OneRun<unknown>; run: UnitRun }> {
  const base = { claudeCodeVersion: '' };
  const measured: RoleProfile = { ...base, alias: unit.family, modelId: unit.modelId, effort: unit.effort };
  // The session that only dispatches, by its exact id: no pin moves it.
  const session: RoleProfile = { ...base, alias: support.modelId, modelId: support.modelId, effort: support.effort };
  // The same model as a role flag names it, by alias: it follows the pin, so it is the measured release when both are of one family.
  const named_ = (): RoleProfile => ({ ...session, alias: support.family, modelId: support.family === unit.family ? unit.modelId : support.modelId });
  const oracleLog = join(OUT, 'oracle-log.jsonl');
  const oracle = new Oracle(readFileSync(join(SCENARIO_DIR, 'truth.md'), 'utf8'), oracleLog);
  const common = { runDir: OUT, pluginDir: PLUGIN, version };
  switch (unit.mode) {
    case 'review':
    case 'review-hard': {
      const suite: ReviewSuite = unit.mode === 'review' ? PAUSE_REVIEW : HARD_REVIEW;
      const one = await reviewOnce(suite, { ...common, profile: session, reviewer: measured, withoutRefuter: true, oracle }, named(suite.cases(), unit.case), OUT);
      return { one, run: { review: one.run } };
    }
    case 'refute': {
      const one = await refuteOnce({ ...common, profile: session, refuter: measured, oracle }, named(readRefuteLists(), unit.case), OUT);
      return { one, run: { refute: one.run } };
    }
    case 'verify':
    case 'verify-hard': {
      const suite = unit.mode === 'verify' ? PAUSE_VERIFY : HARD_VERIFY;
      const one = await verifyOnce(suite, { ...common, profile: session, verifier: measured, oracle }, named(suite.cases(version), unit.case), OUT);
      return { one, run: { verify: one.run } };
    }
    case 'implement':
    case 'implement-hard': {
      const suite = unit.mode === 'implement' ? ORDER_IMPLEMENT : HARD_IMPLEMENT;
      const one = await implementOnce(suite, { ...common, profile: named_(), session, implementer: measured, oracleLog, firstBuild: true }, named(suite.variants(version), unit.case), OUT);
      return { one, run: { implement: one.run } };
    }
    case 'default':
    case 'medium': {
      const pipeline =
        unit.mode === 'medium'
          ? await runSizedMode('medium', { ...common, profile: named_(), oracleLog, orchestrator: measured })
          : await runMode('default', OUT, PLUGIN, version, named_(), oracle, oracleLog, measured);
      const { costUsd, harnessCostUsd, durationMs, questionsAsked, error, aborted, models } = pipeline;
      const usage = [Object.fromEntries(models.map((m) => [m, {} as never]))];
      return { one: { costUsd, harnessCostUsd, durationMs, questionsAsked, usage, failures: error ? [error] : [], aborted }, run: { pipeline } };
    }
    default:
      throw new Error(`the matrix does not measure the ${unit.mode} mode`);
  }
}

/** What every subagent of the container's sessions ran on. */
function ranOn(): RanOn[] {
  const projects = claudeProjectsDir();
  if (!existsSync(projects)) return [];
  return readdirSync(projects, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('subagents'))
    .flatMap((path) => readSubagentMetas(join(projects, path)))
    .map((m) => ({ agent: m.agentType, model: m.requests.at(-1)?.model ?? m.pickedEffortModel ?? m.model ?? '', effort: m.requests.at(-1)?.effort ?? m.effort }));
}

const request = JSON.parse(readFileSync(join(OUT, 'request.json'), 'utf8')) as UnitRequest;
assertIsolatedRoot();
mkdirSync(OUT, { recursive: true });
const startedAt = new Date().toISOString();
const { one, run } = await measure(request);
const { unit } = request;
const planted = matrixCases(unit.role).find((c) => c.mode === unit.mode && c.case === unit.case)?.planted ?? true;
const result: UnitResult = {
  startedAt,
  score: one.aborted ? undefined : scoreUnit(unit.role, unit.mode, planted, run),
  run,
  costUsd: one.costUsd,
  harnessCostUsd: one.harnessCostUsd,
  durationMs: one.durationMs,
  models: [...new Set(one.usage.flatMap((u) => Object.keys(u)))],
  ranOn: ranOn(),
  failures: one.failures,
  ...(one.aborted ? { aborted: one.aborted } : {}),
};
writeFileSync(join(OUT, 'result.json.tmp'), redact(JSON.stringify(result, null, 1)));
renameSync(join(OUT, 'result.json.tmp'), join(OUT, 'result.json'));
// A session's leftover handles must not keep the container up.
process.exit(0);
