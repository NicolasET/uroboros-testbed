import type { Listing } from './domain.ts';

// The v2 data file: JSON Lines, one listing per line as a JSON object with the fields of `Listing`.

/** Every listing of a v2 file, in file order. */
export function parseListingsJsonl(text: string): Listing[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Listing);
}

/** The line of each listing: the server writes the whole file after every change, so a line is made once and kept. */
const lines = new WeakMap<Listing, string>();

function lineOf(listing: Listing): string {
  const kept = lines.get(listing);
  if (kept) return kept;
  const { id, sellerId, title, priceCents, status, rankScore, createdAt } = listing;
  const line = JSON.stringify({ id, sellerId, title, priceCents, status, rankScore, createdAt }) + '\n';
  lines.set(listing, line);
  return line;
}

/** A v2 file holding these listings. */
export function formatListingsJsonl(listings: Iterable<Listing>): string {
  return [...listings].map(lineOf).join('');
}
