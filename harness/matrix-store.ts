// The matrix's store: `results/matrix/<role>/<exact model>/<effort>.json`, one file per configuration, every run it ever
// measured. It only grows: a new model adds its files and leaves the others as they are. The pool is its only writer.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import { RESULTS_DIR } from './config.ts';
import { caseKey, configKey, type Fingerprint, type MatrixCase, type MatrixConfig, type MatrixUnit, type Purpose, type UnitResult } from './matrix-unit.ts';

export const MATRIX_DIR = join(RESULTS_DIR, 'matrix');

export interface StoredRun extends MatrixCase, UnitResult {
  rep: number;
  purpose: Purpose;
  fingerprint: Fingerprint;
  uroboros: string;
  sdkVersion: string;
}

export interface StoredConfig extends MatrixConfig {
  runs: StoredRun[];
}

export class MatrixStore {
  private readonly configs = new Map<string, StoredConfig>();
  private readonly dir: string;

  constructor(dir: string = MATRIX_DIR) {
    this.dir = dir;
    for (const file of existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json')).sort() : []) {
      const stored = JSON.parse(readFileSync(join(dir, file), 'utf8')) as StoredConfig;
      this.configs.set(configKey(stored), stored);
    }
  }

  all(): StoredConfig[] {
    return [...this.configs.values()];
  }

  runs(config: MatrixConfig): StoredRun[] {
    return this.configs.get(configKey(config))?.runs ?? [];
  }

  /** Adds one run and writes its configuration's file whole or not at all. */
  add(unit: MatrixUnit, run: Omit<StoredRun, keyof MatrixCase | 'rep' | 'purpose'>): void {
    const { role, family, modelId, effort, mode, case: name, rep, purpose } = unit;
    const stored = this.configs.get(configKey(unit)) ?? { role, family, modelId, effort, runs: [] };
    stored.runs.push({ mode, case: name, rep, purpose, ...run });
    this.configs.set(configKey(unit), stored);
    const file = join(this.dir, role, modelId.replace(/[^\w.-]/g, '_'), `${effort as EffortLevel}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, `${JSON.stringify(stored, null, 1)}\n`);
    renameSync(`${file}.tmp`, file);
  }
}

/** How many runs a list holds of each case. */
export function countByCase(runs: StoredRun[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const run of runs) counts.set(caseKey(run), (counts.get(caseKey(run)) ?? 0) + 1);
  return counts;
}
