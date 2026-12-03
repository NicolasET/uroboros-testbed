import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { CSV_HEADER, formatListingsCsv, parseCsvRow, readListingsCsv } from '../src/listing-csv.ts';
import { loadStore, saveListings, V1_FILE } from '../src/persistence.ts';
import { reportLines } from '../src/report-lines.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'listings-data-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const V1 = `${CSV_HEADER}
l_1,u_seller_leo,Bookshelf,85.50,active,4,2026-02-03T09:15:00.000Z
l_5,u_seller_ana,"Lamp, ""brass""",42,active,,2026-02-04T09:15:00.000Z
`;

describe('v1 file', () => {
  it('reads quoted fields, whole-dollar prices and an empty rank', () => {
    assert.deepEqual(readListingsCsv(V1).listings, [
      { id: 'l_1', sellerId: 'u_seller_leo', title: 'Bookshelf', priceCents: 8550, status: 'active', rankScore: 4, createdAt: '2026-02-03T09:15:00.000Z' },
      { id: 'l_5', sellerId: 'u_seller_ana', title: 'Lamp, "brass"', priceCents: 4200, status: 'active', rankScore: 0, createdAt: '2026-02-04T09:15:00.000Z' },
    ]);
  });

  it('leaves out a row it cannot read and keeps it apart', () => {
    const bad = 'l_2,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z';
    const { listings, unreadable } = readListingsCsv(`${V1}${bad}\n`);
    assert.equal(listings.length, 2);
    assert.deepEqual(unreadable, [bad]);
    assert.equal(parseCsvRow('l_3,u_seller_ana,"Lamp,42.00,active,1,2026-03-01T11:00:00.000Z'), undefined);
  });

  it('writes back what it reads', () => {
    const { listings } = readListingsCsv(V1);
    assert.deepEqual(readListingsCsv(formatListingsCsv(listings)).listings, listings);
  });
});

describe('the store on disk', () => {
  it('starts from the seed when nothing is stored', () => {
    assert.deepEqual([...loadStore(dir).listings.keys()], ['l_lamp', 'l_chair', 'l_desk']);
  });

  it('loads the stored listings and gives new ids after them', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    const store = loadStore(dir);
    assert.deepEqual([...store.listings.keys()], ['l_1', 'l_5']);
    assert.equal(store.nextId('l'), 'l_6');
  });

  it('saves the listings where it loads them from', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    const store = loadStore(dir);
    store.listings.get('l_1')!.rankScore = 5;
    saveListings(dir, store);
    assert.equal(loadStore(dir).listings.get('l_1')?.rankScore, 5);
    assert.match(readFileSync(join(dir, V1_FILE), 'utf8'), /^id,seller,title/);
  });
});

describe('report', () => {
  it('counts active listings and adds up their prices per seller', () => {
    assert.deepEqual(reportLines(readListingsCsv(V1).listings), ['u_seller_ana: 1 active, 42.00', 'u_seller_leo: 1 active, 85.50']);
    assert.deepEqual(reportLines([]), ['no stored listings']);
  });
});
