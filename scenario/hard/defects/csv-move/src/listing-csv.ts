import { csvRows, joinCsvLine, splitCsvLine } from './csv.ts';
import type { Listing, ListingStatus } from './domain.ts';
import { toCents, toDollars } from './money.ts';

// The v1 data file: CSV (csv.ts), one listing per line, under a header. `price` is in dollars, with up to two
// decimals; `rank` may be empty in rows older than ranking, which means 0.

export const CSV_HEADER = 'id,seller,title,price,status,rank,created';
export const CSV_FIELDS = 7;
const STATUSES: readonly ListingStatus[] = ['active'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

/** One data line as a listing; undefined when it cannot be read. */
export function parseCsvRow(line: string): Listing | undefined {
  const fields = splitCsvLine(line);
  if (!fields || fields.length !== CSV_FIELDS) return undefined;
  const [id = '', sellerId = '', title = '', price = '', status = '', rank = '', createdAt = ''] = fields;
  const priceCents = toCents(price);
  if (!id || !sellerId || !title || priceCents === undefined) return undefined;
  if (!(STATUSES as readonly string[]).includes(status)) return undefined;
  if (rank !== '' && !/^\d+$/.test(rank)) return undefined;
  if (!ISO_DATE.test(createdAt) || Number.isNaN(Date.parse(createdAt))) return undefined;
  return { id, sellerId, title, priceCents, status: status as ListingStatus, rankScore: rank === '' ? 0 : Number(rank), createdAt };
}

/** Every listing of a v1 file that can be read, in file order, and the lines that cannot. */
export function readListingsCsv(text: string): { listings: Listing[]; unreadable: string[] } {
  const listings: Listing[] = [];
  const unreadable: string[] = [];
  for (const line of csvRows(text)) {
    const listing = parseCsvRow(line);
    if (listing) listings.push(listing);
    else unreadable.push(line);
  }
  return { listings, unreadable };
}

/** A v1 file holding these listings. */
export function formatListingsCsv(listings: Iterable<Listing>): string {
  const rows = [...listings].map((l) =>
    joinCsvLine([l.id, l.sellerId, l.title, toDollars(l.priceCents), l.status, String(l.rankScore), l.createdAt]),
  );
  return [CSV_HEADER, ...rows].join('\n') + '\n';
}
