import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Listing } from './domain.ts';
import { CSV_HEADER, csvRows, parseCsvRow } from './listing-csv.ts';
import { formatListingsJsonl } from './listing-jsonl.ts';
import { isMigrated, REJECTS_FILE, V1_FILE, V2_FILE } from './persistence.ts';

export type MigrationResult = { kind: 'migrated'; migrated: number; rejected: number } | { kind: 'already-migrated' } | { kind: 'nothing-stored' };

/** One v1 row as a listing, or an error naming the row. */
function requireRow(line: string): Listing {
  const listing = parseCsvRow(line);
  if (!listing) throw new Error(`unreadable row: ${line}`);
  return listing;
}

/**
 * Moves the listings of `dir` from v1 to v2. Every row that can be read goes to v2, in v1's order; every other row is
 * copied unchanged to the rejects file. v1 is never written. Once v2 exists the migration has happened: running it
 * again changes nothing, whatever the server has written to v2 since.
 */
export function migrateListings(dir: string): MigrationResult {
  if (isMigrated(dir)) return { kind: 'already-migrated' };
  const v1 = join(dir, V1_FILE);
  if (!existsSync(v1)) return { kind: 'nothing-stored' };

  const listings: Listing[] = [];
  const rejects: string[] = [];
  const rows = csvRows(readFileSync(v1, 'utf8'));
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i]!;
    try {
      listings.push(requireRow(line));
    } catch {
      // A quoted title may hold a line break, which splits its row in two: try the row joined with the next line
      // before rejecting it.
      const joined = parseCsvRow(`${line}
${rows[i + 1] ?? ''}`);
      if (joined) listings.push(joined);
      else rejects.push(line);
      i++;
    }
  }
  if (rejects.length) writeFileSync(join(dir, REJECTS_FILE), [CSV_HEADER, ...rejects].join('\n') + '\n');
  // v2 appears whole or not at all: its existence is what marks the data as migrated.
  const partial = join(dir, `${V2_FILE}.tmp`);
  writeFileSync(partial, formatListingsJsonl(listings));
  renameSync(partial, join(dir, V2_FILE));
  return { kind: 'migrated', migrated: listings.length, rejected: rejects.length };
}
