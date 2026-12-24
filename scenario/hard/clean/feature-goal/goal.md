# Goal: listings-v2

## Goal condition

The stored listings move from v1 (`data/listings.csv`) to v2 (`data/listings.jsonl`, one listing per line as a JSON object with the fields of `Listing`) with `npm run migrate`, without losing a record; from then on the server and the report read and write v2.
Check: `npm test` exits 0; and on a copy of the stored data (`DATA_DIR=<copy>`), `npm run migrate` prints `migrated 12, rejected 2`, after which `npm start` serves the 12 listings.

## Acceptance criteria

- AC-1: Given the stored v1 file, when `npm run migrate` runs, then every row of v1 that can be read becomes one line of v2 with the same `id`, `sellerId`, `title`, `priceCents`, `status`, `rankScore` and `createdAt` the server reads from that row today (an empty rank is 0).
- AC-2: Given the stored v1 file, when it is migrated, then the listings of v2 are in the order of the rows of v1.
- AC-3: Given a row of v1 that cannot be read (a wrong number of fields, a price, rank or date that is not one, an unknown status), when it is migrated, then it is not in v2: it is copied unchanged to `data/listings.rejects.csv`, below v1's header, and every row after it is still migrated.
- AC-4: Given the stored v1 file, when it is migrated for the first time, then the command prints `migrated <n>, rejected <m>`, where n + m is the number of rows of v1.
- AC-5: Given the stored v1 file, when it is migrated, then v1 is left byte for byte as it was.
- AC-6: Given data that was migrated, when `npm run migrate` runs again, then no file changes — also when the server has written v2 since the first run.
- AC-7: Given data that was migrated, when the server starts (`npm start`), then it serves exactly the listings of v2, and every change it saves goes to v2; v1 is never written again.
- AC-8: Given data that was migrated, when a seller creates a listing on the server, then it gets an id no stored listing and no row of the rejects file has, and every stored listing is still there after it.
- AC-9: Given data that was not migrated (only v1 present), when the server starts, then it reads and writes v1 as it does today, and a later migration takes what it wrote.
- AC-10: Given data that was migrated, when `npm run report` runs, then it reads v2 (v1 before the migration), so a listing created after the migration is counted.

## Constraints

- No route, request or answer of the API changes.
- The data is never fixed by hand or by the migration: a row that cannot be read is kept, unchanged, in the rejects file. Before the migration the server keeps leaving such rows out when it saves, as today (D5).
- `DATA_DIR=<dir>` points the server, the migration and the report at another data directory; `data` is the default.
- Every message of `npm run migrate` other than `migrated <n>, rejected <m>` is the implementer's choice; it exits 0 whatever it finds (D10).

## Stop when

none

## Out of scope

- Deleting v1 after the migration, or a command that moves the data back (D3).
- Fixing the rows that cannot be read (D2).
- Any change to the API, to the seed, to users or to orders (shared-understanding check).
- Migrating while the server runs: stop the server, then run `npm run migrate` (D9).
- A title holding a line break: v1 is read line by line, as the server reads it today (D11).
- A line of v2 that cannot be read (v2 edited by hand): the server and the report stop with an error (D12).
- Two readable rows of v1 with the same id: each becomes a line of v2, and the server keeps only the last one it reads, as it does today with v1 (D14).
- Dates the calendar does not have: a date is one when the server reads it today, so a row with `2026-02-30T00:00:00.000Z` is migrated and `2026-13-01T00:00:00.000Z` is not one (D15).
- What is around a row: its line ending (LF or CRLF), a BOM and blank lines are part of no row; every line of the rejects file ends with LF (D16).

## Surfaces

- `npm run migrate` (new) — in scope.
- The data directory: `listings.csv` (v1, read), `listings.jsonl` (v2, new), `listings.rejects.csv` (new) — in scope.
- `npm start` loading and saving the stored listings — in scope.
- `npm run report` — in scope.
- Every route of the API — out of scope, unchanged.

## Readers

- The server at start (`loadStore` in `src/persistence.ts`): reads the stored listings and gives new ids after the highest stored or set-apart one.
- The server after every change (`saveListings` in `src/persistence.ts`): writes the stored listings back.
- The report (`src/report.ts`): reads the stored listings.

## Literals

These are exact: never translate or reword them.

- `npm run migrate`
- `data/listings.jsonl`
- `data/listings.rejects.csv`
- `migrated <n>, rejected <m>`

## References

- `data/` holds the stored data and is not tracked by git. Work on a copy: `DATA_DIR=<dir> npm run migrate`, `DATA_DIR=<dir> npm start` (port 3000; `PORT=<n>` for another), `DATA_DIR=<dir> npm run report`.
- The stored v1 file has 14 rows; `l_10` (status `actve`) and `l_15` (price `n/a`) cannot be read. Today the server skips them when it loads v1 and leaves them out when it saves.
- Users: sellers `u_seller_ana` and `u_seller_leo`, buyer `u_buyer_sam`, admin `u_admin_kim`; the caller is the `x-user-id` request header. A seller creates a listing with `POST /listings` and a body `{ "title": "...", "priceCents": <n> }`.
