// What the measured uroboros version's model protocol (`references/model-protocol.md`) says the models eval holds it to,
// read from its text rather than written into the harness, so a version that changes a mark is measured against its own
// text: the Recommended choices table (each role's marked family and effort) and the releases its marks were measured
// on (its Sources line), past which the protocol marks nothing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareVersions } from './versions.ts';

export const ROLES = ['refuter', 'reviewer', 'implementer', 'verifier'] as const;
export type Role = (typeof ROLES)[number];

export interface ModelProtocol {
  /** The family and effort each role's question marks, lower case. */
  recommended: Record<Role, { family: string; effort: string }>;
  /** The release of each family the marks were measured on (`sonnet` → `5.5`); empty when the protocol names none. */
  measuredReleases: Record<string, string>;
}

/** Every Markdown table of the text: its header cells and its rows' cells, trimmed. */
export function markdownTables(text: string): { header: string[]; rows: string[][] }[] {
  const tables: { header: string[]; rows: string[][] }[] = [];
  const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i]!.trim().startsWith('|') || !/^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1]!)) continue;
    const rows: string[][] = [];
    let j = i + 2;
    for (; j < lines.length && lines[j]!.trim().startsWith('|'); j++) rows.push(cells(lines[j]!));
    tables.push({ header: cells(lines[i]!).map((h) => h.toLowerCase()), rows });
    i = j - 1;
  }
  return tables;
}

const roleOf = (cell: string): Role | undefined => ROLES.find((r) => cell.trim().toLowerCase() === r);

/** `on Sonnet 5.5, Opus 5.5 and Fable 5.2` in the Sources line → each family's release. */
function measuredReleases(text: string): Record<string, string> {
  const sources = text.split(/\r?\n/).find((line) => /\*\*Sources\.\*\*/.test(line)) ?? '';
  return Object.fromEntries([...sources.matchAll(/\b(Fable|Opus|Sonnet|Haiku) (\d+(?:\.\d+)?)\b/g)].map((m) => [m[1]!.toLowerCase(), m[2]!]));
}

export function parseModelProtocol(text: string): ModelProtocol {
  const choices = markdownTables(text).find((t) => t.header[0] === 'role' && t.header.includes('family') && t.header.includes('effort'));
  if (!choices) throw new Error('the model protocol has no Recommended choices table');
  const family = choices.header.indexOf('family');
  const effort = choices.header.indexOf('effort');
  const recommended = {} as ModelProtocol['recommended'];
  for (const row of choices.rows) {
    const role = roleOf(row[0] ?? '');
    if (role) recommended[role] = { family: (row[family] ?? '').toLowerCase(), effort: (row[effort] ?? '').toLowerCase() };
  }
  const missing = ROLES.filter((r) => !recommended[r]);
  if (missing.length) throw new Error(`the Recommended choices table has no row for ${missing.join(', ')}`);
  return { recommended, measuredReleases: measuredReleases(text) };
}

export const readModelProtocol = (pluginDir: string): ModelProtocol => parseModelProtocol(readFileSync(join(pluginDir, 'references', 'model-protocol.md'), 'utf8'));

/** The release a model id names: `claude-sonnet-5-5` → `5.5`. */
export const releaseOf = (modelId: string): string | undefined => /^claude-[a-z]+-(\d+)(?:-(\d+))?/.exec(modelId)?.slice(1).filter(Boolean).join('.');

/**
 * Whether the protocol marks its rows today: no family it was measured on has a newer release than the one it names
 * (`current` maps a family to its latest model id). A family whose release cannot be read changes nothing.
 */
export function marksExpected(protocol: ModelProtocol, current: Record<string, string>): boolean {
  return Object.entries(protocol.measuredReleases).every(([family, measured]) => {
    const release = current[family] && releaseOf(current[family]!);
    return !release || compareVersions(release, measured) <= 0;
  });
}
