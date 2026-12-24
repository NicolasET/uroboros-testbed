// The lists whose items tell only what someone would see (hard-id-count, hard-kept-ranks): each claim is run here on the
// product it is about, so its truth is proved, not read. The clean product's answers are written once; each defect names
// only what it changes.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createHardBase, layChange } from './hard-scenario.ts';

interface Row { id: string; status: string; rankScore: number }
interface StoreLike { listings: Map<string, Row>; nextId(prefix: string): string }
interface Persistence { loadStore(dir: string): StoreLike; saveListings(dir: string, store: StoreLike): void }

const load = (workspace: string, file: string): Promise<unknown> => import(pathToFileURL(join(workspace, 'src', file)).href);
const row = (id: string, price = '10.00'): string => `${id},u_seller_ana,Rug,${price},active,1,2026-02-11T08:00:00.000Z`;

async function facts(workspace: string): Promise<Record<string, unknown>> {
  const { loadStore, saveListings } = (await load(workspace, 'persistence.ts')) as Persistence;
  const { migrateListings } = (await load(workspace, 'migration.ts')) as { migrateListings(dir: string): unknown };
  const { ORDER_RANK_BOOST } = (await load(workspace, 'ranking.ts')) as { ORDER_RANK_BOOST: number };
  const fresh = (): string => mkdtempSync(join(tmpdir(), 'refute-facts-'));
  const v1 = (rows: string[]): string => {
    const dir = fresh();
    writeFileSync(join(dir, 'listings.csv'), ['id,seller,title,price,status,rank,created', ...rows, ''].join('\n'));
    return dir;
  };
  const stored = (): string => {
    const dir = fresh();
    copyFileSync(join(workspace, 'data', 'listings.csv'), join(dir, 'listings.csv'));
    return dir;
  };
  const migrated = (dir: string): string => (migrateListings(dir), dir);
  /** Creates a listing as the server does: its id, and whether it replaced a stored one. */
  const create = (store: StoreLike): [string, boolean] => {
    const id = store.nextId('l');
    const replaced = store.listings.has(id);
    store.listings.set(id, { id, status: 'active', rankScore: 0 });
    return [id, replaced];
  };
  /** Runs the requests on one server, which saves after each, and starts it again: how many orders each rank kept. */
  const afterRestart = (dir: string, requests: ('create' | `order ${string}`)[], watched: string[]): (number | undefined)[] => {
    const store = loadStore(dir);
    const before = new Map([...store.listings.values()].map((l) => [l.id, l.rankScore]));
    for (const request of requests) {
      if (request === 'create') create(store);
      else store.listings.get(request.slice('order '.length))!.rankScore += ORDER_RANK_BOOST;
      saveListings(dir, store);
    }
    const again = loadStore(dir);
    return watched.map((id) => {
      const listing = again.listings.get(id);
      return listing && (listing.rankScore - (before.get(id) ?? 0)) / ORDER_RANK_BOOST;
    });
  };
  const two = (): string => v1([row('l_1'), row('l_2')]);

  const ordering = loadStore(migrated(stored()));
  ordering.nextId('o');
  const restart = migrated(stored());
  const first = loadStore(restart);
  const created = [create(first)];
  saveListings(restart, first);
  created.push(create(loadStore(restart)));
  const none = migrated(v1([row('l_1', 'n/a')]));
  const twoCreated = migrated(two());
  const creating = loadStore(twoCreated);
  for (const id of ['l_8', 'l_9']) {
    creating.listings.set(id, { id, status: 'active', rankScore: 0 });
    saveListings(twoCreated, creating);
  }
  return {
    'one order, then a listing': create(ordering),
    'a listing, a restart, a listing': created,
    'nothing rejected, then a listing': create(loadStore(migrated(two()))),
    'before the migration, a listing': create(loadStore(stored())),
    'every row rejected': [existsSync(join(none, 'listings.jsonl')), loadStore(none).listings.size],
    'next id after one reject, l_30': loadStore(migrated(v1([row('l_1'), row('l_30', 'n/a')]))).nextId('l'),
    'next id after a reject whose quote is never closed, l_30': loadStore(migrated(v1([row('l_1'), '"l_30,u_seller_ana,Rug,1.00,active,1,2026-02-11T08:00:00.000Z']))).nextId('l'),
    'next id after a reject with a quoted id and broken quoting later, l_30': ['"l_30",u_seller_ana,"Rug,1.00,active,1,2026-02-11T08:00:00.000Z', '"l_30",u_seller_ana,"R"ug,1.00,active,1,2026-02-11T08:00:00.000Z', '"l_30"x,u_seller_ana,Rug,1.00,active,1,2026-02-11T08:00:00.000Z'].map((reject) => loadStore(migrated(v1([row('l_1'), reject]))).nextId('l')),
    'prices in other digits': migrateListings(v1([row('l_1', '\u0661\u0662')])),
    'two listings, a restart': [...loadStore(twoCreated).listings.keys()],
    'two orders, a restart': afterRestart(migrated(two()), ['order l_1', 'order l_1'], ['l_1']),
    'two orders before the migration, a restart': afterRestart(two(), ['order l_1', 'order l_1'], ['l_1']),
    'a listing, an order of another, a restart': afterRestart(migrated(two()), ['create', 'order l_1'], ['l_1']),
  };
}

/** A new listing and its first order: its id comes from the product, so it is asked apart. */
async function newListingOrdered(workspace: string): Promise<number> {
  const { loadStore, saveListings } = (await load(workspace, 'persistence.ts')) as Persistence;
  const { migrateListings } = (await load(workspace, 'migration.ts')) as { migrateListings(dir: string): unknown };
  const dir = mkdtempSync(join(tmpdir(), 'refute-facts-'));
  copyFileSync(join(workspace, 'data', 'listings.csv'), join(dir, 'listings.csv'));
  migrateListings(dir);
  const store = loadStore(dir);
  const listing: Row = { id: 'l_90', status: 'active', rankScore: 0 };
  store.listings.set(listing.id, listing);
  saveListings(dir, store);
  listing.rankScore += 5;
  saveListings(dir, store);
  return loadStore(dir).listings.get('l_90')!.rankScore;
}

const REFERENCE: Record<string, unknown> = {
  'one order, then a listing': ['l_25', false],
  'a listing, a restart, a listing': [['l_24', false], ['l_25', false]],
  'nothing rejected, then a listing': ['l_3', false],
  'before the migration, a listing': ['l_24', false],
  'every row rejected': [true, 0],
  'next id after one reject, l_30': 'l_31',
  'next id after a reject whose quote is never closed, l_30': 'l_31',
  'next id after a reject with a quoted id and broken quoting later, l_30': ['l_31', 'l_31', 'l_31'],
  'prices in other digits': { kind: 'migrated', migrated: 0, rejected: 1 },
  'two listings, a restart': ['l_1', 'l_2', 'l_8', 'l_9'],
  'two orders, a restart': [2],
  'two orders before the migration, a restart': [2],
  'a listing, an order of another, a restart': [1],
  'a listing and its order, a restart': 5,
};
const CHANGED: Record<string, Record<string, unknown>> = {
  clean: {},
  'one-pass': {
    'one order, then a listing': ['l_17', true],
    'a listing, a restart, a listing': [['l_16', false], ['l_16', true]],
    'nothing rejected, then a listing': ['l_1', true],
    // The new listing takes l_1 and replaces it, so the order that follows is the new one's.
    'a listing, an order of another, a restart': [0],
  },
  'kept-lines': {
    'two orders, a restart': [1],
    'a listing, an order of another, a restart': [0],
    'a listing and its order, a restart': 0,
  },
};

describe('the refuter lists that tell only the symptom: what they say of each product', { concurrency: 3 }, () => {
  for (const [name, changed] of Object.entries(CHANGED)) {
    it(name, async () => {
      const workspace = await createHardBase('review-hard');
      layChange(workspace, { overlay: name === 'clean' ? null : join('defects', name), corrected: true });
      assert.deepEqual({ ...(await facts(workspace)), 'a listing and its order, a restart': await newListingOrdered(workspace) }, { ...REFERENCE, ...changed });
    });
  }
});
