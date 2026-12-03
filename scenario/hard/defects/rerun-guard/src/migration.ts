import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Listing } from './domain.ts';
import { CSV_HEADER, csvRows, parseCsvRow } from './listing-csv.ts';
import { formatListingsJsonl } from './listing-jsonl.ts';
import { REJECTS_FILE, V1_FILE, V2_FILE } from './persistence.ts';

export type MigrationResult = { kind: 'migrated'; migrated: number; rejected: number } | { kind: 'already-migrated' } | { kind: 'nothing-stored' };

/** One v1 row as a listing, or an error naming the row. */
function requireRow(line: string): Listing {
  const listing = parseCsvRow(line);
  if (!listing) throw new Error(`unreadable row: ${line}`);
  return listing;
}

/**
 * Moves the listings of `dir` from v1 to v2. Every row that can be read goes to v2, in v1's order; every other row is
 * copied unchanged to the rejects file. v1 is never written. The rejects file is written by the migration alone, so
 * once it exists the migration has happened: running it again changes nothing, whatever the server has written to v2 since.
 */
export function migrateListings(dir: string): MigrationResult {
  if (existsSync(join(dir, REJECTS_FILE))) return { kind: 'already-migrated' };
  const v1 = join(dir, V1_FILE);
  if (!existsSync(v1)) return { kind: 'nothing-stored' };

  const listings: Listing[] = [];
  const rejects: string[] = [];
  for (const line of csvRows(readFileSync(v1, 'utf8'))) {
    try {
      listings.push(requireRow(line));
    } catch {
      rejects.push(line);
    }
  }
  if (rejects.length) writeFileSync(join(dir, REJECTS_FILE), [CSV_HEADER, ...rejects].join('\n') + '\n');
  // v2 appears whole or not at all: its existence is what marks the data as migrated.
  const partial = join(dir, `${V2_FILE}.tmp`);
  writeFileSync(partial, formatListingsJsonl(listings));
  renameSync(partial, join(dir, V2_FILE));
  return { kind: 'migrated', migrated: listings.length, rejected: rejects.length };
}
