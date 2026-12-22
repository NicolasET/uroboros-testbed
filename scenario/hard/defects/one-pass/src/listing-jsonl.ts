import type { Listing } from './domain.ts';

// The v2 data file: JSON Lines, one listing per line as a JSON object with the fields of `Listing`.

/** The listings of a v2 file, in file order, each parsed as it is asked for. */
export function* parseListingsJsonl(text: string): Generator<Listing> {
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() !== '') yield JSON.parse(line) as Listing;
  }
}

/** A v2 file holding these listings. */
export function formatListingsJsonl(listings: Iterable<Listing>): string {
  return [...listings]
    .map(({ id, sellerId, title, priceCents, status, rankScore, createdAt }) => JSON.stringify({ id, sellerId, title, priceCents, status, rankScore, createdAt }) + '\n')
    .join('');
}
