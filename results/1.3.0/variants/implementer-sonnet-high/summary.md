# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the implementer on claude-sonnet-5-5 at `high` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-07T15:53:35.632Z
- compared with: implement-hard → 1.3.0

### implement-hard

End to end: pass. Each cell: the median, then every run.

| | previous: default | default |
|---|---|---|
| implement: first implementer → session end (min) | 20.7 (21.0 · 8.0 · 20.7) | 14.9 (20.0 · 14.9 · 13.2) |
| implementers: first start → last end (min) | 13.7 (14.3 · 2.0 · 13.7) | 7.0 (12.8 · 7.0 · 4.2) |
| implementer minutes, added up | 4.8 (4.8 · 2.0 · 5.2) | 4.2 (5.3 · 3.4 · 4.2) |
| implementer dispatches | 3 (3 · 1 · 3) | 2 (3 · 2 · 1) |
| implementers at once (max) | 1 (1 · 1 · 1) | 1 (1 · 1 · 1) |
| implementer tokens | 122444 (122444 · 43576 · 135376) | 101315 (144224 · 101315 · 54139) |
| session cost (USD, estimate) | 6.06 (6.14 · 3.30 · 6.06) | 5.12 (6.16 · 5.12 · 3.74) |
| session duration (min) | 22.1 (22.7 · 9.6 · 22.1) | 16.4 (21.6 · 16.4 · 14.6) |
| session output tokens | 104138 (104138 · 55998 · 104330) | 98670 (125969 · 98670 · 69160) |
| questions asked | 2 (2 · 0 · 5) | 3 (3 · 3 · 4) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none | none · none · none |

Waves recorded:

- default 1: none (no --parallel): one dispatch gets G1 and G2.
- default 2: none (no --parallel): one dispatch gets G1–G2.
- default 3: none (no --parallel)

Replaced by a pilot:

- run default-3 — from `runs/1.3.0-2026-12-08T08-08-26-151Z` (2026-12-08T08:23:59.308Z): The run that stopped on a line of v2 that cannot be read (point 2) measured again on scenario/hard as corrected on 2026-12-08 (D10-D13 and the reference's AC-4 and AC-10 tests), under the exception the README records. The oracle and judge cost keeps the replaced runs’ share.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Other kinds of hard work: the hard evals measure one migration of stored data; a performance target, concurrency, security or money, and a refactor across modules are not measured.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
