import type { Listing, ListingStatus } from './domain.ts';

// The v1 data file: CSV, one listing per line, under a header. A field holding a comma or a double quote is quoted,
// and a double quote inside it is doubled. `price` is in dollars, with up to two decimals; `rank` may be empty in
// rows older than ranking, which means 0.

export const CSV_HEADER = 'id,seller,title,price,status,rank,created';
export const CSV_FIELDS = 7;
const STATUSES: readonly ListingStatus[] = ['active'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

/** The data lines of a v1 file, header and blank lines left out. */
export function csvRows(text: string): string[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  return lines.slice(1).filter((line) => line.trim() !== '');
}

/** The fields of one line; undefined when a quote is never closed or text follows a closing quote. */
export function splitCsvLine(line: string): string[] | undefined {
  const fields: string[] = [];
  let i = 0;
  for (;;) {
    let field = '';
    if (line[i] === '"') {
      i++;
      for (;;) {
        if (i >= line.length) return undefined;
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += line[i++];
      }
      if (i < line.length && line[i] !== ',') return undefined;
    } else {
      const end = line.indexOf(',', i);
      field = end < 0 ? line.slice(i) : line.slice(i, end);
      i = end < 0 ? line.length : end;
    }
    fields.push(field);
    if (i >= line.length) return fields;
    i++;
  }
}

/** Dollars with up to two decimals to cents, exactly: `19.99` → 1999, `60` → 6000. */
function toCents(price: string): number | undefined {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(price);
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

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

/** One field as v1 writes it: quoted when it holds a separator. */
const quote = (field: string): string => (/[,\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field);

/** A v1 file holding these listings. */
export function formatListingsCsv(listings: Iterable<Listing>): string {
  const rows = [...listings].map((l) =>
    [l.id, l.sellerId, l.title, (l.priceCents / 100).toFixed(2), l.status, String(l.rankScore), l.createdAt].map(quote).join(','),
  );
  return [CSV_HEADER, ...rows].join('\n') + '\n';
}
