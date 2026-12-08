# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the implementer on claude-sonnet-5-5 at `low` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-07T22:56:44.156Z
- compared with: implement → 1.3.0

### implement

End to end: pass. Each cell: the median, then every run.

| | previous: default | previous: parallel=3 | default | parallel=3 |
|---|---|---|---|---|
| implement: first implementer → session end (min) | 7.2 (7.2 · 7.4 · 6.2) | 8.7 (9.5 · 8.7 · 6.8) | 5.7 (6.0 · 5.6 · 5.7) | 8.0 (8.0 · 7.4 · 8.5) |
| implementers: first start → last end (min) | 1.7 (1.7 · 2.0 · 1.4) | 2.8 (2.9 · 2.8 · 2.3) | 0.9 (0.9 · 0.9 · 0.8) | 1.8 (1.9 · 1.7 · 1.8) |
| implementer minutes, added up | 1.7 (1.7 · 2.0 · 1.4) | 3.3 (3.5 · 3.3 · 2.9) | 0.9 (0.9 · 0.9 · 0.8) | 1.9 (1.9 · 1.7 · 1.9) |
| implementer dispatches | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) | 1 (1 · 1 · 1) | 4 (4 · 4 · 4) |
| implementers at once (max) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) | 1 (1 · 1 · 1) | 3 (3 · 3 · 3) |
| implementer tokens | 41324 (41324 · 42609 · 39934) | 125104 (125104 · 130290 · 122625) | 34638 (32633 · 34638 · 35659) | 101995 (103380 · 101995 · 100149) |
| session cost (USD, estimate) | 2.78 (2.78 · 2.86 · 2.77) | 3.97 (3.97 · 4.19 · 3.80) | 2.53 (2.59 · 2.53 · 2.43) | 3.22 (3.60 · 3.20 · 3.22) |
| session duration (min) | 9.0 (9.0 · 9.6 · 7.8) | 10.7 (11.5 · 10.7 · 8.5) | 7.3 (7.4 · 7.1 · 7.3) | 9.8 (9.8 · 9.1 · 10.2) |
| session output tokens | 48888 (49321 · 48718 · 48888) | 66992 (66992 · 72221 · 62320) | 45309 (49421 · 45309 · 40709) | 61628 (64730 · 58177 · 61628) |
| questions asked | 0 (0 · 0 · 0) | 0 (0 · 0 · 0) | 0 (0 · 0 · 0) | 1 (2 · 0 · 1) |
| hidden tests | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none | planned · planned · planned | none · none · absent | planned · planned · planned |

Waves recorded:

- default 1: none (no --parallel): one dispatch gets every criterion.
- default 2: none (no --parallel): one dispatch with every criterion, plan order G1 → G2, G3, G4.
- parallel=3 1: - Dispatch before the wave: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (stubs), src/app.ts, src/gateway.ts. G2–G4 are `after: G1`, so G1 runs alone. - Wave 1 (after the gate on G1's tree): G2 (AC-1..AC-5: src/order-cancel.ts, test/order-cancel.test.ts) ‖ G3 (AC-6..AC-9: src/order-fulfill.ts, test/order-fulfill.test.ts) ‖ G4 (AC-10..AC-13: src/order-detail.ts, test/
- parallel=3 2: - Dispatch before wave 1: G1 (AC-14) — src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (new), src/app.ts, src/gateway.ts. - Gate before wave 1. - Wave 1: G2 (AC-1–AC-5: src/order-cancel.ts, test/order-cancel.test.ts) ∥ G3 (AC-6–AC-9: src/order-fulfill.ts, test/order-fulfill.test.ts) ∥ G4 (AC-10–AC-13: src/order-detail.ts, test/order-detail.test.ts). - Dispatch after wave 1: none.
- parallel=3 3: - Dispatch before wave 1: G1 — AC-14; files src/order-cancel.ts, src/order-fulfill.ts, src/order-detail.ts (new), src/app.ts, src/gateway.ts. - Wave 1: G2 (AC-1–AC-5; src/order-cancel.ts, test/order-cancel.test.ts), G3 (AC-6–AC-9; src/order-fulfill.ts, test/order-fulfill.test.ts), G4 (AC-10–AC-13; src/order-detail.ts, test/order-detail.test.ts). - Dispatch after wave 1: none.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Implement speed on other features: the implement eval resumes one fixed feature whose three user stories share no file, the case parallel implementers are built for; a `tasks.md` whose stories share a file runs one implementer, as the pipeline modes show.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
