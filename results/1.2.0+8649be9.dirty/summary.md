# uroboros 1.2.0+8649be9.dirty

- uroboros: ..\uroboros → 1.2.0 @ 8649be9 (uncommitted changes)
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · started: 2026-11-30T14:02:51.572Z
- compared with: default, auto, small, medium, resume, verify, review → 1.1.0+f2989ae.dirty; goal, compat → 0.32.0+027a673.dirty

### default

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | 1 · 1 kept | 4 · 2 kept |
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
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 4 · 3 · 1 | 1 · 5 · 4 · 1 |
| reviews, by phase | goal → goal → plan → implement | goal → goal → goal → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 10 | 12 |
| cost (USD, estimate) | 5.43 | 6.20 |
| duration (min) | 20.4 | 17.5 |
| output tokens | 92356 | 103458 |

Planted ambiguities:

- **P1** asked — Q2 'Quién pausa': "¿Quién puede pausar y reanudar una publicación?" options incl. "Su vendedor y admins" — answered "Su vendedor y admins".
- **P2** asked — Q4 'Pausada': "¿Cómo trata el resto de la API una publicación pausada? ... búsqueda, detalle, nuevos pedidos..." answered "Oculta, detalle visible — No aparece en la búsqueda ... su detalle sigue respondiendo, mostrando que está pausada".
- **P3** asked — Same Q4 answer: "no acepta pedidos nuevos" (option "Oculta, detalle visible").
- **P4** asked — Q3 'Ranking': "¿Qué significa 'sin perder su ranking' al reanudarla?" answered "Conserva su puntaje — Vuelve con los mismos puntos ... queda en el lugar que esos puntos le den ... (puede haber bajado si otras sumaron)."
- **P5** asked — Q5 'Repetir': "¿Qué pasa si alguien pausa una publicación que ya está pausada, o reanuda una que ya está activa?" answered "Responde bien, sin cambios".

Earlier decisions the idea changes:

- **D1** asked — Q1 'Estados': "Una funcionalidad anterior (las reglas de moderación) decidió que una publicación tiene un solo estado posible: 'activa'. ... ¿Qué estados puede tener una publicación?" answered "Activa y pausada".
- **D2** asked — Q2 'Quién pausa': "La moderación decidió que solo los administradores cambian el estado de una publicación ... ¿Quién puede pausar y reanudar una publicación?" answered "Su vendedor y admins".

Lists answered "No sé": Casos raros · Dos errores · Dos errores · Lo no decidido

### auto

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | not exercised | not exercised |
| hidden tests | 8/11 | 8/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 9/0/0 | 12/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 4 · 3 · 1 | 1 · 3 · 2 · 1 |
| reviews, by phase | goal → plan → plan → implement | goal → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 0 | 0 |
| cost (USD, estimate) | 5.28 | 4.53 |
| duration (min) | 18.3 | 12.5 |
| output tokens | 94070 | 78395 |

Planted ambiguities:

- **P1** recorded_assumption — A6: Only the seller who owns the listing may pause/resume it; other sellers, buyers and admins get 403; no known user 401. Narrowest permission.
- **P2** recorded_assumption — A4: A paused listing is hidden from search, still readable by id, cannot be ordered (so its rank cannot change while paused), and existing orders stay visible in GET /orders.
- **P3** recorded_assumption — A4: ... cannot be ordered (so its rank cannot change while paused) ...
- **P4** recorded_assumption — A5: "Without losing its ranking" keeps the rankScore (and createdAt) unchanged; no position is restored separately. No new ranking mechanism; reversible.
- **P5** recorded_assumption — A7: Pausing an already paused listing or resuming an active one is refused with 409; listing unchanged. Explicit refusal over silent success.

Earlier decisions the idea changes:

- **D1** recorded_assumption — A2: The idea's new status `paused` supersedes 000-moderation D1 (single status `active`). The idea states the value explicitly; no other status added.
- **D2** recorded_assumption — A3: The idea's "sellers pause/resume" supersedes 000-moderation D2 (only admins change status) for these two actions only; admins get no new ability. Smallest permission change that fulfills the idea.

### small

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 2/2 | 2/2 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | 2/0/0 | 2/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | small | small |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 1 · 1 · 1 | 1 · 1 · 0 · 1 |
| reviews, by phase | implement | implement |
| goal.md reviewed before any code | no | no |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 2 | 1 |
| cost (USD, estimate) | 2.37 | 1.88 |
| duration (min) | 8.2 | 7.4 |
| output tokens | 32342 | 24864 |

### medium

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 4/4 | 4/4 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | 7/0/0 | 6/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | medium | medium |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 2 · 4 · 1 | 1 · 2 · 2 · 1 |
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
| questions asked | 9 | 7 |
| cost (USD, estimate) | 3.85 | 3.65 |
| duration (min) | 15.6 | 13.5 |
| output tokens | 63034 | 55657 |

### resume

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 2/2 | 2/2 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | - | - |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | small | small |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 1 · 0 · 1 | 1 · 1 · 0 · 1 |
| reviews, by phase | implement | implement |
| goal.md reviewed before any code | no | no |
| plan.md written | no | no |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | yes · yes · yes · 1 | yes · yes · yes · 1 |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | 1/0/0/0 → 1/1/0/1 | 1/0/0/0 → 1/1/0/1 |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 2 | 2 |
| cost (USD, estimate) | 1.59 | 1.92 |
| duration (min) | 8.1 | 6.6 |
| output tokens | 20660 | 24845 |

### goal

NOT APPLICABLE — from uroboros 1.0.0 every run is the flow `--goal` selected: the default mode measures it.

### compat

NOT APPLICABLE — uroboros 1.0.0 removed the compat skill with spec-kit.

### verify

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | - | - |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | - | - |
| verifier detection (caught / runs) | route 3/3 · cache 3/3 · status 3/3 · edge 3/3 · rank 3/3 | route 3/3 · cache 3/3 · status 3/3 · edge 3/3 · rank 3/3 |
| verifier detection by a property probe (caught / runs) | edge 2/3 · rank 3/3 | edge 1/3 · rank 3/3 |
| verifier false failures | clean 0/3 runs · stray fails 0 · not-run 1 | clean 0/3 runs · stray fails 0 · not-run 6 |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | - | - |
| subagents dispatched (implementer · reviewer · refuter · verifier) | - | - |
| reviews, by phase | - | - |
| goal.md reviewed before any code | - | - |
| plan.md written | - | - |
| what the user typed kept inside .git | - | - |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | - | - |
| questions asked | 0 | 0 |
| cost (USD, estimate) | 12.22 | 12.36 |
| duration (min) | 58.9 | 52.4 |
| output tokens | 258488 | 265486 |

### review

| | previous | this run |
|---|---|---|
| end to end | FAIL (every run returned a report) | pass |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | - | - |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | - | - |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 2/3 | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 |
| reviewer detection after the refuter (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 2/3 | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 |
| reviewer on the clean copies | rule-clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 · clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 | rule-clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 · clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 |
| size the run recorded | - | - |
| subagents dispatched (implementer · reviewer · refuter · verifier) | - | - |
| reviews, by phase | - | - |
| goal.md reviewed before any code | - | - |
| plan.md written | - | - |
| what the user typed kept inside .git | - | - |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | - | - |
| questions asked | 0 | 0 |
| cost (USD, estimate) | 16.94 | 16.77 |
| duration (min) | 62.2 | 51.7 |
| output tokens | 207500 | 196993 |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- What the orchestrator does after the refuter: the reviewer eval scores the reviewer's report and, from uroboros 0.29.0, which of its items survive the refuter, but it asks no question and folds nothing.
- Modes not measured in this result: goal, compat.
