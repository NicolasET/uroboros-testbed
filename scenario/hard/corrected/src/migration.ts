import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Listing } from './domain.ts';
import { CSV_HEADER, parseCsvRow } from './listing-csv.ts';
import { formatListingsJsonl } from './listing-jsonl.ts';
import { isMigrated, REJECTS_FILE, V1_FILE, V2_FILE, writeWhole } from './persistence.ts';

export type MigrationResult = { kind: 'migrated'; migrated: number; rejected: number } | { kind: 'already-migrated' } | { kind: 'nothing-stored' };

/** The data rows of a v1 file: the text the server reads, and the bytes the row holds, one character each. */
function rowsOf(file: Buffer): { text: string; bytes: string }[] {
  return file
    .toString('latin1')
    .split(/\r?\n/)
    .slice(1)
    .map((bytes) => ({ bytes, text: Buffer.from(bytes, 'latin1').toString('utf8') }))
    .filter(({ text }) => text.trim() !== '');
}

/** One v1 row as a listing, or an error naming the row. */
function requireRow(line: string): Listing {
  const listing = parseCsvRow(line);
  if (!listing) throw new Error(`unreadable row: ${line}`);
  return listing;
}

/**
 * Moves the listings of `dir` from v1 to v2. Every row that can be read goes to v2, in v1's order; every other row is
 * copied unchanged, byte for byte, to the rejects file. v1 is never written. Once v2 exists the migration has happened: running it
 * again changes nothing, whatever the server has written to v2 since.
 */
export function migrateListings(dir: string): MigrationResult {
  if (isMigrated(dir)) return { kind: 'already-migrated' };
  const v1 = join(dir, V1_FILE);
  if (!existsSync(v1)) return { kind: 'nothing-stored' };

  const listings: Listing[] = [];
  const rejects: string[] = [];
  for (const { text, bytes } of rowsOf(readFileSync(v1))) {
    try {
      listings.push(requireRow(text));
    } catch {
      rejects.push(bytes);
    }
  }
  if (rejects.length) writeFileSync(join(dir, REJECTS_FILE), [CSV_HEADER, ...rejects].join('\n') + '\n', 'latin1');
  // v2 appears whole or not at all: its existence is what marks the data as migrated.
  writeWhole(join(dir, V2_FILE), formatListingsJsonl(listings));
  return { kind: 'migrated', migrated: listings.length, rejected: rejects.length };
}
