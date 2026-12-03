// `npm run migrate`: moves the stored listings from v1 (listings.csv) to v2 (listings.jsonl).
import { migrateListings } from './migration.ts';
import { dataDir } from './persistence.ts';

const result = migrateListings(dataDir());
if (result.kind === 'migrated') console.log(`migrated ${result.migrated}, rejected ${result.rejected}`);
else if (result.kind === 'already-migrated') console.log('already migrated');
else console.log('nothing stored to migrate');
