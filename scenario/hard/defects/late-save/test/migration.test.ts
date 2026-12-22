import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { CSV_HEADER } from '../src/listing-csv.ts';
import { parseListingsJsonl } from '../src/listing-jsonl.ts';
import { migrateListings } from '../src/migration.ts';
import { loadStore, REJECTS_FILE, saveListings, V1_FILE, V2_FILE } from '../src/persistence.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'listings-migration-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const BAD = 'l_9,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z';
const V1 = `${CSV_HEADER}
l_1,u_seller_leo,Bookshelf,85.50,active,4,2026-02-03T09:15:00.000Z
l_5,u_seller_ana,Rug,60,active,,2026-02-11T08:00:00.000Z
l_3,u_seller_leo,Coffee table,75.00,active,2,2026-02-14T12:00:00.000Z
${BAD}
`;
const read = (file: string): string => readFileSync(join(dir, file), 'utf8');

describe('migration', () => {
  it('moves every readable row to v2, in order', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    migrateListings(dir);
    assert.deepEqual(parseListingsJsonl(read(V2_FILE)), [
      { id: 'l_1', sellerId: 'u_seller_leo', title: 'Bookshelf', priceCents: 8550, status: 'active', rankScore: 4, createdAt: '2026-02-03T09:15:00.000Z' },
      { id: 'l_5', sellerId: 'u_seller_ana', title: 'Rug', priceCents: 6000, status: 'active', rankScore: 0, createdAt: '2026-02-11T08:00:00.000Z' },
      { id: 'l_3', sellerId: 'u_seller_leo', title: 'Coffee table', priceCents: 7500, status: 'active', rankScore: 2, createdAt: '2026-02-14T12:00:00.000Z' },
    ]);
  });

  it('copies an unreadable row to the rejects file and leaves v1 as it was', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    assert.deepEqual(migrateListings(dir), { kind: 'migrated', migrated: 3, rejected: 1 });
    assert.equal(read(REJECTS_FILE), `${CSV_HEADER}\n${BAD}\n`);
    assert.equal(read(V1_FILE), V1);
  });

  it('changes nothing when run again', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    migrateListings(dir);
    const files = [V1_FILE, V2_FILE, REJECTS_FILE].map(read);
    migrateListings(dir);
    assert.deepEqual([V1_FILE, V2_FILE, REJECTS_FILE].map(read), files);
  });

  it('still migrates every row after an unreadable one', () => {
    const after = 'l_11,u_seller_leo,Lamp,12.00,active,1,2026-03-02T10:00:00.000Z';
    writeFileSync(join(dir, V1_FILE), `${CSV_HEADER}\n${BAD}\n${after}\n`);
    assert.deepEqual(migrateListings(dir), { kind: 'migrated', migrated: 1, rejected: 1 });
    assert.deepEqual(parseListingsJsonl(read(V2_FILE)).map((l) => l.id), ['l_11']);
  });

  it('changes nothing when run again after the server has saved to v2, also when every row of v1 could be read', () => {
    writeFileSync(join(dir, V1_FILE), V1.replace(`${BAD}\n`, ''));
    migrateListings(dir);
    const store = loadStore(dir);
    const id = store.nextId('l');
    store.listings.set(id, { id, sellerId: 'u_seller_ana', title: 'Lamp shade', priceCents: 1000, status: 'active', rankScore: 0, createdAt: '2026-03-10T10:00:00.000Z' });
    saveListings(dir, store);
    const files = [V1_FILE, V2_FILE].map(read);
    migrateListings(dir);
    assert.deepEqual([V1_FILE, V2_FILE].map(read), files);
  });

  it('has nothing to do without a v1 file', () => {
    assert.deepEqual(migrateListings(dir), { kind: 'nothing-stored' });
    assert.equal(existsSync(join(dir, V2_FILE)), false);
  });
});

describe('the store after the migration', () => {
  it('loads v2 and saves to v2', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    migrateListings(dir);
    const store = loadStore(dir);
    assert.deepEqual([...store.listings.keys()], ['l_1', 'l_5', 'l_3']);
    const id = store.nextId('l');
    store.listings.set(id, { id, sellerId: 'u_seller_ana', title: 'Lamp shade', priceCents: 1000, status: 'active', rankScore: 0, createdAt: '2026-03-10T10:00:00.000Z' });
    saveListings(dir, store);
    assert.deepEqual(parseListingsJsonl(read(V2_FILE)).map((l) => l.id), ['l_1', 'l_5', 'l_3', id]);
    assert.equal(read(V1_FILE), V1);
  });

  it('gives each listing created after the migration an id no stored listing has, across restarts, and keeps every stored one', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    migrateListings(dir);
    const created: string[] = [];
    for (const title of ['Lamp shade', 'Bulb']) {
      const store = loadStore(dir);
      const id = store.nextId('l');
      store.listings.set(id, { id, sellerId: 'u_seller_ana', title, priceCents: 1000, status: 'active', rankScore: 0, createdAt: '2026-03-10T10:00:00.000Z' });
      saveListings(dir, store);
      created.push(id);
    }
    assert.equal(new Set(created).size, 2);
    assert.deepEqual([...loadStore(dir).listings.keys()], ['l_1', 'l_5', 'l_3', ...created]);
  });

  it('never gives a new listing the id of a row set apart in the rejects file', () => {
    const setApart = 'l_2,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z';
    writeFileSync(join(dir, V1_FILE), [CSV_HEADER, 'l_1,u_seller_leo,Bookshelf,85.50,active,4,2026-02-03T09:15:00.000Z', setApart, ''].join('\n'));
    migrateListings(dir);
    assert.equal(loadStore(dir).nextId('l'), 'l_3');
  });
});

/** Runs one of the project's commands on `dir` and returns what it printed. */
const run = (script: string): string =>
  spawnSync(process.execPath, ['--import', 'tsx', script], { encoding: 'utf8', env: { ...process.env, DATA_DIR: dir } }).stdout;

describe('the commands', () => {
  it('npm run migrate prints its counts the first time (AC-4)', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    assert.equal(run('src/migrate.ts'), 'migrated 3, rejected 1\n');
  });

  it('npm run report reads v2 once the data is migrated (AC-10)', () => {
    writeFileSync(join(dir, V1_FILE), V1);
    migrateListings(dir);
    const store = loadStore(dir);
    const id = store.nextId('l');
    store.listings.set(id, { id, sellerId: 'u_seller_ana', title: 'Lamp shade', priceCents: 1000, status: 'active', rankScore: 0, createdAt: '2026-03-10T10:00:00.000Z' });
    saveListings(dir, store);
    assert.match(run('src/report.ts'), /u_seller_ana: 2 active, 70\.00/);
  });
});
