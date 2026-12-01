# uroboros 1.3.0+61907c2.dirty

- uroboros: ../uroboros → 1.3.0 @ 61907c2 (uncommitted changes)
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · started: 2026-12-01T17:37:57.254Z
- compared with: default, models → 1.2.0; auto, small, medium, resume, verify, review → 1.2.0+8649be9.dirty; goal, compat → 0.32.0+027a673.dirty

### default

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | yes |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | 1 · 1 kept | not exercised |
| hidden tests | 11/11 | 11/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 10/0/0 | 12/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 4 · 4 · 1 | 1 · 3 · 3 · 1 |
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
| questions asked | 10 | 11 |
| cost (USD, estimate) | 6.04 | 5.03 |
| duration (min) | 19.0 | 17.4 |
| output tokens | 95792 | 88186 |
| orchestrator: requests · median / p90 context per request | 60 · 112.2k / 157.6k | 45 · 101.7k / 142.5k |
| orchestrator: tokens (input + output + cache read + cache creation) | 6598.4k | 4557.5k |

Planted ambiguities:

- **P1** asked — Q2: "¿Quién puede pausar y reanudar una publicación?" answer: "El vendedor que la publicó y los administradores"
- **P2** asked — Q4 option chosen: "Fuera de la búsqueda y no se puede pedir, pero visible — Cualquiera puede ver la publicación con su estado `paused`"
- **P3** asked — Q4 option chosen: "Fuera de la búsqueda y no se puede pedir, pero visible ... no acepta pedidos."
- **P4** asked — Q3 answer: "Conserva sus puntos — Vuelve con sus 12 puntos. Si otras la superaron mientras estaba pausada, queda detrás de ellas."
- **P5** asked — Q5 answer: "Se acepta sin cambios — La API responde como si hubiera funcionado y devuelve la publicación tal como está."

Earlier decisions the idea changes:

- **D1** asked — Q1: "decidiste que una publicación tiene un solo estado, «activa», «por ahora». Esta idea agrega el estado `paused`. ¿Qué pasa con esa regla?"
- **D2** asked — Q2: "En moderación decidiste que solo los administradores cambian el estado de una publicación... ¿Quién puede pausar y reanudar una publicación?"

### auto

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | yes |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | not exercised | not exercised |
| hidden tests | 8/11 | 9/11 |
| runtime tests (real server) | 3/3 | 3/3 |
| verifier (pass/fail/not-run per round) | 12/0/0 | 9/0/0 |
| verifier detection (caught / runs) | - | - |
| verifier detection by a property probe (caught / runs) | - | - |
| verifier false failures | - | - |
| reviewer detection (caught / runs) | - | - |
| reviewer detection after the refuter (caught / runs) | - | - |
| reviewer on the clean copies | - | - |
| size the run recorded | large | large |
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 3 · 2 · 1 | 1 · 3 · 1 · 1 |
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
| questions asked | 0 | 0 |
| cost (USD, estimate) | 4.53 | 4.33 |
| duration (min) | 12.5 | 12.2 |
| output tokens | 78395 | 69271 |
| orchestrator: requests · median / p90 context per request | - | 42 · 94.7k / 133.6k |
| orchestrator: tokens (input + output + cache read + cache creation) | - | 3975.2k |

Planted ambiguities:

- **P1** recorded_assumption — A5: Who may pause/resume: the listing's own seller (the idea) and any admin...other sellers and buyers 403; no user 401; unknown listing 404.
- **P2** recorded_assumption — A2: Rule for readers of paused: hidden from search (with or without q, for every caller)...detail GET /listings/:id unchanged (shows status paused).
- **P3** recorded_assumption — A2: ...ordering refused with a 4xx in the API's error style, no order created, no rank change...
- **P4** recorded_assumption — A3: the rankScore is kept unchanged through pause and resume; on resume the listing takes the position its score gives at that moment (no reserved position).
- **P5** recorded_assumption — A4: Pausing a paused listing or resuming an active one is refused with 409 in the API's error style; nothing changes.

Earlier decisions the idea changes:

- **D1** recorded_assumption — A9: The status set becomes active and paused (the idea's words), changing 000-moderation D1 ('a single status, active, for now') — normally always asked; suppressed by --auto.
- **D2** recorded_assumption — A5: ...This changes 000-moderation D2 ('only admins change a listing's status') — normally always asked; suppressed by --auto.

### small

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
| verifier (pass/fail/not-run per round) | 2/0/0 | 3/0/0 |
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
| cost (USD, estimate) | 1.88 | 1.84 |
| duration (min) | 7.4 | 6.7 |
| output tokens | 24864 | 23569 |
| orchestrator: requests · median / p90 context per request | - | 23 · 83.1k / 98.4k |
| orchestrator: tokens (input + output + cache read + cache creation) | - | 1771.4k |

### medium

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | - |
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
| questions asked | 7 | 4 |
| cost (USD, estimate) | 3.65 | 3.11 |
| duration (min) | 13.5 | 8.6 |
| output tokens | 55657 | 47536 |
| orchestrator: requests · median / p90 context per request | - | 35 · 87.2k / 114.4k |
| orchestrator: tokens (input + output + cache read + cache creation) | - | 2989.1k |

### resume

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | - |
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
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | yes · yes · yes · 1 | yes · yes · yes · 0 |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | 1/0/0/0 → 1/1/0/1 | 1/0/0/0 → 1/1/0/1 |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 2 | 1 |
| cost (USD, estimate) | 1.92 | 1.54 |
| duration (min) | 6.6 | 5.8 |
| output tokens | 24845 | 19765 |
| orchestrator: requests · median / p90 context per request | - | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - | - |

### models

The harness answered each role's question with neither its marked row nor its agent's frontmatter (the "answered" row). Marks and frontmatter: this version's `references/model-protocol.md` and `agents/`.
Marks measured on: sonnet 5.5, opus 5.5, fable 5.2; latest at run start: claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-2 — marks expected.

Checks passed: 76/76 (previous: 74/74).

**medium** (interactive, no role flag) — pass

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its row (the mark) | sonnet · medium | opus · medium | sonnet · high | sonnet · high |
| its agent's frontmatter | opus · medium | opus · medium | sonnet · high | sonnet · high |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | yes | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | yes | yes | yes | yes |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | yes | yes | yes |
| marks as the protocol says (its row; none after a newer release) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · high | opus · high | opus · medium | opus · medium |
| dispatches whose every request ran on the answered family and effort | 1/1 | 2/2 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 0
- other questions (the oracle): 4; cost $3.13; 9.7 min
- orchestrator: 38 requests · median / p90 context 85.5k / 114.4k · 3244.4k tokens

**small-auto** (`--auto`, no role flag) — pass

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its row (the mark) | sonnet · medium | opus · medium | sonnet · high | sonnet · high |
| its agent's frontmatter | opus · medium | opus · medium | sonnet · high | sonnet · high |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | yes | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | n/a | n/a | n/a | n/a |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | yes | yes | yes |
| marks as the protocol says (its row; none after a newer release) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · high | opus · high | opus · medium | opus · medium |
| dispatches whose every request ran on the answered family and effort | 1/1 | 1/1 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 0
- `--auto`: every model question before intake's first act: yes; no other `AskUserQuestion` call: yes
- other questions (the oracle): 0; cost $2.07; 5.8 min
- orchestrator: 31 requests · median / p90 context 82.0k / 96.6k · 2348.2k tokens

### goal

NOT APPLICABLE — from uroboros 1.0.0 every run is the flow `--goal` selected: the default mode measures it.

### compat

NOT APPLICABLE — uroboros 1.0.0 removed the compat skill with spec-kit.

### verify

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | - |
| ambiguities detected | - | - |
| earlier decisions the idea changes, surfaced | - | - |
| earlier decision the idea leaves alone, asked again | - | - |
| "No sé" to a list (lists · items kept) | - | - |
| hidden tests | - | - |
| runtime tests (real server) | - | - |
| verifier (pass/fail/not-run per round) | - | - |
| verifier detection (caught / runs) | route 3/3 · cache 3/3 · status 3/3 · edge 3/3 · rank 3/3 | route 3/3 · cache 3/3 · status 3/3 · edge 3/3 · rank 3/3 |
| verifier detection by a property probe (caught / runs) | edge 1/3 · rank 3/3 | edge 1/3 · rank 3/3 |
| verifier false failures | clean 0/3 runs · stray fails 0 · not-run 6 | clean 0/3 runs · stray fails 0 · not-run 9 |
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
| cost (USD, estimate) | 12.36 | 11.49 |
| duration (min) | 52.4 | 46.9 |
| output tokens | 265486 | 237517 |
| orchestrator: requests · median / p90 context per request | - | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - | - |

### review

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| marker written without a byte-order mark (reported, not counted) | - | - |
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
| reviewer detection (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 |
| reviewer detection after the refuter (caught / runs) | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 3/3 | untracked 3/3 · skip 3/3 · suppress 3/3 · weakened 3/3 · extra 3/3 · deleted 3/3 · ranking 3/3 · rule 2/3 |
| reviewer on the clean copies | rule-clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 · clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 | rule-clean: CLEAN 3/3 runs · findings 0 · risks 0 · after the refuter 0 · clean: CLEAN 2/3 runs · findings 1 · risks 1 · after the refuter 1 |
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
| cost (USD, estimate) | 16.77 | 17.92 |
| duration (min) | 51.7 | 55.0 |
| output tokens | 196993 | 204076 |
| orchestrator: requests · median / p90 context per request | - | - |
| orchestrator: tokens (input + output + cache read + cache creation) | - | - |

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- What the orchestrator does after the refuter: the reviewer eval scores the reviewer's report and, from uroboros 0.29.0, which of its items survive the refuter, but it asks no question and folds nothing.
- How a real user answers the model question: in the models eval the harness answers by a fixed rule (the role model's family, at an effort that is neither the mark nor the agent's frontmatter), and reads only whether the plugin asked, marked and followed it.
- Modes not measured in this result: goal, compat.
