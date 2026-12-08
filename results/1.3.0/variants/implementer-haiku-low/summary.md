# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the implementer on claude-haiku-5-5 at `low` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-07T18:57:15.410Z
- compared with: implement, implement-hard → 1.3.0

### implement

End to end: pass. Each cell: the median, then every run.

| | previous: default | previous: parallel=3 | default | parallel=3 |
|---|---|---|---|---|
| implement: first implementer → session end (min) | 7.2 (7.2 · 7.4 · 6.2) | 8.7 (9.5 · 8.7 · 6.8) | 9.8 (9.8 · 8.6 · 14.6) | 8.6 (8.6 · 10.6 · 7.2) |
| implementers: first start → last end (min) | 1.7 (1.7 · 2.0 · 1.4) | 2.8 (2.9 · 2.8 · 2.3) | 1.8 (1.3 · 2.3 · 1.8) | 3.3 (3.3 · 3.9 · 2.3) |
| implementer minutes, added up | 1.7 (1.7 · 2.0 · 1.4) | 3.3 (3.5 · 3.3 · 2.9) | 1.8 (1.3 · 2.3 · 1.8) | 2.4 (4.0 · 2.3 · 2.4) |
| implementer dispatches | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) | 1 (1 · 1 · 1) | 5 (6 · 5 · 4) |
| implementers at once (max) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) |
| implementer tokens | 41324 (41324 · 42609 · 39934) | 125104 (125104 · 130290 · 122625) | 45939 (45939 · 60127 · 40883) | 155579 (185210 · 155579 · 128017) |
| session cost (USD, estimate) | 2.78 (2.78 · 2.86 · 2.77) | 3.97 (3.97 · 4.19 · 3.80) | 3.14 (3.23 · 2.43 · 3.14) | 3.38 (3.38 · 3.81 · 2.83) |
| session duration (min) | 9.0 (9.0 · 9.6 · 7.8) | 10.7 (11.5 · 10.7 · 8.5) | 11.3 (11.3 · 10.2 · 17.6) | 10.2 (10.2 · 12.3 · 9.1) |
| session output tokens | 48888 (49321 · 48718 · 48888) | 66992 (66992 · 72221 · 62320) | 66364 (70453 · 61532 · 66364) | 75446 (75446 · 81978 · 67498) |
| questions asked | 0 (0 · 0 · 0) | 0 (0 · 0 · 0) | 2 (2 · 1 · 2) | 1 (1 · 1 · 0) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none | planned · planned · planned | absent · none · absent | planned · planned · planned |

Waves recorded:

- default 2: none (no --parallel): one dispatch gets G1–G4.
- parallel=3 1: - Dispatch before wave 1: G1 (AC-14) — `src/order-cancel.ts`, `src/order-fulfill.ts`, `src/order-detail.ts`, `src/app.ts`, `src/gateway.ts`. - Wave 1: G2 (AC-1–AC-5) — `src/order-cancel.ts`, `test/order-cancel.test.ts`; G3 (AC-6–AC-9) — `src/order-fulfill.ts`, `test/order-fulfill.test.ts`; G4 (AC-10–AC-13) — `src/order-detail.ts`, `test/order-detail.test.ts`. - Dispatch after wave 1: none.
- parallel=3 2: - Dispatch before wave 1: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (new stubs), src/app.ts, src/gateway.ts. - Wave 1 (after G1): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. No file in common. - Dispatch afte
- parallel=3 3: - Dispatch before wave 1: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts, src/app.ts, src/gateway.ts. - Wave 1 (after G1, gate before it): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. - Dispatch after wave: none.

### implement-hard

End to end: pass. Each cell: the median, then every run.

| | previous: default | default |
|---|---|---|
| implement: first implementer → session end (min) | 20.7 (21.0 · 8.0 · 20.7) | 31.7 (31.7 · 14.9 · 35.1) |
| implementers: first start → last end (min) | 13.7 (14.3 · 2.0 · 13.7) | 25.4 (25.4 · 8.7 · 28.8) |
| implementer minutes, added up | 4.8 (4.8 · 2.0 · 5.2) | 4.8 (4.8 · 2.5 · 6.4) |
| implementer dispatches | 3 (3 · 1 · 3) | 4 (4 · 2 · 4) |
| implementers at once (max) | 1 (1 · 1 · 1) | 1 (1 · 1 · 1) |
| implementer tokens | 122444 (122444 · 43576 · 135376) | 171244 (171244 · 90211 · 195557) |
| session cost (USD, estimate) | 6.06 (6.14 · 3.30 · 6.06) | 7.40 (7.40 · 4.38 · 7.42) |
| session duration (min) | 22.1 (22.7 · 9.6 · 22.1) | 33.3 (33.3 · 16.6 · 36.9) |
| session output tokens | 104138 (104138 · 55998 · 104330) | 174458 (174458 · 98839 · 184204) |
| questions asked | 2 (2 · 0 · 5) | 6 (6 · 1 · 8) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none | none · none · none |

Waves recorded:

- default 1: none (no --parallel): one dispatch with G1 and G2.
- default 2: none (no --parallel): one dispatch with G1 and G2.
- default 3: none (no --parallel)

Replaced by a pilot:

- run default-2 — from `runs/1.3.0-2026-12-08T07-51-30-161Z` (2026-12-08T08:10:16.189Z): The run that stopped on the CR line endings of the rejects file (point 1) measured again on scenario/hard as corrected on 2026-12-08 (D10-D13 and the reference's AC-4 and AC-10 tests), under the exception the README records. The oracle and judge cost keeps the replaced runs’ share.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Other kinds of hard work: the hard evals measure one migration of stored data; a performance target, concurrency, security or money, and a refactor across modules are not measured.
- Implement speed on other features: the implement eval resumes one fixed feature whose three user stories share no file, the case parallel implementers are built for; a `tasks.md` whose stories share a file runs one implementer, as the pipeline modes show.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
