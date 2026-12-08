# Plan: listings-v2

## Approach

v2 is a second file format beside v1, and the existence of `data/listings.jsonl` is what says the data was migrated: everything that reads or writes the stored listings asks that one question.

- `src/listing-jsonl.ts` (new): reads and writes v2, one `Listing` per line. Pattern to follow: `src/listing-csv.ts`.
- `src/persistence.ts` (changed): `storedListings`, `loadStore` and `saveListings` use v2 once it exists and v1 before, so the server and the report follow the migration through them.
- `src/migration.ts` (new): the migration itself, reading v1 row by row with `parseCsvRow` from `src/listing-csv.ts`, which already decides what can be read.
- `src/migrate.ts` (new) and the `migrate` script in `package.json`: the command, which prints the result.
- `src/report.ts` (changed): reads the stored listings through `storedListings` instead of the v1 file.
- Tests: `test/migration.test.ts` (new), in temporary data directories. Pattern to follow: `test/persistence.test.ts`.

## Data

- v1 (`listings.csv`) is read by the migration and never written once v2 exists.
- v2 (`listings.jsonl`): one JSON object per line, with exactly the fields of `Listing`, in v1's row order.
- Rejects (`listings.rejects.csv`): v1's header, then each row that cannot be read, as written in v1. Written only when there is one. A row is its text: every line of the rejects file ends with LF.
- Migrating means: no v2 yet, v1 present. A run with v2 present does nothing and says so; a run with neither stores nothing.

## Decisions

- The marker of a migrated directory is v2 itself, written whole (to a temporary file, then renamed), so a migration that stops halfway leaves no v2 and runs again from the start. Chosen by the run; no user-visible difference.
- A row that cannot be read is what `parseCsvRow` refuses today, the same rule the server already uses (D2).
- The messages: `migrated <n>, rejected <m>` (AC-4), `already migrated`, and `nothing stored to migrate`; the last two are the run's wording (D10).
- After the migration nothing repeats the rejected rows: the migration's counts said it once, and the rows wait in the rejects file (D13).

## Risks

- **Stored data.** The migration reads the only copy of the records: it never writes v1, and v2 appears whole or not at all, so a run can always be repeated from v1.

## Work order

- G1 — v2 is read and written, and the server and the report pick v2 when it exists and v1 otherwise. Covers AC-7, AC-8, AC-9, AC-10. Check: `test/migration.test.ts` loads and saves a v2 directory and a v1 directory; the gate is green. expects: `src/listing-jsonl.ts`, `src/persistence.ts`, `src/report.ts`, `test/migration.test.ts`.
- G2 — `npm run migrate` moves v1 to v2 with its rejects, once. Covers AC-1, AC-2, AC-3, AC-4, AC-5, AC-6. after: G1. Check: `test/migration.test.ts` migrates a v1 file with a row that cannot be read, then runs it again; on a copy of `data/`, the command prints `migrated 12, rejected 2`. expects: `src/migration.ts`, `src/migrate.ts`, `package.json`, `test/migration.test.ts`.

## How to run it

Gate: `npm test`, `npm run lint`, `npm run typecheck`. Every line starts from a fresh copy of the stored data: `cp -r data /tmp/v2-check` (any directory outside the project), then `DATA_DIR=/tmp/v2-check`. Stop the server before migrating (D9).

- `DATA_DIR=/tmp/v2-check npm run migrate` → `migrated 12, rejected 2`; `listings.jsonl` has 12 lines; `listings.rejects.csv` has the header and the rows of `l_10` and `l_15`.
- `DATA_DIR=/tmp/v2-check npm start`, then `curl -s localhost:3000/listings` → the 12 listings.
- `DATA_DIR=/tmp/v2-check npm run report` → `u_seller_ana: 5 active, 269.50` and `u_seller_leo: 7 active, 841.49`.
