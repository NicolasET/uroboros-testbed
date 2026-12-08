# uroboros 1.3.0

- uroboros: ../uroboros → 1.3.0 @ 7fa4d4e
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- variant: the orchestrator on claude-sonnet-5-5 at `medium` effort; every other role as above. "previous" is the role model's result.
- scenario: v9 · verifier eval: v4 · reviewer eval: v5 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · hard evals (verify/review/implement): v2/v2/v2 · started: 2026-12-06T00:19:25.832Z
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
| verifier (pass/fail/not-run per round) | 12/0/0 | 11/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 3 · 1 | 1 · 4 · 3 · 1 |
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
| questions asked | 11 | 10 |
| cost (USD, estimate) | 5.03 | 4.27 |
| duration (min) | 17.4 | 16.6 |
| output tokens | 88186 | 97955 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 52 · 113.2k / 163.2k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 5867.0k |

Planted ambiguities:

- **P1** asked — Q1: "¿Quién puede pausar y reanudar una publicación?" — answer: "Su vendedor y los administradores"
- **P2** asked — Q3: "Mientras una publicación está pausada, ¿cómo la tratan el resto de las funciones...?" — answer: "Fuera del escaparate — No aparece en la búsqueda... Su página sigue abriéndose por id y muestra el estado `paused`."
- **P3** asked — Q3 same question/answer: "Fuera del escaparate ... no se le pueden hacer pedidos (se rechazan con error)."
- **P4** asked — Q2 (Ranking): options distinguish score-only vs exact position — answer: "El puntaje" (score preserved, position not guaranteed)
- **P5** asked — Q4 (Repetir acción): "¿Qué debe pasar si alguien pausa una publicación que ya está pausada...?" — answer: "Se acepta sin cambios"

Earlier decisions the idea changes:

- **D1** asked — Q9 (Estados): "La función de moderación anterior decidió que... una publicación tiene un solo estado: `active`. ... ¿Qué estados puede tener una publicación a partir de ahora?" — answer: "Activa y pausada"
- **D2** asked — Q1 (Quién pausa): "Una función anterior (reglas de moderación) dejó decidido que solo los administradores pueden cambiar el estado de una publicación. Tu idea pide que los vendedores puedan pausar y reanudar. ¿Quién puede pausar y reanudar...?" — answer: "Su vendedor y los administradores"

Lists answered "No sé": Id inexistente

### medium

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | yes |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 4/4 | 3/4 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | 6/0/0 | 4/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | medium | small |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 2 · 2 · 1 | 1 · 1 · 2 · 1 |
| reviews, by phase | goal → implement | implement |
| goal.md reviewed before any code | yes | no |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 4 | 3 |
| cost (USD, estimate) | 3.11 | 1.81 |
| duration (min) | 8.6 | 7.4 |
| output tokens | 47536 | 39001 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 32 · 92.2k / 114.1k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 2792.6k |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- Modes not measured in this result: auto, small, resume, models, goal, compat, verify, review.
