// The model and effort each role's agent runs on when a dispatch passes none: the frontmatter of the measured uroboros
// version's `agents/uroboros-<agent>.md`. The refuter runs on the reviewer agent.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelChoice } from './model-answer.ts';
import { ROLES, type Role } from './model-protocol.ts';

const AGENT_OF: Record<Role, string> = { refuter: 'reviewer', reviewer: 'reviewer', implementer: 'implementer', verifier: 'verifier' };

/** The `model:` and `effort:` lines of an agent file's frontmatter, lower case. */
export function parseFrontmatter(text: string): ModelChoice {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const field = (name: string) => new RegExp(`^${name}:\\s*["']?([\\w.-]+)`, 'm').exec(front)?.[1]?.toLowerCase() ?? '';
  return { family: field('model'), effort: field('effort') };
}

export function readAgentDefaults(pluginDir: string): Record<Role, ModelChoice> {
  return Object.fromEntries(ROLES.map((role) => [role, parseFrontmatter(readFileSync(join(pluginDir, 'agents', `uroboros-${AGENT_OF[role]}.md`), 'utf8'))])) as Record<Role, ModelChoice>;
}
