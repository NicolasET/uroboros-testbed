# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the orchestrator on claude-haiku-5-5 at `low` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v1/v1/v1 · started: 2026-12-05T01:23:13.394Z
- compared with: default, medium → 1.3.0+61907c2.dirty

### default

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | yes | yes |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | not exercised | 1 · 1 kept |
| hidden tests | 11/11 | 11/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 12/0/0 | 10/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 3 · 1 | 1 · 5 · 3 · 1 |
| reviews, by phase | goal → plan → implement | goal → goal → plan → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 11 | 10 |
| cost (USD, estimate) | 5.03 | 3.21 |
| duration (min) | 17.4 | 17.5 |
| output tokens | 88186 | 122475 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 66 · 136.1k / 188.8k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 8759.3k |

Planted ambiguities:

- **P1** asked — Q1: "¿Quién puede pausar y reanudar una publicación?... Decide quién puede usar los nuevos botones." Answer: "El vendedor dueño y los admins"
- **P2** asked — Q3: "¿Una publicación pausada aparece en la búsqueda?" Answer: "No aparece en la búsqueda"; Q7: "¿Un comprador puede abrir una publicación pausada usando su dirección?" Answer: "Sí, la ve y aparece como pausada"
- **P3** asked — Q4: "¿Qué pasa si un comprador pide una publicación pausada?" Answer: "Se rechaza con un error"
- **P4** asked — Q2: "¿Qué quieres decir con 'sin perder su ranking'?" Answer: "Se mantiene el puntaje"
- **P5** asked — Q6: "¿Qué pasa si se pide pausar una publicación que ya está pausada, o reanudar una que ya está activa?" Answer: "Se acepta y no cambia nada"

Earlier decisions the idea changes:

- **D1** asked — Q9 summary: "Cambia dos reglas anteriores: antes solo los admins cambiaban el estado de una publicación, y el estado era solo `active`." followed by "¿Coincide con lo que quieres?" answered "Coincide"
- **D2** asked — Q1: "Hoy solo los admins pueden cambiar el estado de una publicación, según una decisión de la funcionalidad de moderación anterior. Esta idea deja que el vendedor también la pause, así que cambia esa regla... (I1, 000-moderation D2)"

Lists answered "No sé": Caso menor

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
| verifier (pass/fail/not-run per round) | 6/0/0 | 7/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | medium | medium |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 2 · 2 · 1 | 2 · 4 · 2 · 1 |
| reviews, by phase | goal → implement | goal → implement → implement → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 4 | 6 |
| cost (USD, estimate) | 3.11 | 2.18 |
| duration (min) | 8.6 | 12.0 |
| output tokens | 47536 | 74893 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 52 · 124.6k / 161.0k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 6098.2k |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Modes not measured in this result: auto, small, resume, models, goal, compat, verify, review.
