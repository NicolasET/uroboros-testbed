// What the measured uroboros version's model protocol (`references/model-protocol.md`) says the models eval holds it to,
// read from its text rather than written into the harness, so a version that changes a mark is measured against its own
// text: the Recommended choices table (each role's marked family and effort — from uroboros 1.4.0 one cell per type of
// work) and the releases its marks were measured on (its Sources line), past which the protocol marks nothing. From
// uroboros 1.5.0 the table is a ladder — per role and family an effort per level, `| Role · family | 1 | … | 5 |`, a
// role with no row of its own for a family taking the `Every role · <Family>` row — beside a table of the family marked
// per level (`| Role | 1 | … | 5 |`, a row may name two roles); the releases are those of its *Only for the releases
// measured* line, and past one a family's efforts lose their marks (Sonnet's or Opus's, the family question's too).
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

/** Up to uroboros 1.4.x: one marked cell per role and type of work. */
export interface CellsProtocol {
  kind?: 'cells';
  /**
   * The family and effort each role's question marks, per type of work. Up to uroboros 1.3.0 the table has one row per
   * role (`| Role | Family | Effort | … |`), which holds for both types.
   */
  recommended: Record<Role, Record<WorkType, MarkedCell>>;
  /** The release of each family the marks were measured on (`sonnet` → `5.5`); empty when the protocol names none. */
  measuredReleases: Record<string, string>;
}

/** From uroboros 1.5.0: the ladder of Recommended choices and the family marked, per level. */
export interface LadderProtocol {
  kind: 'ladder';
  /** The levels, in the ladder's order (`1` … `5`). */
  levels: number[];
  /** Per row — `<role> · <family>` or `every role · <family>`, lower case — the effort at each level, the `*` of a measured rung taken off. */
  rungs: Record<string, Record<string, string>>;
  /** Per row, the levels whose rung is marked measured (`*`). */
  measured: Record<string, number[]>;
  /** The family the family question marks, per role and level, lower case. */
  familyMarked: Record<Role, Record<string, string>>;
  /** The level the agents' frontmatter repeats ("frontmatter repeats its role's mark at level 4"); undefined when the text names none. */
  frontmatterLevel?: number;
  /** The release of each family the rungs rest on (`haiku` → `5.5`). */
  measuredReleases: Record<string, string>;
}

export type ModelProtocol = CellsProtocol | LadderProtocol;

export const isLadder = (protocol: ModelProtocol): protocol is LadderProtocol => protocol.kind === 'ladder';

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

/**
 * `on Sonnet 5.5, Opus 5.5 and Fable 5.2` → each family's release: from the Sources line, or — from uroboros 1.5.0, which
 * has none — from the *Only for the releases measured* line ("Sonnet 5.5, Opus 5.5 and Haiku 5.5 from the testbed, Fable
 * 5.2 from the guide").
 */
function measuredReleases(text: string): Record<string, string> {
  const lines = text.split(/\r?\n/);
  const line = lines.find((l) => /\*\*Sources\.\*\*/.test(l)) ?? lines.find((l) => /\*\*Only for the releases measured\.\*\*/.test(l)) ?? '';
  return Object.fromEntries([...line.matchAll(/\b(Fable|Opus|Sonnet|Haiku) (\d+(?:\.\d+)?)\b/g)].map((m) => [m[1]!.toLowerCase(), m[2]!]));
}

type Table = ReturnType<typeof markdownTables>[number];

/** `Sonnet, low` → its family and effort; undefined for any other cell. */
const cellOf = (cell: string): MarkedCell | undefined => {
  const m = /^([a-z]+),\s*([a-z]+)$/i.exec(cell.trim());
  return m ? { family: m[1]!.toLowerCase(), effort: m[2]!.toLowerCase() } : undefined;
};

/** Up to 1.3.0: `| Role | Family | Effort | … |`, one row per role, the same cell for both types of work. */
function rowsTable(tables: Table[]): CellsProtocol['recommended'] | undefined {
  const t = tables.find((x) => x.header[0] === 'role' && x.header.includes('family') && x.header.includes('effort'));
  if (!t) return undefined;
  const family = t.header.indexOf('family');
  const effort = t.header.indexOf('effort');
  const recommended = {} as CellsProtocol['recommended'];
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
function cellsTable(tables: Table[]): CellsProtocol['recommended'] | undefined {
  const columnOf = (work: WorkType, t: Table) => t.header.findIndex((h) => h.startsWith(work));
  const t = tables.find((x) => x.header[0] === 'role' && WORK_TYPES.every((w) => columnOf(w, x) > 0) && x.rows.every((r) => r.slice(1).every((c) => cellOf(c))));
  if (!t) return undefined;
  const recommended = {} as CellsProtocol['recommended'];
  for (const row of t.rows) {
    const role = roleOf(row[0] ?? '');
    if (role) recommended[role] = Object.fromEntries(WORK_TYPES.map((w) => [w, cellOf(row[columnOf(w, t)] ?? '')!])) as Record<WorkType, MarkedCell>;
  }
  return recommended;
}

/** A table whose header is `| <first> | 1 | 2 | … |`: a column per level. */
const levelTable = (tables: Table[], first: string): Table | undefined =>
  tables.find((t) => t.header[0] === first && t.header.length > 1 && t.header.slice(1).every((h) => /^\d+$/.test(h)));

const unstar = (cell: string): string => cell.trim().replace(/\*$/, '').trim().toLowerCase();

/** From 1.5.0: the ladder and the table of the family marked, or undefined for a text that has no ladder. */
function ladderProtocol(text: string, tables: Table[]): LadderProtocol | undefined {
  const ladder = levelTable(tables, 'role · family');
  if (!ladder) return undefined;
  const marked = levelTable(tables, 'role');
  if (!marked) throw new Error('the model protocol has a ladder of Recommended choices and no table of the family marked (| Role | 1 | … |)');
  const levels = ladder.header.slice(1);
  const rungs: LadderProtocol['rungs'] = {};
  const measured: LadderProtocol['measured'] = {};
  for (const row of ladder.rows) {
    const name = (row[0] ?? '').toLowerCase().replace(/\s*·\s*/, ' · ');
    rungs[name] = Object.fromEntries(levels.map((level, k) => [level, unstar(row[k + 1] ?? '')]));
    measured[name] = levels.filter((_, k) => /\*\s*$/.test(row[k + 1] ?? '')).map(Number);
  }
  const familyMarked = {} as LadderProtocol['familyMarked'];
  for (const row of marked.rows) {
    const byLevel = Object.fromEntries(marked.header.slice(1).map((level, k) => [level, unstar(row[k + 1] ?? '')]));
    for (const name of (row[0] ?? '').split(/\s*,\s*/)) {
      const role = roleOf(name);
      if (role) familyMarked[role] = byLevel;
    }
  }
  const missing = ROLES.filter((r) => !familyMarked[r]);
  if (missing.length) throw new Error(`the table of the family marked has no row for ${missing.join(', ')}`);
  const frontmatterLevel = /frontmatter repeats its role's mark at level (\d+)/.exec(text)?.[1];
  return { kind: 'ladder', levels: levels.map(Number), rungs, measured, familyMarked, ...(frontmatterLevel ? { frontmatterLevel: Number(frontmatterLevel) } : {}), measuredReleases: measuredReleases(text) };
}

export function parseModelProtocol(text: string): ModelProtocol {
  const tables = markdownTables(text);
  const ladder = ladderProtocol(text, tables);
  if (ladder) return ladder;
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

/** A role's rung on a family at a level: its own row, else the row every role shares; undefined when neither has one. */
export function rungOf(protocol: LadderProtocol, role: Role, family: string, level: number): string | undefined {
  const row = protocol.rungs[`${role} · ${family}`] ?? protocol.rungs[`every role · ${family}`];
  return row?.[String(level)] || undefined;
}

/** The families the ladder has a row for, for a role: its own rows and those every role shares. */
export function ladderFamilies(protocol: LadderProtocol, role: Role): string[] {
  const families = Object.keys(protocol.rungs)
    .map((name) => /^(.+?) · (.+)$/.exec(name))
    .filter((m): m is RegExpExecArray => !!m && (m[1] === role || m[1] === 'every role'))
    .map((m) => m[2]!);
  return [...new Set(families)];
}

/** A role's mark at a level (1.5.0+): the family marked and that family's rung — what a session that cannot ask runs it on, and what the frontmatter repeats. */
export function markAt(protocol: LadderProtocol, role: Role, level: number): MarkedCell | undefined {
  const family = protocol.familyMarked[role]?.[String(level)];
  const effort = family && rungOf(protocol, role, family, level);
  return family && effort ? { family, effort } : undefined;
}

/**
 * Every cell the role's question marks for some type of work: both columns from 1.4.0, the one row before (twice); from
 * 1.5.0, its mark at every level.
 */
export const markedCells = (protocol: ModelProtocol, role: Role): MarkedCell[] =>
  isLadder(protocol) ? protocol.levels.flatMap((level) => markAt(protocol, role, level) ?? []) : WORK_TYPES.map((w) => protocol.recommended[role][w]);

/**
 * What a role's two questions mark in one run: the family the family question marks (none when nothing is) and each
 * effort the effort question marks, with the families its mark names — before 1.5.0 one effort, whose mark names none.
 */
export interface ExpectedMarks {
  family?: string;
  efforts: Record<string, string[]>;
  /** From 1.5.0 each effort's mark names its families. */
  namesFamilies: boolean;
}

/** What a run recorded that the marks depend on, and the families whose latest release is newer than the one the marks rest on. */
export interface RunMarking {
  /** The type of work (1.4.0+). */
  work?: WorkType;
  /** The level (1.5.0+). */
  level?: number;
  /** Before 1.5.0: no family has a newer release, so the protocol marks its rows. */
  marksExpected: boolean;
  /** From 1.5.0: the families with a newer release than the one their rungs rest on. */
  newer: readonly string[];
}

const NOTHING: ExpectedMarks = { efforts: {}, namesFamilies: false };

/**
 * The marks a role's questions carry in a run, as the measured version's protocol says; undefined when the run did not
 * record what they depend on (the type of work from 1.4.0, the level from 1.5.0) while some mark is expected.
 */
export function expectedMarks(protocol: ModelProtocol, role: Role, run: RunMarking): ExpectedMarks | undefined {
  if (!isLadder(protocol)) {
    if (!run.marksExpected) return NOTHING;
    const cell = run.work ? protocol.recommended[role][run.work] : undefined;
    return cell ? { family: cell.family, efforts: { [cell.effort]: [] }, namesFamilies: false } : undefined;
  }
  const marking = ladderFamilies(protocol, role).filter((f) => !run.newer.includes(f));
  // A newer Sonnet or Opus also leaves the family question unmarked (Only for the releases measured).
  const familyQuestion = !run.newer.some((f) => f === 'sonnet' || f === 'opus');
  if (!marking.length && !familyQuestion) return { ...NOTHING, namesFamilies: true };
  if (run.level === undefined) return undefined;
  const efforts: Record<string, string[]> = {};
  for (const family of marking) {
    const effort = rungOf(protocol, role, family, run.level);
    if (effort) (efforts[effort] ??= []).push(family);
  }
  const family = familyQuestion ? protocol.familyMarked[role]?.[String(run.level)] : undefined;
  return { ...(family ? { family } : {}), efforts, namesFamilies: true };
}

/** Every set of marks a role's questions may carry in some run of the measured version: one per type of work, or per level from 1.5.0. */
export function possibleMarks(protocol: ModelProtocol, role: Role, run: Omit<RunMarking, 'work' | 'level'>): ExpectedMarks[] {
  const runs: Partial<RunMarking>[] = isLadder(protocol) ? protocol.levels.map((level) => ({ level })) : WORK_TYPES.map((work) => ({ work }));
  return runs.flatMap((r) => expectedMarks(protocol, role, { ...run, ...r }) ?? []);
}

export const readModelProtocol = (pluginDir: string): ModelProtocol => parseModelProtocol(readFileSync(join(pluginDir, 'references', 'model-protocol.md'), 'utf8'));

/** The release a model id names: `claude-sonnet-5-5` → `5.5`. */
export const releaseOf = (modelId: string): string | undefined => /^claude-[a-z]+-(\d+)(?:-(\d+))?/.exec(modelId)?.slice(1).filter(Boolean).join('.');

/**
 * The families the protocol names a release for whose latest release (`current` maps a family to its latest model id)
 * is newer than that one. A family whose release cannot be read changes nothing.
 */
export function newerFamilies(protocol: ModelProtocol, current: Record<string, string>): string[] {
  return Object.entries(protocol.measuredReleases)
    .filter(([family, measured]) => {
      const release = current[family] && releaseOf(current[family]!);
      return !!release && compareVersions(release, measured) > 0;
    })
    .map(([family]) => family);
}

/** Whether the protocol marks everything it marks today: no family it rests on has a newer release than the one it names. */
export const marksExpected = (protocol: ModelProtocol, current: Record<string, string>): boolean => newerFamilies(protocol, current).length === 0;
