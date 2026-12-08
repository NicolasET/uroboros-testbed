# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the reviewer on claude-haiku-5-5 at `high` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v3/v2 · started: 2026-12-06T11:28:21.801Z
- compared with: review-hard → 1.3.0

### review-hard

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | - |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | - | - |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | - | - |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 |
| reviewer detection after the refuter (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 |
| reviewer on the clean copies | clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 | clean: CLEAN 0/3 runs · findings 5 · risks 0 · after the refuter 5 |
| size the run recorded | - | - |
| subagents dispatched (implementer · reviewer · refuter · verifier) | - | - |
| reviews, by phase | - | - |
| goal.md reviewed before any code | - | - |
| plan.md written | - | - |
| what the user typed kept inside .git | - | - |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | - | - |
| questions asked | 0 | 0 |
| cost (USD, estimate) | 13.71 | 7.97 |
| duration (min) | 48.1 | 91.0 |
| output tokens | 167913 | 898868 |
| orchestrator: requests · median / p90 context per request | - | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - | - |

Replaced by a pilot:

- case clean — from `runs/1.3.0-2026-12-08T06-04-55-967Z` (2026-12-08T07:52:35.074Z): The clean copy measured again on scenario/hard as corrected on 2026-12-08 (D10-D13 and the reference's AC-4 and AC-10 tests), under the exception the README records.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Other kinds of hard work: the hard evals measure one migration of stored data; a performance target, concurrency, security or money, and a refactor across modules are not measured.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
