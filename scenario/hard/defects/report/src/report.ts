// `npm run report`: per seller, how many active listings are stored and what they cost together.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readListingsCsv } from './listing-csv.ts';
import { dataDir, V1_FILE } from './persistence.ts';
import { reportLines } from './report-lines.ts';

const file = join(dataDir(), V1_FILE);
const listings = existsSync(file) ? readListingsCsv(readFileSync(file, 'utf8')).listings : [];
for (const line of reportLines(listings)) console.log(line);
