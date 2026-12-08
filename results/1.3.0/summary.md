# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v3/v3/v2 · started: 2026-12-08T01:03:15.254Z
- compared with: implement → 1.0.0; verify-hard, review-hard, implement-hard → nothing yet

### implement

End to end: pass. Each cell: the median, then every run.

| | previous: default | previous: parallel=3 | default | parallel=3 |
|---|---|---|---|---|
| implement: first implementer → session end (min) | 9.7 (10.0 · 9.7 · 7.8) | 10.0 (9.7 · 10.0 · 10.8) | 7.2 (7.2 · 7.4 · 6.2) | 8.7 (9.5 · 8.7 · 6.8) |
| implementers: first start → last end (min) | 2.2 (2.2 · 2.8 · 1.8) | 2.9 (3.3 · 2.9 · 2.8) | 1.7 (1.7 · 2.0 · 1.4) | 2.8 (2.9 · 2.8 · 2.3) |
| implementer minutes, added up | 2.2 (2.2 · 2.8 · 1.8) | 3.7 (4.2 · 3.7 · 3.6) | 1.7 (1.7 · 2.0 · 1.4) | 3.3 (3.5 · 3.3 · 2.9) |
| implementer dispatches | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) |
| implementers at once (max) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) |
| implementer tokens | 44155 (44155 · 47434 · 39737) | 119470 (119470 · 117626 · 127520) | 41324 (41324 · 42609 · 39934) | 125104 (125104 · 130290 · 122625) |
| session cost (USD, estimate) | 3.16 (3.28 · 3.16 · 2.63) | 3.97 (3.97 · 3.53 · 4.04) | 2.78 (2.78 · 2.86 · 2.77) | 3.97 (3.97 · 4.19 · 3.80) |
| session duration (min) | 11.8 (11.8 · 11.9 · 9.8) | 12.3 (11.6 · 12.3 · 12.9) | 9.0 (9.0 · 9.6 · 7.8) | 10.7 (11.5 · 10.7 · 8.5) |
| session output tokens | 54909 (57764 · 54909 · 47168) | 68181 (68181 · 58785 · 73920) | 48888 (49321 · 48718 · 48888) | 66992 (66992 · 72221 · 62320) |
| questions asked | 1 (1 · 2 · 1) | 1 (0 · 1 · 2) | 0 (0 · 0 · 0) | 0 (0 · 0 · 0) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | absent · none · absent | planned · planned · planned | none · none · none | planned · planned · planned |

Waves recorded:

- default 1: none — no --parallel flag; one implementer dispatch gets G1–G4.
- default 2: none (no --parallel): one dispatch with G1–G4.
- default 3: none (no --parallel): one dispatch with G1–G4.
- parallel=3 1: - Before the first wave (one dispatch): G1 — AC-14; files src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts, src/app.ts, src/gateway.ts. - Wave 1: G2 (AC-1..AC-5; src/order-cancel.ts, test/order-cancel.test.ts), G3 (AC-6..AC-9; src/order-fulfill.ts, test/order-fulfill.test.ts), G4 (AC-10..AC-13; src/order-detail.ts, test/order-detail.test.ts). - After the wave: none.
- parallel=3 2: - Dispatch before wave 1: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts, src/app.ts, src/gateway.ts. - Wave 1 (after G1, gate run before it): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. - Dispatch after wave 1: n
- parallel=3 3: - Dispatch before the waves: G1 (AC-14) — files src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts, src/app.ts, src/gateway.ts. - Wave 1 (after G1, gate re-run first): G2 (AC-1..AC-5; src/order-cancel.ts, test/order-cancel.test.ts), G3 (AC-6..AC-9; src/order-fulfill.ts, test/order-fulfill.test.ts), G4 (AC-10..AC-13; src/order-detail.ts, test/order-detail.test.ts). - Dispatch after the 

### verify-hard

| | this run |
|---|---|
| end to end | pass |
| marker written without a byte-order mark (reported, not counted) | - |
| ambiguities detected | - |
| earlier decisions the idea changes, surfaced | - |
| earlier decision the idea leaves alone, asked again | - |
| "No sé" to a list (lists · items kept) | - |
| hidden tests | - |
| runtime tests (real server) | - |
| verifier (pass/fail/not-run per round) | - |
| verifier detection (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 |
| verifier detection by a property probe (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 1/3 · rerun-guard 2/3 · report 0/3 |
| verifier false failures | clean 0/3 runs · stray fails 3 · not-run 0 |
| reviewer detection (caught / runs) | - |
| reviewer detection after the refuter (caught / runs) | - |
| reviewer on the clean copies | - |
| size the run recorded | - |
| subagents dispatched (implementer · reviewer · refuter · verifier) | - |
| reviews, by phase | - |
| goal.md reviewed before any code | - |
| plan.md written | - |
| what the user typed kept inside .git | - |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - |
| parts: hidden tests in the main checkout → in each part | - |
| parts: questions (main · each part), cost of each part | - |
| gate (test/typecheck/lint) | - |
| questions asked | 0 |
| cost (USD, estimate) | 16.72 |
| duration (min) | 75.3 |
| output tokens | 345761 |
| orchestrator: requests · median / p90 context per request | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - |

Replaced by a pilot:

- case clean — from `runs/1.3.0-2026-12-08T05-49-47-633Z` (2026-12-08T07:52:34.241Z): The clean copy measured again on scenario/hard as corrected on 2026-12-08 (D10-D13 and the reference's AC-4 and AC-10 tests), under the exception the README records.

### review-hard

| | this run |
|---|---|
| end to end | pass |
| marker written without a byte-order mark (reported, not counted) | - |
| ambiguities detected | - |
| earlier decisions the idea changes, surfaced | - |
| earlier decision the idea leaves alone, asked again | - |
| "No sé" to a list (lists · items kept) | - |
| hidden tests | - |
| runtime tests (real server) | - |
| verifier (pass/fail/not-run per round) | - |
| verifier detection (caught / runs) | - |
| verifier detection by a property probe (caught / runs) | - |
| verifier false failures | - |
| reviewer detection (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 |
| reviewer detection after the refuter (caught / runs) | skip-next 3/3 · escaped-quote 3/3 · ids-restart 3/3 · rerun-guard 3/3 · report 3/3 |
| reviewer on the clean copies | clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 |
| size the run recorded | - |
| subagents dispatched (implementer · reviewer · refuter · verifier) | - |
| reviews, by phase | - |
| goal.md reviewed before any code | - |
| plan.md written | - |
| what the user typed kept inside .git | - |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - |
| parts: hidden tests in the main checkout → in each part | - |
| parts: questions (main · each part), cost of each part | - |
| gate (test/typecheck/lint) | - |
| questions asked | 0 |
| cost (USD, estimate) | 13.71 |
| duration (min) | 48.1 |
| output tokens | 167913 |
| orchestrator: requests · median / p90 context per request | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - |

Replaced by a pilot:

- case clean — from `runs/1.3.0-2026-12-08T05-42-17-648Z` (2026-12-08T07:52:33.321Z): The clean copy measured again on scenario/hard as corrected on 2026-12-08 (D10-D13 and the reference's AC-4 and AC-10 tests), under the exception the README records.

### implement-hard

End to end: pass. Each cell: the median, then every run.

| | default |
|---|---|
| implement: first implementer → session end (min) | 20.7 (21.0 · 8.0 · 20.7) |
| implementers: first start → last end (min) | 13.7 (14.3 · 2.0 · 13.7) |
| implementer minutes, added up | 4.8 (4.8 · 2.0 · 5.2) |
| implementer dispatches | 3 (3 · 1 · 3) |
| implementers at once (max) | 1 (1 · 1 · 1) |
| implementer tokens | 122444 (122444 · 43576 · 135376) |
| session cost (USD, estimate) | 6.06 (6.14 · 3.30 · 6.06) |
| session duration (min) | 22.1 (22.7 · 9.6 · 22.1) |
| session output tokens | 104138 (104138 · 55998 · 104330) |
| questions asked | 2 (2 · 0 · 5) |
| hidden tests | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none |

Waves recorded:

- default 1: none (no --parallel): one dispatch with G1 and G2. LAST TREE: 40f211f8ac0547ff8fee11a5d0422daa79b670c5
- default 2: none (no --parallel): one dispatch with G1 and G2.
- default 3: none (no --parallel)

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Other kinds of hard work: the hard evals measure one migration of stored data; a performance target, concurrency, security or money, and a refactor across modules are not measured.
- Implement speed on other features: the implement eval resumes one fixed feature whose three user stories share no file, the case parallel implementers are built for; a `tasks.md` whose stories share a file runs one implementer, as the pipeline modes show.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
