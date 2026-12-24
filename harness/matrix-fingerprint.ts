// What a stored run was measured on, as two hashes. `case` covers the product and the question: the files the workspace is
// laid from, the case's entry and how it is scored; a run of another case is never compared. `setting` covers who
// asked: the role's instructions in the plugin, its dispatch, the support model and the SDK; runs of another setting are
// comparable while the role's control holds (matrix-plan.ts).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { FIXTURE_DIR, JUDGE_MODEL, MATRIX_SCORING, ORACLE_MODEL, ROOT, SCENARIO_DIR, type Mode } from './config.ts';
import { PAUSE_WORK, versionedState } from './fixed-state.ts';
import { CLEAN_COPY, CORRECTED, HARD_DIR, readHardCases, type HardEval } from './hard-scenario.ts';
import { IMPLEMENT_DIR, promptFor as implementPrompt } from './implement-eval.ts';
import { modelGuide } from './model-guide.ts';
import type { RoleProfile } from './model-profile.ts';
import type { ModelsFile } from './models-file.ts';
import type { Fingerprint, MatrixCase, MatrixConfig } from './matrix-unit.ts';
import { readRefuteLists } from './refute-eval.ts';
import { PAUSE_REVIEW, readReviewCases, refuterPrompt, REVIEW_DIR, stepBPrompt, type StepBInput } from './review-eval.ts';
import { verifyCase } from './verify-hard-eval.ts';
import { HARD_REVIEW } from './review-hard-eval.ts';
import type { VariantRole } from './role-variant.ts';
import { MEDIUM_DIR } from './small-eval.ts';
import { promptFor as verifyPrompt, readCases, VERIFY_DIR } from './verify-eval.ts';

const digest = (parts: string[]): string => createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 16);

/** Every file under some paths, by name and content, whatever the checkout's line endings; installed dependencies left out. */
function contents(paths: string[], base: string): string[] {
  return paths.flatMap((path) => {
    if (!existsSync(path)) throw new Error(`the matrix reads ${path}, which does not exist`);
    if (statSync(path).isFile()) return [`${relative(base, path).replace(/\\/g, '/')}\n${readFileSync(path, 'utf8').replace(/\r\n/g, '\n')}`];
    return contents(readdirSync(path).filter((f) => f !== 'node_modules').sort().map((f) => join(path, f)), base);
  });
}

const entry = <C extends { name: string }>(cases: C[], name: string): C => {
  const found = cases.find((c) => c.name === name);
  if (!found) throw new Error(`no case "${name}"`);
  return found;
};

const PAUSE_PRODUCT = join(ROOT, 'harness', 'reference', 'src');
const hardProduct = [join(HARD_DIR, 'base'), join(HARD_DIR, 'reference')];
const hardFeature = (stage: string): string[] => ['goal.md', 'plan.md', 'private-record.md', join('state', `${stage}.md`)].map((f) => join(HARD_DIR, 'feature-goal', f));
const overlay = (dir: string, path: string | null | undefined): string[] => (path ? [join(dir, path)] : []);

function reviewSources(name: string): { paths: string[]; entry: unknown } {
  const c = entry(readReviewCases(), name);
  return { paths: [PAUSE_PRODUCT, join(REVIEW_DIR, 'implementation'), join(REVIEW_DIR, 'feature-goal'), ...overlay(REVIEW_DIR, c.overlay), ...overlay(REVIEW_DIR, c.rules)], entry: { defect: c.defect } };
}

function hardReviewSources(name: string): { paths: string[]; entry: unknown } {
  const c = entry(readHardCases(), name);
  return { paths: [...hardProduct, ...hardFeature('review'), ...overlay(HARD_DIR, c.overlay)], entry: { defect: c.defect } };
}

/** The files a case's workspace is laid from, beside the fixture, and what its entry says. */
function sources({ mode, case: name }: MatrixCase): { paths: string[]; entry: unknown } {
  switch (mode) {
    case 'review':
      return reviewSources(name);
    case 'review-hard':
      return hardReviewSources(name);
    case 'verify': {
      const c = entry(readCases(), name);
      return { paths: [PAUSE_PRODUCT, join(VERIFY_DIR, 'feature-goal'), ...overlay(VERIFY_DIR, c.overlay)], entry: c.goal ?? c.expectFail };
    }
    case 'verify-hard': {
      const c = entry(readHardCases(), name);
      return { paths: [...hardProduct, ...hardFeature('verify'), ...(c.correctedFor?.includes('verify') ? [CORRECTED, CLEAN_COPY] : []), ...overlay(HARD_DIR, c.overlay)], entry: verifyCase(c) };
    }
    case 'refute': {
      const list = entry(readRefuteLists(), name);
      const base = list.scenario === 'hard' ? hardReviewSources(list.on) : reviewSources(list.on);
      return { paths: [...base.paths, ...(list.corrected ? [CORRECTED] : [])], entry: list.items.map(({ id, truth, text }) => ({ id, truth, text })) };
    }
    case 'implement':
      return { paths: ['feature-goal', 'hidden-tests', 'truth.md'].map((f) => join(IMPLEMENT_DIR, f)), entry: name };
    case 'implement-hard':
      return { paths: [join(HARD_DIR, 'base'), ...hardFeature('implement'), join(HARD_DIR, 'hidden-tests'), join(HARD_DIR, 'truth.md')], entry: name };
    case 'default':
      return { paths: ['idea.md', 'truth.md', 'hidden-tests', 'earlier-feature'].map((f) => join(SCENARIO_DIR, f)), entry: name };
    case 'medium':
      return { paths: [MEDIUM_DIR], entry: name };
    default:
      throw new Error(`the matrix does not measure the ${mode} mode`);
  }
}

export function caseFingerprint(c: MatrixCase): string {
  const { paths, entry } = sources(c);
  const scoring = MATRIX_SCORING[c.mode];
  if (scoring === undefined) throw new Error(`no scoring version for the ${c.mode} mode`);
  return digest([c.mode, String(scoring), JSON.stringify(entry), ORACLE_MODEL, JUDGE_MODEL, ...contents([FIXTURE_DIR, ...paths], ROOT)]);
}

/** The files of the plugin a role works by: its agent and its instructions; for a role a whole run measures, everything a run reads. */
const ROLE_FILES: Record<VariantRole, string[]> = {
  reviewer: ['agents/uroboros-reviewer.md', 'references/reviewer-instructions.md'],
  refuter: ['agents/uroboros-reviewer.md', 'references/refuter-instructions.md'],
  verifier: ['agents/uroboros-verifier.md', 'references/verifier-instructions.md'],
  implementer: ['agents', 'hooks', 'references', 'scripts', 'skills/run'],
  orchestrator: ['agents', 'hooks', 'references', 'scripts', 'skills/run'],
};
/** What no measured run reads, or what is told apart by the guide of the model that runs. */
const NOT_READ = /\/(model-guides\/|prune-|check-coherence)/;

const GUIDED = { reviewer: 'Reviewer', refuter: 'Refuter', verifier: 'Verifier', implementer: 'Implementer' } as const;

/** A role's dispatch with every run's own value held still, so only its wording can differ. */
function dispatch(role: VariantRole, version: string): string {
  const profile: RoleProfile = { alias: 'opus', modelId: '-', effort: 'medium', claudeCodeVersion: '-' };
  const input = (hard: boolean): StepBInput => ({
    workspace: '/w', pluginDir: '/p', version, profile, changed: ['f'], diffStat: 's', gate: { test: true, typecheck: true, lint: true },
    runDiff: '/d', privateRecord: '/r', temp: { dir: '/t', left: 'none', added: 'none' }, feature: (hard ? HARD_REVIEW : PAUSE_REVIEW).feature(version),
  });
  switch (role) {
    case 'reviewer':
      return stepBPrompt(input(false)) + stepBPrompt(input(true));
    case 'refuter':
      return refuterPrompt(input(false), []) + refuterPrompt(input(true), []);
    case 'verifier':
      return verifyPrompt('/w', '/p', profile, 'f', version, '-', undefined, { tempDir: '/t' });
    case 'implementer':
      return implementPrompt(version, profile, { name: 'default', flags: [] });
    case 'orchestrator':
      return '';
  }
}

export interface Setting {
  pluginDir: string;
  version: string;
  support: ModelsFile['support'];
  sdkVersion: string;
}

export function settingFingerprint(config: Pick<MatrixConfig, 'role' | 'modelId'>, s: Setting): string {
  const files = contents(ROLE_FILES[config.role].map((f) => join(s.pluginDir, f)), s.pluginDir).filter((f) => !NOT_READ.test(`/${f.slice(0, f.indexOf('\n'))}`));
  const guide = config.role === 'orchestrator' ? '' : (modelGuide(s.pluginDir, config.modelId, GUIDED[config.role]) ?? '');
  // The records a state gains with a version are part of what the role reads; the version's own number is not.
  const records = versionedState('UROBOROS: 1.0.0\nSIZE: medium — x (set by the run)\n', s.version, PAUSE_WORK, 'building');
  const versionless = (text: string): string => text.replaceAll(s.version, '<version>');
  return digest([versionless(dispatch(config.role, s.version)), versionless(records), guide, s.support.modelId, s.support.effort, s.sdkVersion, ...files]);
}

/** Fingerprints with each part worked out once: a plan asks for thousands. */
export function fingerprints(s: Setting): (config: MatrixConfig, c: MatrixCase) => Fingerprint {
  const cases = new Map<string, string>();
  const settings = new Map<string, string>();
  const once = (memo: Map<string, string>, key: string, work: () => string): string => {
    const known = memo.get(key) ?? work();
    memo.set(key, known);
    return known;
  };
  return (config, c) => ({
    case: once(cases, `${c.mode}/${c.case}`, () => caseFingerprint(c)),
    setting: once(settings, `${config.role}/${config.modelId}`, () => settingFingerprint(config, s)),
  });
}

/** Every case the matrix measures for a role, and whether it holds a defect. */
export function matrixCases(role: VariantRole): Array<MatrixCase & { planted: boolean }> {
  const named = (mode: Mode, cases: Array<{ name: string; planted: boolean }>) => cases.map((c) => ({ mode, case: c.name, planted: c.planted }));
  const reviews = readReviewCases().map((c) => ({ name: c.name, planted: c.defect !== null }));
  const hard = (only: HardEval) => readHardCases(only).map((c) => ({ name: c.name, planted: c.defect !== null }));
  switch (role) {
    case 'reviewer':
      return [...named('review', reviews), ...named('review-hard', hard('review'))];
    case 'verifier':
      return [...named('verify', readCases().map((c) => ({ name: c.name, planted: c.overlay !== null }))), ...named('verify-hard', hard('verify'))];
    case 'refuter':
      return named('refute', readRefuteLists().map((l) => ({ name: l.name, planted: true })));
    case 'implementer':
      return [...named('implement', [{ name: 'default', planted: true }]), ...named('implement-hard', [{ name: 'default', planted: true }])];
    case 'orchestrator':
      return [...named('default', [{ name: 'default', planted: true }]), ...named('medium', [{ name: 'default', planted: true }])];
  }
}
