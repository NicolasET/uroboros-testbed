# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the orchestrator on claude-haiku-5-5 at `medium` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v1/v1/v1 · started: 2026-12-04T15:52:16.136Z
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
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 3 · 1 | 1 · 5 · 5 · 1 |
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
| cost (USD, estimate) | 5.03 | 3.57 |
| duration (min) | 17.4 | 18.2 |
| output tokens | 88186 | 167556 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 69 · 162.5k / 238.3k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 11023.3k |

Planted ambiguities:

- **P1** asked — Q2 'Quién pausa': '¿Quién puede pausar y reanudar una publicación?' — answer: 'El vendedor dueño y los administradores — El vendedor de la publicación y también un administrador pueden pausarla y reanudarla.'
- **P2** asked — Q3 'Compradores' answer: 'La puede abrir, no pedir — El comprador puede abrirla y ve que está pausada, pero no aparece en la búsqueda y no se puede pedir.' (plus Q8 extends search exclusion to the seller)
- **P3** asked — Q3 'Compradores' answer: 'La puede abrir, no pedir — ... pero no aparece en la búsqueda y no se puede pedir.'
- **P4** asked — Q4 'Ranking' answer: 'Los puntos que ya tiene — Su puntaje queda igual mientras está pausada y al reanudarla. Si otras publicaciones reciben pedidos mientras tanto, puede quedar más abajo en la búsqueda.'
- **P5** asked — Q5 'Repetir' answer: 'Se acepta y no cambia nada — La API responde que todo salió bien, y la publicación queda como estaba.'

Earlier decisions the idea changes:

- **D1** asked — Q1 'Estados': 'Hoy ... una publicación solo puede tener el estado active, "por ahora" (000-moderation D1). ¿Una publicación puede tener el estado paused además de active?' — answer: 'Sí: activa o pausada'
- **D2** asked — Q2 'Quién pausa': 'Hoy, según la funcionalidad anterior, solo los administradores pueden cambiar el estado de una publicación (000-moderation D2). Tu idea pide que los vendedores puedan pausar.' — answer: 'El vendedor dueño y los administradores'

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
| verifier (pass/fail/not-run per round) | 6/0/0 | 5/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | medium | medium |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 2 · 2 · 1 | 1 · 5 · 5 · 1 |
| reviews, by phase | goal → implement | goal → goal → goal → implement → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 4 | 11 |
| cost (USD, estimate) | 3.11 | 2.59 |
| duration (min) | 8.6 | 18.0 |
| output tokens | 47536 | 127934 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 70 · 133.9k / 187.7k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 9158.8k |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Modes not measured in this result: auto, small, resume, models, goal, compat, verify, review.
