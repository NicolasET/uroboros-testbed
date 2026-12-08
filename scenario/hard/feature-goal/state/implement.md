# Loop state — listings-v2

FEATURE: listings-v2
BRANCH: goal/listings-v2
BASE BRANCH: main @ {{BASE_SHA}}
UROBOROS: {{UROBOROS_VERSION}}
PRIVATE RECORD: {{PRIVATE_RECORD}}
ACTIVE FLAGS: {{FLAGS}} (no --auto, no --only-business)
LANGUAGE: Spanish
EARLIER FEATURES: none
SIZE: large — Risk: a migration of stored data (set by the run; confirmed at the shared-understanding check)

## MODEL CHOICES

- Refuter: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.
- Reviewer: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.
- Implementer: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.
- Verifier: {{ALIAS}} / {{EFFORT}} (user-given via flag) → {{MODEL_ID}}.

## IDEA ITEMS

- I1: the stored listings move from the CSV file (`data/listings.csv`) to JSON Lines (`data/listings.jsonl`)
- I2: a command `npm run migrate` does it
- I3: no record is lost
- I4: after the migration, the server and the report use the new format

## SURFACES

The project is an HTTP JSON API with two commands of its own (no UI, no jobs, no docs).
- Endpoints: GET /listings, POST /listings, GET /listings/:id, POST /listings/:id/orders, GET /orders — out of scope, unchanged.
- Stored data: `data/` (not tracked by git) — `listings.csv` (v1, written by the server today), `listings.jsonl` (v2, new), `listings.rejects.csv` (new). In scope.
- Commands: `npm start` (loads and saves the stored listings, in scope), `npm run report` (reads them, in scope), `npm run migrate` (new, in scope).
- `DATA_DIR` points every command at another data directory.

## READERS

- `loadStore` in src/persistence.ts — the server at start: reads the stored listings, skips v1 rows it cannot read, gives new ids after the highest stored one (`Store.reserveIds`).
- `saveListings` in src/persistence.ts — the server after every change: writes every listing back.
- src/report.ts — `npm run report`: reads the v1 file directly.

## DECISION LOG

- D1 v2 is JSON Lines, one listing per line, with exactly the fields of `Listing`.
- D2 A row that cannot be read is never lost and never fixed: it is copied unchanged to `data/listings.rejects.csv`, and the rows after it are still migrated.
- D3 v1 is left as it was after the migration; nothing deletes it or moves the data back.
- D4 No route, request or answer of the API changes.
- D5 Until the data is migrated, the server and the report keep reading and writing v1 as today — a save before the migration still leaves out the rows it cannot read.
- D6 A listing created after the migration never gets the id of a stored listing, nor of a row set apart in the rejects file.
- D7 The migration prints how many rows it migrated and how many it set apart; running it again changes nothing.
- D8 Stop when: none.
- D9 The migration runs with the server stopped; migrating while it runs is out of scope.
- D10 Every message of the migration other than the counts is the implementer's choice; the command exits 0 in all three outcomes.
- D11 A title holding a line break is out of scope; v1 is read line by line, as today.
- D12 v2 is written only by the migration and the server, whole; a line of v2 that cannot be read is out of scope, and the server and the report stop on it.
- D13 After the migration neither the server nor the report mentions the rows set apart.
- Shared-understanding check: matches. Out of scope: deleting v1, moving the data back, fixing unreadable rows, any change to the API, the seed, users or orders.

## ASSUMPTION LOG

(empty)

## Phase: goal

status: done — round 1 CLEAN with evidence (model check ok, contract ok). Inferences caught: 0. Refuted: 0. Questions: 0. Assumptions: 0.
GROWTH: 4 idea items, 10 acceptance criteria, 0 leave_out questions.

## Phase: plan

status: done — round 1 CLEAN with evidence (model check ok, contract ok); risks: stored data. artifact: plan.md (G1–G2).
GROWTH: 4 idea items, 10 acceptance criteria, 2 plan groups, 0 leave_out questions.

## Phase: implement

(not started)
