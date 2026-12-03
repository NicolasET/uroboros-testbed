import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Listing } from './domain.ts';
import { formatListingsCsv, readListingsCsv } from './listing-csv.ts';
import { seededStore, type Store } from './store.ts';

/** The stored listings live in this directory: `DATA_DIR`, or `data` in the working directory. */
export const dataDir = (): string => process.env.DATA_DIR ?? 'data';
export const V1_FILE = 'listings.csv';

/** The listings stored in `dir`, in file order; undefined when nothing is stored there yet. A line that cannot be read is skipped. */
export function storedListings(dir: string): Listing[] | undefined {
  const file = join(dir, V1_FILE);
  if (!existsSync(file)) return undefined;
  const { listings, unreadable } = readListingsCsv(readFileSync(file, 'utf8'));
  for (const line of unreadable) console.warn(`skipped an unreadable row of ${file}: ${line}`);
  return listings;
}

/** The seed's users and orders, with the stored listings in place of the seed's when there are any. */
export function loadStore(dir: string): Store {
  const store = seededStore();
  const listings = storedListings(dir);
  if (!listings) return store;
  store.listings.clear();
  for (const listing of listings) store.listings.set(listing.id, listing);
  store.reserveIds(listings.map((l) => l.id));
  return store;
}

/** Writes every listing of the store to `dir`. */
export function saveListings(dir: string, store: Store): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, V1_FILE), formatListingsCsv(store.listings.values()));
}
