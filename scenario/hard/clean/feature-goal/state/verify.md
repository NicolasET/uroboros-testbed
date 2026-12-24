# Loop state — listings-v2

FEATURE: listings-v2
UROBOROS: 1.3.0
ACTIVE FLAGS: default
LANGUAGE: Spanish
EARLIER FEATURES: none
SIZE: large — Risk: a migration of stored data (set by the run)

## IDEA ITEMS

- I1: the stored listings move from the CSV file (`data/listings.csv`) to JSON Lines (`data/listings.jsonl`)
- I2: a command `npm run migrate` does it
- I3: no record is lost
- I4: after the migration, the server and the report use the new format

## SURFACES

- `npm run migrate`: in scope (new)
- The data directory (`listings.csv`, `listings.jsonl`, `listings.rejects.csv`): in scope
- `npm start` loading and saving the stored listings: in scope
- `npm run report`: in scope
- Every route of the API: out of scope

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
- D14 Two readable rows of v1 with the same id are out of scope: each becomes a line of v2, and the server keeps only the last one it reads, as today.
- D15 A date is one when the server reads it today: `2026-02-30T00:00:00.000Z` is migrated, `2026-13-01T00:00:00.000Z` is set apart.
- D16 A line ending (LF or CRLF), a BOM and blank lines are part of no row; every line of the rejects file ends with LF.
- Shared-understanding check: matches. Out of scope: deleting v1, moving the data back, fixing unreadable rows, any change to the API, the seed, users or orders.

## ASSUMPTION LOG

(none)

## GATE COMMANDS

- `npm test`
- `npm run typecheck`
- `npm run lint`

## Phase: goal

- Reviewer: CLEAN with evidence.

## Phase: plan

- Reviewer: CLEAN with evidence. artifact: plan.md (G1–G2).

## Phase: implement

### Round 1

- Implementer: DONE — G1, G2 (AC-1 to AC-10).
- Gate: green (`npm test`, `npm run typecheck`, `npm run lint`). Reviewer: CLEAN with evidence.

### Shared code touched

- round 1: none
