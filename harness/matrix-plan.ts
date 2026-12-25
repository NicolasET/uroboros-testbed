// What the matrix still has to run. A stored run stands for one asked for today when its case is the same; when only its
// setting changed (the plugin's instructions, the support model, the SDK) it stands while the role's control holds: one
// configuration measured before, run again today, that still scores what it scored. So a new model runs its own cells and
// the controls, a new case runs only itself, and nothing else runs twice.
import { createHash } from 'node:crypto';
import type { StoredConfig, StoredRun } from './matrix-store.ts';
import { caseKey, configKey, unitId, type Fingerprint, type MatrixCase, type MatrixConfig, type MatrixUnit } from './matrix-unit.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';
import { distinct, sumScores } from './statistics.ts';

/** `grid/core.json`: the cases that told configurations apart when the whole matrix ran, and the models that ran it. */
export interface MatrixCore {
  models: string[];
  cases: Partial<Record<VariantRole, string[]>>;
}

export interface PlanInput {
  /** The configurations to measure: today's release of each family. */
  configs: MatrixConfig[];
  casesOf(role: VariantRole): MatrixCase[];
  fingerprint(config: MatrixConfig, c: MatrixCase): Fingerprint;
  stored: StoredConfig[];
  core?: MatrixCore;
  /** Runs per case. */
  runs: number;
  /** Every case for every model, the core aside. */
  full?: boolean;
  /** Roles whose control moved: what was stored under another setting is measured again. */
  remeasure?: readonly VariantRole[];
}

export interface Control {
  role: VariantRole;
  config: MatrixConfig;
  /** `pending`: its runs are in the plan. `holds`: what is stored stands. `moved`: it does not; measure the role again. */
  state: 'pending' | 'holds' | 'moved';
  before: { hits: number; total: number };
  now: { hits: number; total: number };
}

export interface MatrixPlan {
  /** Controls first, then every configuration's first run, then every second one. */
  units: MatrixUnit[];
  /** Runs already stored that the plan counts. */
  reused: number;
  /** Stored runs of a configuration asked for whose case is another today, by case. */
  outdated: string[];
  controls: Control[];
}

const scoresOf = (runs: StoredRun[]) => sumScores(runs.flatMap((r) => (r.score ? [r.score] : [])));

/** The cases a model is measured on: all of them for a model the core was drawn from, or before there is a core; the core's for any later one. */
export function casesFor(config: MatrixConfig, input: Pick<PlanInput, 'casesOf' | 'core' | 'full'>): MatrixCase[] {
  const all = input.casesOf(config.role);
  const core = input.core;
  if (input.full || !core || core.models.includes(config.modelId)) return all;
  const kept = core.cases[config.role];
  return kept ? all.filter((c) => kept.includes(caseKey(c))) : all;
}

/** The stored runs of a configuration that measured today's cases, whatever their setting. */
export function comparable(stored: StoredConfig, cases: MatrixCase[], fingerprint: PlanInput['fingerprint']): StoredRun[] {
  const today = new Map(cases.map((c) => [caseKey(c), fingerprint(stored, c).case]));
  return stored.runs.filter((r) => r.purpose === 'measure' && r.score !== undefined && today.get(caseKey(r)) === r.fingerprint.case);
}

/** Runs spread over a round by a fixed shuffle, so an hour in which the API is slow weighs on every configuration alike. */
const shuffled = (units: MatrixUnit[]): MatrixUnit[] => {
  const key = (u: MatrixUnit) => createHash('sha256').update(unitId(u)).digest('hex');
  return units.map((u) => [key(u), u] as const).sort(([a, u], [b, v]) => u.rep - v.rep || (a < b ? -1 : 1)).map(([, u]) => u);
};

/** The control of a role: among the configurations measured whole under another setting, the one nearest to half right, where a change in either direction shows most. */
function controlFor(role: VariantRole, input: PlanInput, cases: MatrixCase[]): { config: StoredConfig; before: StoredRun[] } | undefined {
  const candidates = input.stored
    .filter((s) => s.role === role)
    .map((config) => ({ config, before: comparable(config, cases, input.fingerprint).filter((r) => r.fingerprint.setting !== input.fingerprint(config, r).setting) }))
    .filter(({ before }) => cases.every((c) => before.some((r) => caseKey(r) === caseKey(c))))
    .map((c) => {
      const { hits, total } = scoresOf(c.before);
      return { ...c, off: total ? Math.abs(hits / total - 0.5) : 1 };
    });
  return candidates.sort((a, b) => a.off - b.off || (configKey(a.config) < configKey(b.config) ? -1 : 1))[0];
}

export function planMatrix(input: PlanInput): MatrixPlan {
  const storedBy = new Map(input.stored.map((s) => [configKey(s), s]));
  const remeasure = new Set(input.remeasure ?? []);
  const measures: MatrixUnit[] = [];
  const outdated = new Set<string>();
  const borrows = new Set<VariantRole>();
  let reused = 0;

  for (const config of input.configs) {
    const cases = casesFor(config, input);
    const stored = storedBy.get(configKey(config));
    const usable = (stored ? comparable(stored, cases, input.fingerprint) : []).filter((r) => !remeasure.has(config.role) || r.fingerprint.setting === input.fingerprint(config, r).setting);
    for (const c of cases) {
      const have = usable.filter((r) => caseKey(r) === caseKey(c));
      if (have.some((r) => r.fingerprint.setting !== input.fingerprint(config, c).setting)) borrows.add(config.role);
      if (!have.length && stored?.runs.some((r) => r.purpose === 'measure' && caseKey(r) === caseKey(c))) outdated.add(`${config.role} ${caseKey(c)}`);
      reused += Math.min(have.length, input.runs);
      const { role, family, modelId, effort } = config;
      for (let rep = have.length + 1; rep <= input.runs; rep++) measures.push({ role, family, modelId, effort, ...pick(c), rep, purpose: 'measure' });
    }
  }

  const controls: Control[] = [];
  const controlUnits: MatrixUnit[] = [];
  for (const role of VARIANT_ROLES) {
    if (remeasure.has(role) || !input.configs.some((c) => c.role === role)) continue;
    const cases = coreCases(role, input);
    const chosen = controlFor(role, input, cases);
    // A role with nothing to run and nothing borrowed from another setting needs none.
    if (!chosen || !(borrows.has(role) || measures.some((u) => u.role === role))) continue;
    const { role: _role, family, modelId, effort } = chosen.config;
    const config: MatrixConfig = { role, family, modelId, effort };
    const now = chosen.config.runs.filter((r) => r.purpose === 'control' && r.score && cases.some((c) => caseKey(c) === caseKey(r) && sameFingerprint(input.fingerprint(config, c), r.fingerprint)));
    const pending: MatrixUnit[] = cases.flatMap((c) => {
      const have = now.filter((r) => caseKey(r) === caseKey(c)).length;
      return Array.from({ length: Math.max(0, input.runs - have) }, (_, i) => ({ ...config, ...pick(c), rep: have + i + 1, purpose: 'control' as const }));
    });
    controlUnits.push(...pending);
    const [before, after] = [scoresOf(chosen.before), scoresOf(now)];
    controls.push({ role, config, state: pending.length ? 'pending' : distinct(before, after) ? 'moved' : 'holds', before, now: after });
  }
  return { units: [...shuffled(controlUnits), ...shuffled(measures)], reused, outdated: [...outdated].sort(), controls };
}

const pick = (c: MatrixCase): MatrixCase => ({ mode: c.mode, case: c.case });
const sameFingerprint = (a: Fingerprint, b: Fingerprint): boolean => a.case === b.case && a.setting === b.setting;

function coreCases(role: VariantRole, input: PlanInput): MatrixCase[] {
  const kept = input.core?.cases[role];
  return kept ? input.casesOf(role).filter((c) => kept.includes(caseKey(c))) : input.casesOf(role);
}

/** How far apart the best and the worst configuration must be on a case for it to tell them apart: two runs in five. */
const SEPARATES = 0.4;

/** The core drawn from a whole matrix: per role, the cases that told configurations apart, one clean copy per eval, and at least one case of each eval. */
export function drawCore(configs: MatrixConfig[], input: Pick<PlanInput, 'stored' | 'fingerprint' | 'runs'> & { casesOf(role: VariantRole): Array<MatrixCase & { planted: boolean }> }): MatrixCore {
  const storedBy = new Map(input.stored.map((s) => [configKey(s), s]));
  const cases: MatrixCore['cases'] = {};
  for (const role of new Set(configs.map((c) => c.role))) {
    const all = input.casesOf(role);
    const perConfig = configs.filter((c) => c.role === role).map((c) => {
      const stored = storedBy.get(configKey(c));
      return { config: c, runs: stored ? comparable(stored, all, input.fingerprint) : [] };
    });
    const gap = (c: MatrixCase): number => {
      const rates = perConfig.map(({ config, runs }) => {
        const mine = runs.filter((r) => caseKey(r) === caseKey(c));
        if (mine.length < input.runs) throw new Error(`the core needs the whole matrix: ${configKey(config)} has ${mine.length} of ${input.runs} runs of ${caseKey(c)}`);
        // By runs, not items: a refuter's list holds up to eight, and the ones a weak model misses are few of them.
        return mine.filter((r) => r.score!.hits === r.score!.total).length / mine.length;
      });
      return Math.max(...rates) - Math.min(...rates);
    };
    const measured = all.map((c) => ({ ...c, gap: gap(c) }));
    const kept = new Set<string>();
    for (const mode of new Set(all.map((c) => c.mode))) {
      const planted = measured.filter((c) => c.mode === mode && c.planted);
      const apart = planted.filter((c) => c.gap >= SEPARATES - 1e-9);
      const chosen = apart.length ? apart : [...planted].sort((a, b) => b.gap - a.gap).slice(0, 1);
      const copy = measured.filter((c) => c.mode === mode && !c.planted).at(-1);
      for (const c of [...chosen, ...(copy ? [copy] : [])]) kept.add(caseKey(c));
    }
    cases[role] = all.map(caseKey).filter((k) => kept.has(k));
  }
  return { models: [...new Set(configs.map((c) => c.modelId))].sort(), cases };
}
