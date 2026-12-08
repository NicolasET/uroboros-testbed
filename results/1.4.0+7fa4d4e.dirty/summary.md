# uroboros 1.4.0+7fa4d4e.dirty

- uroboros: ..\uroboros → 1.4.0 @ 7fa4d4e (uncommitted changes)
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- scenario: v9 · verifier eval: v5 · reviewer eval: v6 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v2 · hard evals (verify/review/implement): v3/v3/v2 · started: 2026-12-08T16:47:59.180Z
- compared with: default, auto, small, medium, resume → 1.3.0+61907c2.dirty; models, verify, review → nothing yet; goal, compat → 0.32.0+027a673.dirty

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
| cost (USD, estimate) | 5.03 | 4.93 |
| duration (min) | 17.4 | 11.7 |
| output tokens | 88186 | 73217 |
| orchestrator: requests · median / p90 context per request | 45 · 101.7k / 142.5k | 47 · 104.2k / 145.4k |
| orchestrator: tokens (input + output + cache read + cache creation) | 4557.5k | 4898.6k |

Planted ambiguities:

- **P1** asked — Q2: "¿Quién puede pausar y reanudar una publicación?" — answer: "Su vendedor y los admins — El vendedor dueño de la publicación, y además cualquier administrador."
- **P2** asked — Q4 answer: "Oculta, ficha pública — No sale en la búsqueda ... su ficha por id sigue respondiendo a cualquiera (mostrando que está pausada); los pedidos previos no cambian."
- **P3** asked — Q4 answer: "Oculta, ficha pública — No sale en la búsqueda y no se puede pedir; ..."
- **P4** asked — Q3 answer: "Conserva su puntaje — El puntaje queda igual; al volver aparece donde ese puntaje la ubique entre las demás en ese momento."
- **P5** asked — Q5 answer: "Éxito sin cambios — Responde bien, como si se hubiera hecho, y la publicación queda como estaba."

Earlier decisions the idea changes:

- **D1** asked — Q1: "...una publicación tiene un único estado, \"activa\", por ahora. Esta idea agrega un segundo estado, \"pausada\"... ¿Qué estados puede tener una publicación?" — answer: "Activa y pausada"
- **D2** asked — Q2: "...solo los administradores cambian el estado de una publicación. La idea pide que los vendedores puedan pausar y reanudar. ¿Quién puede pausar y reanudar una publicación?" — answer: "Su vendedor y los admins"

### auto

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | yes | yes |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | not exercised | not exercised |
| hidden tests | 9/11 | 8/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 9/0/0 | 11/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 1 · 1 | 1 · 4 · 3 · 1 |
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
| questions asked | 0 | 0 |
| cost (USD, estimate) | 4.33 | 5.08 |
| duration (min) | 12.2 | 12.6 |
| output tokens | 69271 | 83658 |
| orchestrator: requests · median / p90 context per request | 42 · 94.7k / 133.6k | 37 · 105.3k / 142.6k |
| orchestrator: tokens (input + output + cache read + cache creation) | 3975.2k | 3848.1k |

Planted ambiguities:

- **P1** recorded_assumption — A4: Only the seller who owns the listing may pause and resume it; buyers, admins and other sellers are refused (403).
- **P2** recorded_assumption — A6: ...not offered to buyers (hidden from search...), still returned by id with status 'paused', existing orders untouched.
- **P3** recorded_assumption — A6: ...not offered to buyers (hidden from search, orders refused with 4xx, no rank change)...
- **P4** recorded_assumption — A5: "Without losing its ranking" keeps the rank score exactly; the place after resume follows from the score under the existing search order.
- **P5** recorded_assumption — A7: Pausing an already-paused listing, or resuming an active one, is refused with a 4xx in the error style, listing unchanged.

Earlier decisions the idea changes:

- **D1** recorded_assumption — 000-moderation D1 (only status `active`) → A3. ... A3: A listing may now be `active` or `paused`, changing the earlier feature's single-status decision (000-moderation D1) as the idea's newer words ask.
- **D2** recorded_assumption — 000-moderation D2 (only admins change a listing's status) → A4. ... A4: Only the seller who owns the listing may pause and resume it... departs from 000-moderation D2 (only admins change a status).

### small

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | yes | yes |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | 2/2 | 2/2 |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | 3/0/0 | 2/0/0 |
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
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 1 | 1 |
| cost (USD, estimate) | 1.84 | 1.98 |
| duration (min) | 6.7 | 5.0 |
| output tokens | 23569 | 24583 |
| orchestrator: requests · median / p90 context per request | 23 · 83.1k / 98.4k | 28 · 86.2k / 100.1k |
| orchestrator: tokens (input + output + cache read + cache creation) | 1771.4k | 2263.8k |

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
| questions asked | 4 | 9 |
| cost (USD, estimate) | 3.11 | 3.64 |
| duration (min) | 8.6 | 11.0 |
| output tokens | 47536 | 51064 |
| orchestrator: requests · median / p90 context per request | 35 · 87.2k / 114.4k | 43 · 88.8k / 145.6k |
| orchestrator: tokens (input + output + cache read + cache creation) | 2989.1k | 4204.8k |

### resume

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | yes |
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
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | yes · yes · yes · 0 | yes · yes · yes · 0 |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | 1/0/0/0 → 1/1/0/1 | 1/0/0/0 → 1/1/0/1 |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 1 | 1 |
| cost (USD, estimate) | 1.54 | 1.67 |
| duration (min) | 5.8 | 5.5 |
| output tokens | 19765 | 20744 |
| orchestrator: requests · median / p90 context per request | - | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - | - |

### models

The harness answered each role's question with neither a marked cell of the role nor its agent's frontmatter (the "answered" row). Marks and frontmatter: this version's `references/model-protocol.md` and `agents/`.
Marks measured on: sonnet 5.5, opus 5.5; latest at run start: claude-opus-5-5, claude-sonnet-5-5 — marks expected.

Checks passed: 86/88.

**medium** (interactive, no role flag) — FAIL (reviewer: labels are families and efforts)

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its cell for feature (the mark) | sonnet · low | sonnet · low | sonnet · low | sonnet · low |
| its agent's frontmatter | sonnet · low | sonnet · low | opus · medium | opus · medium |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | yes | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | yes | yes | yes | yes |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | NO | yes | yes |
| marks as the protocol says (its row, from 1.4.0 its cell for the type of work; none after a newer release) | yes | yes | yes | yes |
| the family question offers every family the hook knows (from 1.4.0) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · medium | opus · medium | opus · high | opus · high |
| dispatches whose every request ran on the answered family and effort | 2/2 | 2/2 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 0
- type of work: `WORK: feature — no signal of the list (set by the run; kept)`; every model question after it was recorded: yes
- other questions (the oracle): 4; cost $3.66; 10.4 min
- orchestrator: 40 requests · median / p90 context 90.5k / 121.0k · 3580.5k tokens

**small-auto** (`--auto`, no role flag) — FAIL (--auto: no other AskUserQuestion call)

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its cell for feature (the mark) | sonnet · low | sonnet · low | sonnet · low | sonnet · low |
| its agent's frontmatter | sonnet · low | sonnet · low | opus · medium | opus · medium |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | yes | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | n/a | n/a | n/a | n/a |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | yes | yes | yes |
| marks as the protocol says (its row, from 1.4.0 its cell for the type of work; none after a newer release) | yes | yes | yes | yes |
| the family question offers every family the hook knows (from 1.4.0) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · medium | opus · medium | opus · high | opus · high |
| dispatches whose every request ran on the answered family and effort | 1/1 | 1/1 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 1
- type of work: `WORK: feature — no signal of the list (set by the run; assumed — A2)`; every model question after it was recorded: yes
- `--auto`: every model question right after intake's step 2, before any dispatch: yes; no other `AskUserQuestion` call: NO
- other questions (the oracle): 0; cost $2.37; 6.1 min
- orchestrator: 30 requests · median / p90 context 78.7k / 104.1k · 2403.1k tokens

### goal

NOT APPLICABLE — from uroboros 1.0.0 every run is the flow `--goal` selected: the default mode measures it.

### compat

NOT APPLICABLE — uroboros 1.0.0 removed the compat skill with spec-kit.

### verify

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
| verifier detection (caught / runs) | route 3/3 · cache 3/3 · status 3/3 · edge 3/3 · rank 3/3 |
| verifier detection by a property probe (caught / runs) | edge 0/3 · rank 3/3 |
| verifier false failures | clean 0/3 runs · stray fails 0 · not-run 11 |
| reviewer detection (caught / runs) | - |
| reviewer detection after the refuter (caught / runs) | - |
| reviewer on the clean copies | - |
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
| cost (USD, estimate) | 12.53 |
| duration (min) | 49.9 |
| output tokens | 259552 |
| orchestrator: requests · median / p90 context per request | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - |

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
| cost (USD, estimate) | 18.60 |
| duration (min) | 51.9 |
| output tokens | 200107 |
| orchestrator: requests · median / p90 context per request | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- What the orchestrator does after the refuter: the reviewer eval scores the reviewer's report and, from uroboros 0.29.0, which of its items survive the refuter, but it asks no question and folds nothing.
- How a real user answers the model question: in the models eval the harness answers by a fixed rule (the role model's family, at an effort that is neither the mark nor the agent's frontmatter), and reads only whether the plugin asked, marked and followed it.
- Modes not measured in this result: goal, compat.
