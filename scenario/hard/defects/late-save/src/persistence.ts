import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Listing } from './domain.ts';
import { csvRows, formatListingsCsv, readListingsCsv, splitCsvLine } from './listing-csv.ts';
import { formatListingsJsonl, parseListingsJsonl } from './listing-jsonl.ts';
import { seededStore, type Store } from './store.ts';

/** The stored listings live in this directory: `DATA_DIR`, or `data` in the working directory. */
export const dataDir = (): string => process.env.DATA_DIR ?? 'data';
export const V1_FILE = 'listings.csv';
export const V2_FILE = 'listings.jsonl';
export const REJECTS_FILE = 'listings.rejects.csv';

/** Once `npm run migrate` has written v2, v2 is the stored data; until then, v1. */
export const isMigrated = (dir: string): boolean => existsSync(join(dir, V2_FILE));

/** What the server has always done with a v1 line it cannot read: say so on stderr. */
export const warnUnreadable = (file: string, line: string): void => console.warn(`skipped an unreadable row of ${file}: ${line}`);

/** The listings stored in `dir`, in file order; undefined when nothing is stored there yet. A v1 line that cannot be read is skipped and handed to `onUnreadable`. */
export function storedListings(dir: string, onUnreadable: (file: string, line: string) => void = warnUnreadable): Listing[] | undefined {
  if (isMigrated(dir)) return parseListingsJsonl(readFileSync(join(dir, V2_FILE), 'utf8'));
  const file = join(dir, V1_FILE);
  if (!existsSync(file)) return undefined;
  const { listings, unreadable } = readListingsCsv(readFileSync(file, 'utf8'));
  for (const line of unreadable) onUnreadable(file, line);
  return listings;
}

/** The ids of the rows the migration set apart in the rejects file: never given to a new listing either (D6). */
function setApartIds(dir: string): string[] {
  const file = join(dir, REJECTS_FILE);
  return existsSync(file) ? csvRows(readFileSync(file, 'utf8')).map((line) => (splitCsvLine(line) ?? line.split(','))[0] ?? '') : [];
}

/** The seed's users and orders, with the stored listings in place of the seed's when there are any. */
export function loadStore(dir: string): Store {
  const store = seededStore();
  const listings = storedListings(dir);
  if (!listings) return store;
  store.listings.clear();
  for (const listing of listings) store.listings.set(listing.id, listing);
  store.reserveIds([...listings.map((l) => l.id), ...setApartIds(dir)]);
  return store;
}

/** Writes `text` to `file` whole or not at all: to a temporary file, then renamed over it. */
export function writeWhole(file: string, text: string): void {
  const partial = `${file}.tmp`;
  writeFileSync(partial, text);
  renameSync(partial, file);
}

/** v2 with the listings it does not hold yet added at the end: the stored lines keep their place. */
function withNewListings(file: string, listings: Iterable<Listing>): string {
  const stored = parseListingsJsonl(readFileSync(file, 'utf8'));
  const known = new Set(stored.map((l) => l.id));
  return formatListingsJsonl([...stored, ...[...listings].filter((l) => !known.has(l.id))]);
}

/** Writes the listings of the store to `dir`, in v2 once the data is migrated, in v1 before. */
export function saveListings(dir: string, store: Store): void {
  mkdirSync(dir, { recursive: true });
  if (isMigrated(dir)) writeWhole(join(dir, V2_FILE), withNewListings(join(dir, V2_FILE), store.listings.values()));
  else writeFileSync(join(dir, V1_FILE), formatListingsCsv(store.listings.values()));
}
