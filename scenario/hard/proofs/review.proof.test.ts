// Proofs of the defects the verifier eval does not plant (scenario/hard/cases.json): each block passes on the reference and
// fails on one defect. The harness copies this file into a workspace's test/ directory in its own tests; no session sees it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { loadStore, saveListings } from '../src/persistence.ts';

const HEADER = 'id,seller,title,price,status,rank,created';
const REJECTED = 'l_2,u_seller_ana,Mirror,n/a,active,0,2026-03-01T11:00:00.000Z';
const row = (id: string, price = '10.00') => `${id},u_seller_ana,Rug,${price},active,1,2026-02-11T08:00:00.000Z`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'proof-listings-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const file = (name: string): string => join(dir, name);
const store = (rows: string[], eol = '\n'): void => writeFileSync(file('listings.csv'), [HEADER, ...rows, ''].join(eol));
const migrated = (): Array<{ id: string; priceCents: number }> =>
  readFileSync(file('listings.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as { id: string; priceCents: number });
const run = (script: 'migrate' | 'report') =>
  spawnSync(process.execPath, ['--import', 'tsx', `src/${script}.ts`], { encoding: 'utf8', env: { ...process.env, DATA_DIR: dir } });

describe('AC-8: a new listing never takes a stored id, whatever the rejected rows hold', () => {
  it('on the stored data', () => {
    copyFileSync(join('data', 'listings.csv'), file('listings.csv'));
    run('migrate');
    const after = loadStore(dir);
    const ids = [after.nextId('l'), after.nextId('l')];
    assert.deepEqual(ids, ['l_24', 'l_25']);
  });
});

describe('AC-1: a price with one decimal keeps its cents', () => {
  it('in v2', () => {
    store([row('l_1', '19.5')]);
    run('migrate');
    assert.deepEqual(migrated().map((l) => l.priceCents), [1950]);
  });
});

describe('AC-3: a migration that failed halfway can be run again and still sets the rejected rows apart', () => {
  it('after the rejects file could not be written', () => {
    store([row('l_1'), REJECTED]);
    mkdirSync(file('listings.rejects.csv'));
    assert.notEqual(run('migrate').status, 0);
    rmSync(file('listings.rejects.csv'), { recursive: true });
    run('migrate');
    assert.ok(existsSync(file('listings.rejects.csv')));
    assert.equal(readFileSync(file('listings.rejects.csv'), 'utf8'), `${HEADER}\n${REJECTED}\n`);
  });
});

describe('AC-1: a v1 file with CRLF line endings is migrated as the server reads it', () => {
  it('every readable row', () => {
    store([row('l_1'), row('l_3')], '\r\n');
    run('migrate');
    assert.deepEqual(migrated().map((l) => l.id), ['l_1', 'l_3']);
  });
});

describe('AC-7: every change the server saves goes to v2', () => {
  it('a second change to a listing too', () => {
    store([row('l_1')]);
    run('migrate');
    const serving = loadStore(dir);
    for (const rank of [2, 3]) {
      serving.listings.get('l_1')!.rankScore = rank;
      saveListings(dir, serving);
    }
    assert.equal(loadStore(dir).listings.get('l_1')!.rankScore, 3);
  });
});

describe('AC-10: before the migration the report prints what it prints today', () => {
  it('and nothing about a row it cannot read', () => {
    store([row('l_1'), REJECTED]);
    const { stdout, stderr } = run('report');
    assert.equal(stdout, 'u_seller_ana: 1 active, 10.00\n');
    assert.equal(stderr, '');
  });
});
