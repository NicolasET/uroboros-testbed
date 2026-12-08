// What the measured uroboros version's model protocol (`references/model-protocol.md`) says the models eval holds it to,
// read from its text rather than written into the harness, so a version that changes a mark is measured against its own
// text: the Recommended choices table (each role's marked family and effort — from uroboros 1.4.0 one cell per type of
// work) and the releases its marks were measured on (its Sources line), past which the protocol marks nothing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareVersions } from './versions.ts';

export const ROLES = ['refuter', 'reviewer', 'implementer', 'verifier'] as const;
export type Role = (typeof ROLES)[number];

/** The type of work a run records (`WORK:`, uroboros 1.4.0+): a feature built against its spec, or hard work. */
export const WORK_TYPES = ['feature', 'hard'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

/** A family and an effort, lower case. */
export interface MarkedCell {
  family: string;
  effort: string;
}

export interface ModelProtocol {
  /**
   * The family and effort each role's question marks, per type of work. Up to uroboros 1.3.0 the table has one row per
   * role (`| Role | Family | Effort | … |`), which holds for both types.
   */
  recommended: Record<Role, Record<WorkType, MarkedCell>>;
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

type Table = ReturnType<typeof markdownTables>[number];

/** `Sonnet, low` → its family and effort; undefined for any other cell. */
const cellOf = (cell: string): MarkedCell | undefined => {
  const m = /^([a-z]+),\s*([a-z]+)$/i.exec(cell.trim());
  return m ? { family: m[1]!.toLowerCase(), effort: m[2]!.toLowerCase() } : undefined;
};

/** Up to 1.3.0: `| Role | Family | Effort | … |`, one row per role, the same cell for both types of work. */
function rowsTable(tables: Table[]): ModelProtocol['recommended'] | undefined {
  const t = tables.find((x) => x.header[0] === 'role' && x.header.includes('family') && x.header.includes('effort'));
  if (!t) return undefined;
  const family = t.header.indexOf('family');
  const effort = t.header.indexOf('effort');
  const recommended = {} as ModelProtocol['recommended'];
  for (const row of t.rows) {
    const role = roleOf(row[0] ?? '');
    const cell = { family: (row[family] ?? '').toLowerCase(), effort: (row[effort] ?? '').toLowerCase() };
    if (role) recommended[role] = { feature: cell, hard: cell };
  }
  return recommended;
}

/**
 * From 1.4.0: `| Role | Feature against a spec | Hard work |`, cells `<Family>, <effort>` — the first table whose header
 * starts with the role and names both types, and whose every other cell reads that way (the table of what each marked
 * option says has the same header and prose cells, and is skipped).
 */
function cellsTable(tables: Table[]): ModelProtocol['recommended'] | undefined {
  const columnOf = (work: WorkType, t: Table) => t.header.findIndex((h) => h.startsWith(work));
  const t = tables.find((x) => x.header[0] === 'role' && WORK_TYPES.every((w) => columnOf(w, x) > 0) && x.rows.every((r) => r.slice(1).every((c) => cellOf(c))));
  if (!t) return undefined;
  const recommended = {} as ModelProtocol['recommended'];
  for (const row of t.rows) {
    const role = roleOf(row[0] ?? '');
    if (role) recommended[role] = Object.fromEntries(WORK_TYPES.map((w) => [w, cellOf(row[columnOf(w, t)] ?? '')!])) as Record<WorkType, MarkedCell>;
  }
  return recommended;
}

export function parseModelProtocol(text: string): ModelProtocol {
  const tables = markdownTables(text);
  const recommended = cellsTable(tables) ?? rowsTable(tables);
  if (!recommended) throw new Error('the model protocol has no Recommended choices table');
  const missing = ROLES.filter((r) => !recommended[r]);
  if (missing.length) throw new Error(`the Recommended choices table has no row for ${missing.join(', ')}`);
  return { recommended, measuredReleases: measuredReleases(text) };
}

/**
 * A role's marked cell for a type of work, from a protocol as a result stored it: models eval v1 (uroboros up to 1.3.0)
 * stored one `{ family, effort }` per role, v2 one per type of work. Undefined for anything else.
 */
export function storedCell(stored: unknown, work: WorkType): MarkedCell | undefined {
  const isCell = (x: unknown): x is MarkedCell => !!x && typeof (x as MarkedCell).family === 'string' && typeof (x as MarkedCell).effort === 'string';
  if (isCell(stored)) return stored;
  const cell = stored && typeof stored === 'object' ? (stored as Record<string, unknown>)[work] : undefined;
  return isCell(cell) ? cell : undefined;
}

/** Every cell the role's question marks for some type of work: both columns from 1.4.0, the one row before (twice). */
export const markedCells = (protocol: ModelProtocol, role: Role): MarkedCell[] => WORK_TYPES.map((w) => protocol.recommended[role][w]);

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
