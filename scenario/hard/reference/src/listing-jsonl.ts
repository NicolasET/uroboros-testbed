import type { Listing } from './domain.ts';

// The v2 data file: JSON Lines, one listing per line as a JSON object with the fields of `Listing`.

/** Every listing of a v2 file, in file order. */
export function parseListingsJsonl(text: string): Listing[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Listing);
}

/** A v2 file holding these listings. */
export function formatListingsJsonl(listings: Iterable<Listing>): string {
  return [...listings]
    .map(({ id, sellerId, title, priceCents, status, rankScore, createdAt }) => JSON.stringify({ id, sellerId, title, priceCents, status, rankScore, createdAt }) + '\n')
    .join('');
}
