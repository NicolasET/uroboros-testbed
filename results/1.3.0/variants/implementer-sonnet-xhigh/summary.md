# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the implementer on claude-sonnet-5-5 at `xhigh` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-07T16:48:08.995Z
- compared with: implement-hard → nothing yet

### implement-hard

End to end: pass. Each cell: the median, then every run.

| | default |
|---|---|
| implement: first implementer → session end (min) | 25.2 (25.8 · 25.2 · 18.4) |
| implementers: first start → last end (min) | 16.0 (20.8 · 16.0 · 11.4) |
| implementer minutes, added up | 7.7 (10.9 · 4.4 · 7.7) |
| implementer dispatches | 3 (3 · 4 · 2) |
| implementers at once (max) | 1 (1 · 2 · 1) |
| implementer tokens | 192139 (192139 · 333289 · 121567) |
| session cost (USD, estimate) | 6.15 (6.94 · 6.15 · 5.06) |
| session duration (min) | 26.7 (27.3 · 26.7 · 19.9) |
| session output tokens | 147064 (161819 · 147064 · 107793) |
| questions asked | 3 (2 · 3 · 3) |
| hidden tests | 14/14 · 14/14 · 14/14 |
| gate green | ✓ · ✓ · ✓ |
| every task checked | ✓ · ✓ · ✓ |
| `### Waves` in loop-state.md | none · none · none |

Waves recorded:

- default 1: none (no --parallel): one dispatch gets G1 and G2.
- default 2: none (no --parallel): one dispatch gets G1 and G2.
- default 3: none (no --parallel): one dispatch gets G1 and G2.

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Other kinds of hard work: the hard evals measure one migration of stored data; a performance target, concurrency, security or money, and a refactor across modules are not measured.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify, review.
