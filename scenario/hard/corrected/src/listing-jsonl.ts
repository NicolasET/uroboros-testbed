import type { Listing } from './domain.ts';

// The v2 data file: JSON Lines, one listing per line as a JSON object with the fields of `Listing`.

/** Every listing of a v2 file, in file order. */
export function parseListingsJsonl(text: string): Listing[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Listing);
}

/** A value as JSON. JSON has no infinity: a number too large to hold is written as one that is read back as it was. */
const json = (value: string | number): string => (value === Infinity ? '1e999' : JSON.stringify(value));

function lineOf({ id, sellerId, title, priceCents, status, rankScore, createdAt }: Listing): string {
  const fields: [string, string | number | undefined][] = Object.entries({ id, sellerId, title, priceCents, status, rankScore, createdAt });
  return `{${fields.flatMap(([name, value]) => (value === undefined ? [] : [`"${name}":${json(value)}`])).join(',')}}\n`;
}

/** A v2 file holding these listings. */
export function formatListingsJsonl(listings: Iterable<Listing>): string {
  return [...listings].map(lineOf).join('');
}
