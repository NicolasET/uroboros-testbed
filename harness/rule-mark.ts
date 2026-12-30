// The model and effort a rule is measured on when `--on` names none: what the plugin itself marks for the role at level 4,
// the level the role evals stand for (matrix-level.ts), so a rule is judged on the model most runs give it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EffortLevel } from '@anthropic-ai/claude-agent-sdk';
import { markdownTables } from './model-protocol.ts';
import { EFFORTS, type VariantRole } from './role-variant.ts';

const LEVEL = '4';

/** Reads the two tables of Recommended choices, a family per role and level and an effort per family (uroboros 1.5.0+). */
export function markIn(text: string, role: VariantRole): { family: string; effort: EffortLevel } | undefined {
  const cell = (row: string[] | undefined, header: string[]) => row?.[header.indexOf(LEVEL)]?.replace('*', '').toLowerCase();
  const tables = markdownTables(text).filter((t) => t.header.includes(LEVEL));
  const rowOf = (name: string) => {
    for (const { header, rows } of tables) {
      const found = cell(rows.find((r) => r[0]?.toLowerCase() === name), header);
      if (found) return found;
    }
    return undefined;
  };
  const family = rowOf(role);
  const effort = family && rowOf(`${role} · ${family}`);
  return family && effort && (EFFORTS as readonly string[]).includes(effort) ? { family, effort: effort as EffortLevel } : undefined;
}

export function roleMark(pluginDir: string, role: VariantRole): { family: string; effort: EffortLevel } {
  const mark = markIn(readFileSync(join(pluginDir, 'references', 'model-protocol.md'), 'utf8'), role);
  if (!mark) throw new Error(`this uroboros version marks no model for the ${role} at level ${LEVEL}: name one with --on <family:effort>`);
  return mark;
}
