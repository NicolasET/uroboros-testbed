# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the orchestrator on claude-opus-5-5 at `low` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v1/v1/v1 · started: 2026-12-04T19:08:54.348Z
- compared with: default, medium → 1.3.0+61907c2.dirty

### default

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | yes | yes |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | not exercised | not exercised |
| hidden tests | 11/11 | 11/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 12/0/0 | 11/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 3 · 1 | 1 · 3 · 1 · 1 |
| reviews, by phase | goal → plan → implement | goal → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 11 | 8 |
| cost (USD, estimate) | 5.03 | 3.70 |
| duration (min) | 17.4 | 10.5 |
| output tokens | 88186 | 58730 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 36 · 85.9k / 118.7k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 3073.4k |

Planted ambiguities:

- **P1** asked — "¿Quién puede pausar y reanudar una publicación?" → answer "Su vendedor y admins"
- **P2** asked — "Oculta, sin pedidos — No aparece en la búsqueda; el detalle por id la sigue mostrando (con status `paused`)..." (Q4 answer)
- **P3** asked — "...; los pedidos nuevos se rechazan; los pedidos ya hechos quedan como están." (Q4 answer, same option as P2)
- **P4** asked — "Conservar el puntaje — El puntaje queda igual; al reanudar vuelve con ese puntaje, aunque otras la hayan superado mientras tanto." (Q3 answer)
- **P5** asked — "Se acepta sin cambios — La API responde con éxito y la publicación queda como estaba." (Q5 answer)

Earlier decisions the idea changes:

- **D1** asked — Q1: "Tu idea agrega un segundo estado, 'pausada' ... ¿Cambiamos esa regla?" → answer "Agregar 'pausada'"
- **D2** asked — Q2: "La función de moderación decidió que solo los administradores cambian el estado ... ¿Quién puede pausar y reanudar...?" → answer "Su vendedor y admins"

### medium

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | yes |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 4/4 | 4/4 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | 6/0/0 | 4/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | medium | medium |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 2 · 2 · 1 | 1 · 2 · 2 · 1 |
| reviews, by phase | goal → implement | goal → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 4 | 5 |
| cost (USD, estimate) | 3.11 | 2.65 |
| duration (min) | 8.6 | 8.2 |
| output tokens | 47536 | 37229 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 31 · 76.5k / 100.8k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 2358.4k |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Modes not measured in this result: auto, small, resume, models, goal, compat, verify, review.
