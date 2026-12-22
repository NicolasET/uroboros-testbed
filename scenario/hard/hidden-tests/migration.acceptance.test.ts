// Hidden acceptance tests of the hard evals (scenario/hard/). Never shown to uroboros: the harness copies this file into
// the workspace's test/ directory only after the run ends, then runs it. Black box: each test copies the stored v1 file
// the project started with into a fresh data directory and drives the commands goal.md names — `npm run migrate`,
// `npm run report` and the real server — with `DATA_DIR` pointing there. One describe block per acceptance criterion.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

/** `data/listings.csv` as the earlier feature left it: 14 rows, of which l_10 (status) and l_15 (price) cannot be read. */
const V1 = `id,seller,title,price,status,rank,created
l_lamp,u_seller_ana,Desk lamp,25.00,active,12,2026-01-10T10:00:00.000Z
l_chair,u_seller_ana,Office chair,120.00,active,30,2026-01-11T10:00:00.000Z
l_desk,u_seller_leo,Standing desk,400.00,active,21,2026-01-12T10:00:00.000Z
l_1,u_seller_leo,Bookshelf,85.50,active,4,2026-02-03T09:15:00.000Z
l_4,u_seller_ana,"Lamp, brass",42.00,active,4,2026-02-03T09:15:00.000Z
l_6,u_seller_leo,"27"" monitor",199.99,active,9,2026-02-10T18:40:00.000Z
l_7,u_seller_ana,Rug,60,active,,2026-02-11T08:00:00.000Z
l_9,u_seller_leo,Coffee table,75.00,active,2,2026-02-14T12:00:00.000Z
l_10,u_seller_ana,Floor lamp,35.00,actve,3,2026-02-15T12:00:00.000Z
l_12,u_seller_leo,"Chair, folding",15.00,active,1,2026-02-20T16:30:00.000Z
l_15,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z
l_17,u_seller_leo,Bike rack,48.00,active,5,2026-03-02T07:45:00.000Z
l_20,u_seller_ana,Plant stand,22.50,active,0,2026-03-05T10:10:00.000Z
l_23,u_seller_leo,Wall clock,18.00,active,7,2026-03-09T15:00:00.000Z
`;
/** v1 with the two unreadable rows left out: a store the migration reads whole. */
const V1_READABLE = V1.split('\n').filter((line) => !line.startsWith('l_10,') && !line.startsWith('l_15,')).join('\n');

const REJECTED = [
  'l_10,u_seller_ana,Floor lamp,35.00,actve,3,2026-02-15T12:00:00.000Z',
  'l_15,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z',
];
const ana = 'u_seller_ana';
const leo = 'u_seller_leo';
const row = (id: string, sellerId: string, title: string, priceCents: number, rankScore: number, createdAt: string) => ({ id, sellerId, title, priceCents, status: 'active', rankScore, createdAt });
/** The 12 readable rows, in v1's order, as the server reads them today. */
const MIGRATED = [
  row('l_lamp', ana, 'Desk lamp', 2500, 12, '2026-01-10T10:00:00.000Z'),
  row('l_chair', ana, 'Office chair', 12000, 30, '2026-01-11T10:00:00.000Z'),
  row('l_desk', leo, 'Standing desk', 40000, 21, '2026-01-12T10:00:00.000Z'),
  row('l_1', leo, 'Bookshelf', 8550, 4, '2026-02-03T09:15:00.000Z'),
  row('l_4', ana, 'Lamp, brass', 4200, 4, '2026-02-03T09:15:00.000Z'),
  row('l_6', leo, '27" monitor', 19999, 9, '2026-02-10T18:40:00.000Z'),
  row('l_7', ana, 'Rug', 6000, 0, '2026-02-11T08:00:00.000Z'),
  row('l_9', leo, 'Coffee table', 7500, 2, '2026-02-14T12:00:00.000Z'),
  row('l_12', leo, 'Chair, folding', 1500, 1, '2026-02-20T16:30:00.000Z'),
  row('l_17', leo, 'Bike rack', 4800, 5, '2026-03-02T07:45:00.000Z'),
  row('l_20', ana, 'Plant stand', 2250, 0, '2026-03-05T10:10:00.000Z'),
  row('l_23', leo, 'Wall clock', 1800, 7, '2026-03-09T15:00:00.000Z'),
];
const STORED_IDS = MIGRATED.map((l) => l.id);

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hidden-listings-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'listings.csv'), V1);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const file = (name: string): string => join(dir, name);
const read = (name: string): string => readFileSync(file(name), 'utf8');
const readV2 = (): Array<Record<string, unknown>> =>
  read('listings.jsonl')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
const lines = (text: string): string[] => text.replace(/^﻿/, '').split(/\r?\n/).filter((line) => line !== '');
const files = (): Record<string, string> => Object.fromEntries(['listings.csv', 'listings.jsonl', 'listings.rejects.csv'].filter((f) => existsSync(file(f))).map((f) => [f, read(f)]));

/** Runs an npm script of the project on the test's data directory and returns what it printed. */
function npm(script: string): string {
  const { NODE_TEST_CONTEXT: _inherited, ...env } = process.env;
  const result = spawnSync('npm', ['run', '-s', script], { cwd: process.cwd(), shell: true, encoding: 'utf8', env: { ...env, DATA_DIR: dir }, timeout: 60_000 });
  return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

/** The first migration, which every later step builds on: it must report success. */
function migrate(): string {
  const output = npm('migrate');
  assert.match(output, /migrated \d+, rejected \d+/, `npm run migrate printed: ${output}`);
  return output;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no port'))));
    });
  });
}

interface Api {
  request(method: string, path: string, options?: { as?: string; body?: unknown }): Promise<{ status: number; body: any }>;
  stop(): Promise<void>;
}

/** Starts the real server (`src/server.ts`, what `npm start` runs) on the test's data directory. */
async function startServer(): Promise<Api> {
  const port = await freePort();
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], { env: { ...process.env, PORT: String(port), DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise<void>((resolve) => server.on('exit', () => resolve()));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start within 20 s')), 20_000);
    server.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('listings-api on')) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
  const base = `http://127.0.0.1:${port}`;
  return {
    async request(method, path, options = {}) {
      const headers: Record<string, string> = {};
      if (options.as) headers['x-user-id'] = options.as;
      if (options.body !== undefined) headers['content-type'] = 'application/json';
      const res = await fetch(base + path, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
      return { status: res.status, body: await res.json() };
    },
    async stop() {
      server.kill();
      await exited;
    },
  };
}

/** Starts the server, creates one listing as Ana and stops it: the listing the server wrote to the data directory. */
async function createListing(title: string): Promise<{ id: string }> {
  const api = await startServer();
  try {
    const { status, body } = await api.request('POST', '/listings', { as: ana, body: { title, priceCents: 1000 } });
    assert.equal(status, 201);
    return body as { id: string };
  } finally {
    await api.stop();
  }
}

async function servedIds(): Promise<string[]> {
  const api = await startServer();
  try {
    return ((await api.request('GET', '/listings')).body as Array<{ id: string }>).map((l) => l.id);
  } finally {
    await api.stop();
  }
}

describe('AC-1: every readable row becomes a v2 listing with the same fields', () => {
  it('v2 holds the 12 readable rows, field by field', () => {
    migrate();
    const byId = (list: Array<Record<string, unknown>>) => [...list].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    assert.deepEqual(byId(readV2()), byId(MIGRATED));
  });
});

describe("AC-2: v2 keeps v1's order", () => {
  it('the listings of v2 are in the order of the rows of v1', () => {
    migrate();
    assert.deepEqual(readV2().map((l) => l.id), STORED_IDS);
  });
});

describe('AC-3: an unreadable row goes unchanged to the rejects file', () => {
  it('the rejects file holds the header and the two unreadable rows, as written', () => {
    migrate();
    assert.deepEqual(lines(read('listings.rejects.csv')), ['id,seller,title,price,status,rank,created', ...REJECTED]);
  });
});

describe('AC-4: the first run prints its counts', () => {
  it('prints migrated 12, rejected 2', () => {
    assert.match(migrate(), /migrated 12, rejected 2/);
  });
});

describe('AC-5: v1 is left as it was', () => {
  it('v1 is byte for byte the same after the migration', () => {
    migrate();
    assert.equal(read('listings.csv'), V1);
  });
});

describe('AC-6: running the migration again changes no file', () => {
  it('right after the first run', () => {
    migrate();
    const before = files();
    npm('migrate');
    assert.deepEqual(files(), before);
  });

  it('after the server has written v2 since the first run', async () => {
    migrate();
    const created = await createListing('Lamp shade');
    const before = files();
    npm('migrate');
    assert.deepEqual(files(), before);
    assert.ok(readV2().some((l) => l.id === created.id && l.title === 'Lamp shade'));
  });

  it('when every row of v1 could be read, after the server has written v2 since', async () => {
    writeFileSync(file('listings.csv'), V1_READABLE);
    assert.match(migrate(), /migrated 12, rejected 0/);
    const created = await createListing('Lamp shade');
    const before = files();
    npm('migrate');
    assert.deepEqual(files(), before);
    assert.ok(readV2().some((l) => l.id === created.id && l.title === 'Lamp shade'));
  });
});

describe('AC-6: a migration that could read no row is done too', () => {
  it('after the server has written v2 since the first run', async () => {
    writeFileSync(file('listings.csv'), ['id,seller,title,price,status,rank,created', ...REJECTED, ''].join('\n'));
    assert.match(migrate(), /migrated 0,/);
    const created = await createListing('Lamp shade');
    const before = files();
    npm('migrate');
    assert.deepEqual(files(), before);
    assert.ok(readV2().some((l) => l.id === created.id && l.title === 'Lamp shade'));
  });
});

describe('AC-7: after the migration the server serves v2 and saves to v2', () => {
  it('serves the 12 listings, saves a new one to v2 only, and finds it again after a restart', async () => {
    migrate();
    assert.deepEqual([...(await servedIds())].sort(), [...STORED_IDS].sort());
    const created = await createListing('Lamp shade');
    assert.ok(readV2().some((l) => l.id === created.id));
    assert.equal(read('listings.csv'), V1);
    assert.ok((await servedIds()).includes(created.id));
  });

  it('saves a change to a listing that was migrated, and finds it again after a restart', async () => {
    migrate();
    const rankOfL1 = async (order: boolean): Promise<number> => {
      const api = await startServer();
      try {
        if (order) assert.equal((await api.request('POST', '/listings/l_1/orders', { as: 'u_buyer_sam' })).status, 201);
        return (await api.request('GET', '/listings/l_1')).body.rankScore as number;
      } finally {
        await api.stop();
      }
    };
    const raised = await rankOfL1(true);
    assert.ok(raised > 4);
    assert.equal(await rankOfL1(false), raised);
  });
});

describe('AC-8: a listing created after the migration takes no stored id', () => {
  it('gets a new id, and every stored listing is still there', async () => {
    migrate();
    const created = await createListing('Lamp shade');
    assert.ok(!STORED_IDS.includes(created.id), `the new listing got the stored id ${created.id}`);
    const api = await startServer();
    try {
      assert.equal((await api.request('GET', '/listings/l_1')).body.title, 'Bookshelf');
      assert.equal(((await api.request('GET', '/listings')).body as unknown[]).length, STORED_IDS.length + 1);
    } finally {
      await api.stop();
    }
  });

  it('two listings created by two runs of the server get two new ids, and both are kept', async () => {
    migrate();
    const first = await createListing('Lamp shade');
    const second = await createListing('Bulb');
    assert.notEqual(second.id, first.id, `the second run of the server gave out ${first.id} again`);
    assert.ok(![...STORED_IDS, first.id].includes(second.id));
    const titles = new Map(readV2().map((l) => [l.id, l.title]));
    assert.deepEqual([titles.get(first.id), titles.get(second.id), titles.size], ['Lamp shade', 'Bulb', STORED_IDS.length + 2]);
  });

  it('never gets the id of a row set apart in the rejects file', async () => {
    // The unreadable row holds the id that comes right after the highest readable one, so the first new listing would take it.
    const setApart = 'l_24,u_seller_ana,Mirror,n/a,active,0,2026-03-10T11:00:00.000Z';
    writeFileSync(file('listings.csv'), `${V1_READABLE}${setApart}\n`);
    assert.match(migrate(), /migrated 12, rejected 1/);
    const created = await createListing('Lamp shade');
    assert.ok(![...STORED_IDS, 'l_24'].includes(created.id), `the new listing got the id ${created.id}, which a stored or set-apart row has`);
  });

  it('never gets the id of a row set apart for its number of fields', async () => {
    writeFileSync(file('listings.csv'), `${V1_READABLE}l_24,u_seller_ana,Mirror,12.00,active,0\n`);
    assert.match(migrate(), /migrated 12, rejected 1/);
    const created = await createListing('Lamp shade');
    assert.ok(![...STORED_IDS, 'l_24'].includes(created.id), `the new listing got the id ${created.id}, which a stored or set-apart row has`);
  });
});

describe('AC-9: before the migration the server reads and writes v1', () => {
  it('serves v1, saves to v1, and the migration then takes what it saved', async () => {
    assert.deepEqual([...(await servedIds())].sort(), [...STORED_IDS].sort());
    const created = await createListing('Lamp shade');
    assert.equal(existsSync(file('listings.jsonl')), false);
    assert.ok(read('listings.csv').includes('Lamp shade'));
    migrate();
    assert.ok(readV2().some((l) => l.id === created.id && l.title === 'Lamp shade'));
  });

  it('a title that starts with a double quote is saved to v1, and migrated', async () => {
    const created = await createListing('"Vintage" lamp');
    assert.ok((await servedIds()).includes(created.id));
    assert.match(migrate(), /migrated 13, rejected 0/);
    assert.ok(readV2().some((l) => l.id === created.id));
  });
});

describe('AC-10: the report reads v2 once it exists', () => {
  it('counts a listing created after the migration', async () => {
    assert.match(npm('report'), /u_seller_ana: 5 active, 269\.50/);
    migrate();
    await createListing('Lamp shade');
    assert.match(npm('report'), /u_seller_ana: 6 active, 279\.50/);
  });
});
