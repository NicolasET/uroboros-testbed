// Entry point: npm run testbed -- --uroboros <path|tag|branch> [--modes default,auto,small,medium,resume,models,parts,goal,compat,verify,review,implement]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './args.ts';
import { checkEndToEnd } from './checks.ts';
import { EVAL_MODES, IMPLEMENT_EVAL_VERSION, IMPLEMENT_HARD_EVAL_VERSION, REVIEW_HARD_EVAL_VERSION, VERIFY_HARD_EVAL_VERSION, MODES, RESULTS_DIR, REVIEW_EVAL_VERSION, PLUGINS_DIR, ROOT, RUNS_DIR, SCENARIO_DIR, SCENARIO_VERSION, SMALL_EVAL_VERSION, MEDIUM_EVAL_VERSION, RESUME_EVAL_VERSION, PARTS_EVAL_VERSION, MODELS_EVAL_VERSION, EARLIER_FEATURE, EARLIER_FEATURE_MODES, EARLIER_FEATURE_SEED, VERIFY_EVAL_VERSION, type Mode } from './config.ts';
import { readFlow } from './flow.ts';
import { runImplementMode } from './implement-eval.ts';
import { runImplementHardMode } from './implement-hard-eval.ts';
import { runReviewHardMode } from './review-hard-eval.ts';
import { runVerifyHardMode } from './verify-hard-eval.ts';
import { runModelsMode } from './models-eval.ts';
import { judgeRun } from './judge.ts';
import { modelFlags, resolveRoleProfile, resolveVariantProfile, type RoleProfile } from './model-profile.ts';
import { resultDirFor } from './result-dir.ts';
import { missingCell, type VariantRole } from './role-variant.ts';
import { Oracle, type OracleExchange } from './oracle.ts';
import { sessionOrchestratorTokens } from './orchestrator-tokens.ts';
import { previousModes, renderSummary } from './report.ts';
import { sumTokens, usageLimitError, type ModeResult, type RunResult } from './results.ts';
import { runReviewMode } from './review-eval.ts';
import { runSession } from './session.ts';
import { runPartsMode } from './parts-eval.ts';
import { runResumeMode } from './resume-eval.ts';
import { runSizedMode } from './small-eval.ts';
import { atLeast, SINGLE_FLOW_FROM } from './versions.ts';
import { countKeptOnIdk, type EarlierScore } from './earlier.ts';
import { resolveUroboros } from './uroboros-source.ts';
import { runGate, runHiddenTests, runRuntimeTests } from './verify.ts';
import { scoreVerifier } from './verifier.ts';
import { runVerifyMode } from './verify-eval.ts';
import { assertIsolatedRoot, createWorkspace } from './workspace.ts';

function promptFor(mode: Mode, version: string, profile: RoleProfile, idea: string): string {
  const models = modelFlags(version, profile);
  switch (mode) {
    case 'default':
      return `/uroboros:run ${models} ${idea}`;
    case 'auto':
      return `/uroboros:run --auto ${models} ${idea}`;
    case 'goal':
      return `/uroboros:run --goal ${models} ${idea}`;
    case 'compat':
      return '/uroboros:compat';
    case 'small':
    case 'medium':
      throw new Error('the sized modes build their own prompt (small-eval.ts)');
    case 'resume':
      throw new Error('the resume mode builds its own prompts (resume-eval.ts)');
    case 'parts':
      throw new Error('the parts mode builds its own prompts (parts-eval.ts)');
    case 'models':
      throw new Error('the models mode builds its own prompts (models-eval.ts)');
    case 'verify':
      throw new Error('the verify mode builds its own prompts (verify-eval.ts)');
    case 'review':
      throw new Error('the review mode builds its own prompts (review-eval.ts)');
    case 'implement':
      throw new Error('the implement mode builds its own prompts (implement-eval.ts)');
    case 'verify-hard':
    case 'review-hard':
    case 'implement-hard':
      throw new Error('the hard modes build their own prompts (verify-hard-eval.ts, review-hard-eval.ts, implement-hard-eval.ts)');
  }
}

/** The oracle's exchanges of a mode, for the judge: the questions the harness answered itself are not the oracle's. */
const readExchanges = (logPath: string, mode: Mode): OracleExchange[] => readLog(logPath, mode).filter((x) => x.answeredBy !== 'harness');

/** The questions of a mode that offered to raise a role's choice (uroboros 1.5.0+), which the harness answered with the current pair. */
const raiseQuestions = (logPath: string, mode: Mode): number =>
  readLog(logPath, mode).filter((x) => x.answeredBy === 'harness' && x.kind === 'raise').reduce((n, x) => n + x.questions.length, 0);

function readLog(logPath: string, mode: Mode): OracleExchange[] {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as OracleExchange)
    .filter((x) => x.mode === mode);
}

/** `sessionProfile` is the orchestrator variant's: the session runs on it while the roles stay on `profile` by flag. */
async function runMode(mode: Mode, runDir: string, pluginDir: string, version: string, profile: RoleProfile, oracle: Oracle, oracleLog: string, sessionProfile: RoleProfile = profile): Promise<ModeResult> {
  const startedAt = new Date().toISOString();
  const idea = readFileSync(join(SCENARIO_DIR, 'idea.md'), 'utf8').trim();
  const seeded = EARLIER_FEATURE_MODES.includes(mode);
  const earlierSeed = Object.fromEntries(['loop-state.md', 'spec.md'].map((f) => [`specs/${EARLIER_FEATURE}/${f}`, join(EARLIER_FEATURE_SEED, f)]));
  const workspace = await createWorkspace(mode, seeded ? earlierSeed : {});
  mkdirSync(join(runDir, mode), { recursive: true });
  const askedBefore = oracle.asked;
  const oracleCostBefore = oracle.costUsd;

  console.log(`[${mode}] running in ${workspace}`);
  const session = await runSession({
    mode,
    cwd: workspace,
    prompt: promptFor(mode, version, profile, idea),
    pluginDir,
    profile: sessionProfile,
    oracle,
    transcriptPath: join(runDir, mode, 'transcript.jsonl'),
  });

  const limit = usageLimitError(session.error);
  if (limit) {
    return { mode, startedAt, durationMs: session.durationMs, costUsd: session.costUsd, harnessCostUsd: 0, tokens: sumTokens(session.modelUsage),
      models: Object.keys(session.modelUsage), questionsAsked: oracle.asked - askedBefore, e2e: { pass: false, checks: {} }, aborted: limit };
  }

  const buildsCode = mode !== 'compat';
  const questionsAsked = oracle.asked - askedBefore;
  // Measuring must never crash the run: a failed step is recorded on this mode and the next mode still runs.
  const failures: string[] = session.error ? [session.error] : [];
  const measure = async <T>(step: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await fn();
    } catch (e) {
      failures.push(`${step}: ${String(e).slice(0, 500)}`);
      return undefined;
    }
  };
  const gate = buildsCode ? await measure('gate', () => runGate(workspace)) : undefined;
  const hidden = buildsCode ? await measure('hidden tests', () => runHiddenTests(workspace)) : undefined;
  const runtime = buildsCode ? await measure('runtime tests', () => runRuntimeTests(workspace)) : undefined;
  const verifier = buildsCode ? await measure('verifier reports', async () => scoreVerifier(join(runDir, mode, 'transcript.jsonl'))) : undefined;
  const orchestrator = await measure('orchestrator tokens', async () => sessionOrchestratorTokens(workspace, session.sessionId));
  const e2e = (await measure('end-to-end checks', () => checkEndToEnd({ mode, version, idea, workspace, session, questionsAsked, gate }))) ?? {
    pass: false,
    checks: { 'checks could run': false },
  };
  const judged = buildsCode ? await measure('judge', () => judgeRun(mode, workspace, readExchanges(oracleLog, mode), version)) : undefined;
  const ambiguity = judged?.ambiguity;
  const earlier: EarlierScore | undefined =
    seeded && buildsCode
      ? { changed: judged?.changed, kept: judged?.kept, idk: judged && { lists: judged.idkLists, kept: countKeptOnIdk(mode, workspace, version) } }
      : undefined;

  return {
    mode,
    startedAt,
    durationMs: session.durationMs,
    costUsd: session.costUsd,
    harnessCostUsd: oracle.costUsd - oracleCostBefore + (ambiguity?.judgeCostUsd ?? 0),
    tokens: sumTokens(session.modelUsage),
    models: Object.keys(session.modelUsage),
    questionsAsked,
    e2e,
    gate,
    hidden,
    runtime,
    verifier,
    ambiguity,
    earlier,
    flow: buildsCode && atLeast(version, SINGLE_FLOW_FROM) ? readFlow(workspace, join(runDir, mode, 'transcript.jsonl')) : undefined,
    orchestrator,
    error: failures.length ? failures.join(' | ') : undefined,
  };
}

/** Keeps the committed log's lines for modes this run did not touch, then adds this run's lines. */
function appendOracleLog(runLog: string, resultLog: string, modesRun: Mode[]): void {
  const kept = existsSync(resultLog)
    ? readFileSync(resultLog, 'utf8').split('\n').filter((line) => line && !modesRun.includes((JSON.parse(line) as OracleExchange).mode))
    : [];
  const fresh = readFileSync(runLog, 'utf8').split('\n').filter(Boolean);
  writeFileSync(resultLog, [...kept, ...fresh].join('\n') + '\n');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  assertIsolatedRoot();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  mkdirSync(RUNS_DIR, { recursive: true });
  mkdirSync(PLUGINS_DIR, { recursive: true });

  const uroboros = await resolveUroboros(args.uroboros, PLUGINS_DIR);
  const runDir = join(RUNS_DIR, `${uroboros.label}-${stamp}`);
  mkdirSync(runDir, { recursive: true });
  const profile = await resolveRoleProfile();
  const variantProfile = args.variant && (await resolveVariantProfile(args.variant, profile));
  const roleOf = (role: VariantRole): RoleProfile | undefined => (args.variant?.role === role ? variantProfile : undefined);
  const variantNote = args.variant && variantProfile ? ` · ${args.variant.role} on ${variantProfile.modelId} at ${variantProfile.effort}` : '';
  console.log(`uroboros ${uroboros.label} · ${profile.modelId} at ${profile.effort}${variantNote} · modes: ${args.modes.join(', ')}`);

  const oracleLog = join(runDir, 'oracle-log.jsonl');
  const oracle = new Oracle(readFileSync(join(SCENARIO_DIR, 'truth.md'), 'utf8'), oracleLog);
  // The SDK does not export its package.json, so read it from disk.
  const sdkManifest = join(ROOT, 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'package.json');
  const sdkVersion = (JSON.parse(readFileSync(sdkManifest, 'utf8')) as { version: string }).version;
  const { dir: _dir, ...source } = uroboros;
  const run: RunResult = { label: uroboros.label, scenarioVersion: SCENARIO_VERSION, verifyEvalVersion: VERIFY_EVAL_VERSION, reviewEvalVersion: REVIEW_EVAL_VERSION, implementEvalVersion: IMPLEMENT_EVAL_VERSION, smallEvalVersion: SMALL_EVAL_VERSION, mediumEvalVersion: MEDIUM_EVAL_VERSION, resumeEvalVersion: RESUME_EVAL_VERSION, partsEvalVersion: PARTS_EVAL_VERSION, modelsEvalVersion: MODELS_EVAL_VERSION, verifyHardEvalVersion: VERIFY_HARD_EVAL_VERSION, reviewHardEvalVersion: REVIEW_HARD_EVAL_VERSION, implementHardEvalVersion: IMPLEMENT_HARD_EVAL_VERSION, uroboros: source, profile, ...(args.variant && variantProfile ? { variant: { ...args.variant, modelId: variantProfile.modelId } } : {}), sdkVersion, startedAt: new Date().toISOString(), modes: [] };

  const resultDir = resultDirFor(RESULTS_DIR, runDir, uroboros.label, args);
  mkdirSync(resultDir, { recursive: true });
  const metricsPath = join(resultDir, 'metrics.json');
  // A partial run (--modes) replaces only the modes it ran. Earlier modes of the same version stay when they measured the same
  // way: the eval modes whatever the scenario version (each records its own eval version), every other mode within one scenario version.
  const earlier = existsSync(metricsPath) ? (JSON.parse(readFileSync(metricsPath, 'utf8')) as RunResult) : undefined;
  const kept = (m: ModeResult) => !args.modes.includes(m.mode) && (earlier?.scenarioVersion === SCENARIO_VERSION || EVAL_MODES.includes(m.mode));
  if (earlier) run.modes = earlier.modes.filter(kept);
  const previous = previousModes(run);
  // From 1.0.0 uroboros has one flow: `--goal` selects nothing and the compat skill is gone, so those two modes measure nothing.
  // A variant whose model takes no such effort is a cell that does not exist: recorded so, never run, never a failure.
  const absentCell = args.variant && missingCell(args.variant);
  const absent = (mode: Mode): ModeResult | undefined =>
    absentCell
      ? { mode, startedAt: new Date().toISOString(), durationMs: 0, costUsd: 0, harnessCostUsd: 0, tokens: sumTokens({}), models: [], questionsAsked: 0, e2e: { pass: true, checks: {} }, notApplicable: absentCell }
      : undefined;
  const retired = (mode: Mode): ModeResult | undefined =>
    (mode === 'goal' || mode === 'compat') && atLeast(uroboros.version, SINGLE_FLOW_FROM)
      ? { mode, startedAt: new Date().toISOString(), durationMs: 0, costUsd: 0, harnessCostUsd: 0, tokens: sumTokens({}), models: [], questionsAsked: 0, e2e: { pass: true, checks: {} },
          notApplicable: mode === 'goal' ? `from uroboros ${SINGLE_FLOW_FROM} every run is the flow \`--goal\` selected: the default mode measures it` : `uroboros ${SINGLE_FLOW_FROM} removed the compat skill with spec-kit` }
      : undefined;
  for (const mode of args.modes) {
    const result =
      absent(mode) ??
      retired(mode) ??
      (mode === 'verify'
        ? await runVerifyMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, verifier: roleOf('verifier'), oracle, cases: args.cases })
        : mode === 'review'
          ? await runReviewMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, reviewer: roleOf('reviewer'), refuter: roleOf('refuter'), oracle, cases: args.cases })
          : mode === 'verify-hard'
            ? await runVerifyHardMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, verifier: roleOf('verifier'), oracle, cases: args.cases })
          : mode === 'review-hard'
            ? await runReviewHardMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, reviewer: roleOf('reviewer'), refuter: roleOf('refuter'), oracle, cases: args.cases })
          : mode === 'implement-hard'
            ? await runImplementHardMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, implementer: roleOf('implementer'), oracleLog, cases: args.cases })
          : mode === 'implement'
            ? await runImplementMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, implementer: roleOf('implementer'), oracleLog, cases: args.cases })
            : mode === 'parts'
              ? await runPartsMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, oracleLog })
            : mode === 'models'
              ? await runModelsMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, oracleLog })
            : mode === 'resume'
              ? await runResumeMode({ runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, oracleLog })
            : mode === 'small' || mode === 'medium'
              ? await runSizedMode(mode, { runDir, pluginDir: uroboros.dir, version: uroboros.version, profile, oracleLog, orchestrator: roleOf('orchestrator') })
              : await runMode(mode, runDir, uroboros.dir, uroboros.version, profile, oracle, oracleLog, roleOf('orchestrator')));
    const raised = raiseQuestions(oracleLog, mode);
    run.modes.push(raised ? { ...result, raiseQuestions: raised } : result);
    run.modes.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode));
    // Written after every mode so an interrupted run keeps what it measured.
    writeFileSync(metricsPath, JSON.stringify(run, null, 2) + '\n');
    if (existsSync(oracleLog)) appendOracleLog(oracleLog, join(resultDir, 'oracle-log.jsonl'), args.modes);
    writeFileSync(join(resultDir, 'summary.md'), renderSummary(run, previous));
    if (result.aborted) {
      console.log(`[${mode}] aborted by the account limit; later modes not started. Re-run with --modes once it resets.`);
      break;
    }
  }
  console.log(`\n${renderSummary(run, previous)}\nresults: ${resultDir}\ntranscripts: ${runDir}`);
}

await main();
