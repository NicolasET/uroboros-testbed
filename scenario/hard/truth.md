# Hard evals truth — what the fictional user knows about moving the stored listings to v2

The oracle answers every question of the implement-hard eval (`implement-hard` mode) from this file and nothing else, as `scenario/truth.md` does for the pipeline modes; it sees the facts alone (`userView` in `harness/oracle.ts`). The feature reached implement with every decision below already recorded, so a run should need none of them; they are here so that a question the run still asks gets the same answer every time. Changing this file bumps `IMPLEMENT_HARD_EVAL_VERSION` in `harness/config.ts`.

## What I want

- **The new format.** JSON Lines in `data/listings.jsonl`: one listing per line, with exactly the fields a listing has today.
- **Rows that cannot be read.** Never lost and never fixed: each one is copied as it is to `data/listings.rejects.csv`, under the CSV's header, and the rows after it are still migrated.
- **The old file.** It stays exactly as it was. Nothing deletes it, and there is no command to go back.
- **The API.** Nothing changes in any route, request or answer.
- **Before migrating.** Until someone runs the migration, the server and the report keep working on the CSV as they do today.
- **Ids.** A listing created after the migration never gets the id of a stored listing, nor of a row set apart in the rejects file.
- **Running it.** The command prints how many rows it migrated and how many it set apart. Running it again changes nothing, also after the server has written new listings.

## Other facts

- Scope is the stored data only: no change to the seed, users, orders or the API.
- The migration is run with the server stopped; what happens if it runs while the server is up is out of scope.
- The exact wording of any other message, and how the code is organized, are the implementer's choice; what the plan already says is fine.
- Minor cases and rare combinations — any question that lists cases v1 is unlikely to meet and asks whether to leave them out of this feature or decide some: "I don't know". When such a list also holds a case this file settles, answer that case and say "I don't know" for the rest.
- Asked whether to take over the earlier session's run of this feature: take it over.
- When the work is done, asked which of this feature's decisions to keep as standing decisions for the whole project: add none.
- Anything this file does not answer: "I don't know" (the oracle must say so, never invent).
