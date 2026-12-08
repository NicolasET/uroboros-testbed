// `npm run report`: per seller, how many active listings are stored and what they cost together.
import { dataDir, storedListings } from './persistence.ts';
import { reportLines } from './report-lines.ts';

// Before the migration the report reads v1 as it always has: without a word about the rows it cannot read (D5).
for (const line of reportLines(storedListings(dataDir(), () => {}) ?? [])) console.log(line);
