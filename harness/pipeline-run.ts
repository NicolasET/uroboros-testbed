// One run of a pipeline mode (`default`, `auto`, `goal`, `compat`): the scenario's idea through the whole plugin, then
// every measure taken on what it left.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkEndToEnd } from './checks.ts';
import { EARLIER_FEATURE, EARLIER_FEATURE_MODES, EARLIER_FEATURE_SEED, SCENARIO_DIR, type Mode } from './config.ts';
import { countKeptOnIdk, type EarlierScore } from './earlier.ts';
import { readFlow } from './flow.ts';
import { judgeRun } from './judge.ts';
import { modelFlags, type RoleProfile } from './model-profile.ts';
import type { Oracle, OracleExchange } from './oracle.ts';
import { sessionOrchestratorTokens } from './orchestrator-tokens.ts';
import { sumTokens, usageLimitError, type ModeResult } from './results.ts';
import { runSession } from './session.ts';
import { scoreVerifier } from './verifier.ts';
import { runGate, runHiddenTests, runRuntimeTests } from './verify.ts';
import { atLeast, SINGLE_FLOW_FROM } from './versions.ts';
import { createWorkspace } from './workspace.ts';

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
    case 'solo':
      throw new Error('the solo mode builds its own prompts (solo-eval.ts)');
    case 'models':
      throw new Error('the models mode builds its own prompts (models-eval.ts)');
    case 'verify':
      throw new Error('the verify mode builds its own prompts (verify-eval.ts)');
    case 'review':
      throw new Error('the review mode builds its own prompts (review-eval.ts)');
    case 'implement':
      throw new Error('the implement mode builds its own prompts (implement-eval.ts)');
    case 'refute':
      throw new Error('the refute mode builds its own prompt (refute-eval.ts)');
    case 'verify-hard':
    case 'review-hard':
    case 'implement-hard':
      throw new Error('the hard modes build their own prompts (verify-hard-eval.ts, review-hard-eval.ts, implement-hard-eval.ts)');
  }
}

/** What the oracle was asked in a mode; a question the harness answered itself tells nothing about the user's points. */
function readExchanges(logPath: string, mode: Mode): OracleExchange[] {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as OracleExchange)
    .filter((x) => x.mode === mode && x.answeredBy !== 'harness');
}

/** Runs a pipeline mode once. `sessionProfile` is the orchestrator variant's: the session runs on it while the roles stay on `profile` by flag. */
export async function runMode(mode: Mode, runDir: string, pluginDir: string, version: string, profile: RoleProfile, oracle: Oracle, oracleLog: string, sessionProfile: RoleProfile = profile): Promise<ModeResult> {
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
