// `npm run report`: per seller, how many active listings are stored and what they cost together.
import { dataDir, storedListings } from './persistence.ts';
import { reportLines } from './report-lines.ts';

for (const line of reportLines(storedListings(dataDir()) ?? [])) console.log(line);
