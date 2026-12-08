# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the orchestrator on claude-sonnet-5-5 at `high` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v1/v1/v1 · started: 2026-12-05T02:44:28.883Z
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
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 3 · 1 | 1 · 4 · 2 · 1 |
| reviews, by phase | goal → plan → implement | goal → goal → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 11 | 9 |
| cost (USD, estimate) | 5.03 | 4.20 |
| duration (min) | 17.4 | 15.8 |
| output tokens | 88186 | 93482 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 56 · 131.0k / 177.1k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 6996.7k |

Planted ambiguities:

- **P1** asked — Q2: "¿Quién puede pausar y reanudar una publicación? (Q2)" answered "El vendedor dueño y también los admins — Los admins conservan el poder... además del dueño."
- **P2** asked — Q4: "¿Cómo debe tratar el resto de la API a una publicación pausada? (Q4)" answered "Fuera de la vitrina — No aparece en la búsqueda... Se sigue pudiendo ver por su id (mostrando status `paused`)"
- **P3** asked — Q4 answer: "Fuera de la vitrina — ... y no admite pedidos nuevos."
- **P4** asked — Q3: "¿Qué debe conservarse exactamente? (Q3)" answered "Los puntos — ... así que su posición puede ser distinta si otras publicaciones sumaron puntos mientras estuvo pausada."
- **P5** asked — Q7 ("Repetir la acción"): "¿Qué debe pasar si un vendedor pausa una publicación que ya está pausada, o reanuda una que ya está activa? (Q7)" answered "Funciona sin cambiar nada"

Earlier decisions the idea changes:

- **D1** asked — Q1: "ya quedó fijado que una publicación tiene un solo estado, «activa»... por ahora. Esta función necesita un segundo estado... ¿Qué estados puede tener una publicación a partir de ahora? (Q1)"
- **D2** asked — Q2: "se decidió que solo los admins pueden cambiar el estado... Ahora pides que los vendedores puedan pausar y reanudar. ¿Quién puede pausar y reanudar una publicación? (Q2)"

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
| verifier (pass/fail/not-run per round) | 6/0/0 | 6/0/0 |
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
| questions asked | 4 | 4 |
| cost (USD, estimate) | 3.11 | 2.43 |
| duration (min) | 8.6 | 8.6 |
| output tokens | 47536 | 52211 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 44 · 107.1k / 138.3k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 4464.7k |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Modes not measured in this result: auto, small, resume, models, goal, compat, verify, review.
