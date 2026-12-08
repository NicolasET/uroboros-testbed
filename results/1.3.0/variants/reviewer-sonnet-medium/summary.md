# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the reviewer on claude-sonnet-5-5 at `medium` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v6 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-07T18:03:03.008Z
- compared with: review → nothing yet

### review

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
| reviewer detection (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 |
| reviewer detection after the refuter (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 |
| reviewer on the clean copies | rule-clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 · clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 |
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
| cost (USD, estimate) | 13.03 |
| duration (min) | 48.3 |
| output tokens | 165821 |
| orchestrator: requests · median / p90 context per request | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- What the orchestrator does after the refuter: the reviewer eval scores the reviewer's report and, from uroboros 0.29.0, which of its items survive the refuter, but it asks no question and folds nothing.
- Modes not measured in this result: default, auto, small, medium, resume, models, goal, compat, verify.
