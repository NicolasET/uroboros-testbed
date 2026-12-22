// `grid/models.json`: the model families, the efforts each takes, and what the matrix measures. A new release of a family
// needs no change here — its alias resolves to it —; a new family is one line. `support` is the model every session of the
// matrix runs on where the measured role does not, pinned by exact id: following the latest release would change the
// measures of every other role the day one ships.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import { ROOT } from './config.ts';

export interface ModelsFile {
  families: Record<string, {
    efforts: EffortLevel[];
    /** The variable Claude Code reads the exact model of this alias from. */
    pin: string;
  }>;
  matrix: { families: string[]; efforts: EffortLevel[]; runs: number };
  support: { family: string; modelId: string; effort: EffortLevel };
}

export function parseModels(text: string): ModelsFile {
  const models = JSON.parse(text) as ModelsFile;
  for (const family of [...models.matrix.families, models.support.family]) {
    if (!models.families[family]) throw new Error(`grid/models.json: "${family}" is not one of its families`);
  }
  return models;
}

export const readModels = (): ModelsFile => parseModels(readFileSync(join(ROOT, 'grid', 'models.json'), 'utf8'));
