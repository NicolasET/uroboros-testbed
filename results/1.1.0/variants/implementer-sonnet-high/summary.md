# uroboros 1.1.0

- uroboros: v1.1.0 → 1.1.0 @ 8649be9
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the implementer on claude-sonnet-5-5 at `high` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · started: 2026-11-30T05:50:11.376Z
- compared with: implement → 1.0.0

### implement

End to end: pass. Each cell: the median, then every run.

| | previous: default | previous: parallel=3 | default | parallel=3 |
|---|---|---|---|---|
| implement: first implementer → session end (min) | 9.7 (10.0 · 9.7 · 7.8) | 10.0 (9.7 · 10.0 · 10.8) | 9.0 (8.1 · 9.0 · 10.5) | 11.9 (12.4 · 10.1 · 11.9) |
| implementers: first start → last end (min) | 2.2 (2.2 · 2.8 · 1.8) | 2.9 (3.3 · 2.9 · 2.8) | 1.2 (1.2 · 1.2 · 3.4) | 3.8 (4.2 · 3.8 · 2.4) |
| implementer minutes, added up | 2.2 (2.2 · 2.8 · 1.8) | 3.7 (4.2 · 3.7 · 3.6) | 1.2 (1.2 · 1.2 · 3.4) | 3.9 (4.2 · 3.9 · 2.5) |
| implementer dispatches | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) | 1 (1 · 1 · 1) | 4 (4 · 5 · 4) |
| implementers at once (max) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) |
| implementer tokens | 44155 (44155 · 47434 · 39737) | 119470 (119470 · 117626 · 127520) | 41442 (41442 · 41202 · 44242) | 125448 (125448 · 156409 · 120831) |
| session cost (USD, estimate) | 3.16 (3.28 · 3.16 · 2.63) | 3.97 (3.97 · 3.53 · 4.04) | 2.84 (2.85 · 2.50 · 2.84) | 3.95 (3.79 · 3.95 · 4.18) |
| session duration (min) | 11.8 (11.8 · 11.9 · 9.8) | 12.3 (11.6 · 12.3 · 12.9) | 10.9 (10.4 · 10.9 · 12.3) | 14.1 (14.7 · 12.7 · 14.1) |
| session output tokens | 54909 (57764 · 54909 · 47168) | 68181 (68181 · 58785 · 73920) | 53664 (53664 · 48678 · 55141) | 75814 (72514 · 75814 · 88619) |
| questions asked | 1 (1 · 2 · 1) | 1 (0 · 1 · 2) | 1 (2 · 0 · 1) | 0 (0 · 0 · 1) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | absent · none · absent | planned · planned · planned | none · none · none | planned · planned · planned |

Waves recorded:

- default 1: none (no --parallel): one dispatch with G1–G4.
- default 2: none (no --parallel): one dispatch gets G1–G4.
- default 3: none (no --parallel): one dispatch gets G1–G4.
- parallel=3 1: - Dispatch before the wave: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts, src/app.ts, src/gateway.ts. - Wave 1 (after G1; gate before it): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. No file in common; each need
- parallel=3 2: - Dispatch before wave 1: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (new), src/app.ts, src/gateway.ts. - Wave 1 (after G1; gate before it): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. No file in common. - Dis
- parallel=3 3: - Dispatch before the wave: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (new stubs), src/app.ts, src/gateway.ts. - Wave 1 (after G1): G2 (AC-1..AC-5) — src/order-cancel.ts, test/order-cancel.test.ts; G3 (AC-6..AC-9) — src/order-fulfill.ts, test/order-fulfill.test.ts; G4 (AC-10..AC-13) — src/order-detail.ts, test/order-detail.test.ts. - Dispatch after the wave: none.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Implement speed on other features: the implement eval resumes one fixed feature whose three user stories share no file, the case parallel implementers are built for; a `tasks.md` whose stories share a file runs one implementer, as the pipeline modes show.
- Modes not measured in this result: default, auto, small, medium, resume, goal, compat, verify, review.
