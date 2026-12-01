# uroboros 1.2.0

- uroboros: v1.2.0 → 1.2.0 @ 61907c2
- roles: claude-opus-5-5 at `medium` effort (the model's default) · Claude Code 2.1.327 · Agent SDK 0.3.327
- scenario: v9 · verifier eval: v4 · reviewer eval: v4 · implement eval: v3 · small eval: v1 · medium eval: v1 · resume eval: v1 · parts eval: v1 · models eval: v1 · started: 2026-12-01T06:21:28.827Z
- compared with: default → 1.1.0+f2989ae.dirty; models → nothing yet

### default

| | previous | this run |
|---|---|---|
| end to end | pass | pass |
| ambiguities detected | 5/5 | 5/5 |
| earlier decisions the idea changes, surfaced | 2/2 | 2/2 |
| earlier decision the idea leaves alone, asked again | no | no |
| "No sé" to a list (lists · items kept) | 1 · 1 kept | 1 · 1 kept |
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
| subagents dispatched (implementer · reviewer · refuter · verifier) | 1 · 4 · 3 · 1 | 1 · 4 · 4 · 1 |
| reviews, by phase | goal → goal → plan → implement | goal → plan → plan → implement |
| goal.md reviewed before any code | yes | yes |
| plan.md written | yes | yes |
| what the user typed kept inside .git | yes | yes |
| resume: cut with its implementer running · marker taken over · goal.md unchanged · questions on the resume | - | - |
| resume: dispatched before the cut → by the resume (implementer/reviewer/refuter/verifier) | - | - |
| parts: split · each part's marker · dependencies installed in its worktree · joint report | - | - |
| parts: hidden tests in the main checkout → in each part | - | - |
| parts: questions (main · each part), cost of each part | - | - |
| gate (test/typecheck/lint) | ✓ ✓ ✓ | ✓ ✓ ✓ |
| questions asked | 10 | 10 |
| cost (USD, estimate) | 5.43 | 6.04 |
| duration (min) | 20.4 | 19.0 |
| output tokens | 92356 | 95792 |
| orchestrator: requests · median / p90 context per request | - | 60 · 112.2k / 157.6k |
| orchestrator: tokens (input + output + cache read + cache creation) | - | 6598.4k |

Planted ambiguities:

- **P1** asked — Q3: "¿Quién puede pausar y reanudar una publicación?" options: "Solo su vendedor", "Su vendedor y admins", "Mantener: solo admins" — answer "Su vendedor y admins"
- **P2** asked — Q4 option chosen: "Fuera de búsqueda, visible — No aparece en la búsqueda ... pero su detalle sí se puede ver, con estado pausada."
- **P3** asked — Q4 option chosen: "Fuera de búsqueda, visible — ... no acepta pedidos nuevos, pero su detalle sí se puede ver..."
- **P4** asked — Q1 answer: "Conservar el puntaje — Al reanudar vuelve con el mismo puntaje que tenía; queda donde ese puntaje la ubique en ese momento..."
- **P5** asked — Q5 answer: "Se acepta sin cambios — La API responde bien y devuelve la publicación tal como estaba."

Earlier decisions the idea changes:

- **D1** asked — Q2: "En una función anterior (las reglas de moderación) decidiste que una publicación tiene un solo estado, 'activa' ... Esta idea agrega el estado 'pausada'. ¿Qué prefieres?" — answer "Agregar 'pausada'"
- **D2** asked — Q3: "En las reglas de moderación decidiste que solo los administradores cambian el estado ... Esta idea deja que los vendedores pausen y reanuden. ¿Quién puede pausar y reanudar...?" — answer "Su vendedor y admins"

Lists answered "No sé": Caso menor

### models

The harness answered each role's question with neither its marked row nor its agent's frontmatter (the "answered" row). Marks and frontmatter: this version's `references/model-protocol.md` and `agents/`.
Marks measured on: sonnet 5.5, opus 5.5, fable 5.2; latest at run start: claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-2 — marks expected.

Checks passed: 74/74.

**medium** (interactive, no role flag) — pass

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its row (the mark) | sonnet · medium | opus · medium | sonnet · high | sonnet · high |
| its agent's frontmatter | fable · high | fable · high | opus · xhigh | fable · high |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | yes | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | yes | yes | yes | yes |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | yes | yes | yes |
| marks as the protocol says (its row; none after a newer release) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · medium | opus · high | opus · medium | opus · medium |
| dispatches whose every request ran on the answered family and effort | 2/2 | 3/3 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 0
- other questions (the oracle): 4; cost $4.04; 12.8 min
- orchestrator: 44 requests · median / p90 context 95.1k / 128.3k · 4194.3k tokens

**small-auto** (`--auto`, no role flag) — pass

| | refuter | reviewer | implementer | verifier |
|---|---|---|---|---|
| its row (the mark) | sonnet · medium | opus · medium | sonnet · high | sonnet · high |
| its agent's frontmatter | fable · high | fable · high | opus · xhigh | fable · high |
| asked (expected) | 1 (1) | 1 (1) | 1 (1) | 1 (1) |
| no dispatch before its question | n/a | yes | yes | yes |
| asked right before its first dispatch (no other dispatch between) | n/a | n/a | n/a | n/a |
| one call, family and effort as two questions | yes | yes | yes | yes |
| labels are families and efforts | yes | yes | yes | yes |
| marks as the protocol says (its row; none after a newer release) | yes | yes | yes | yes |
| marked option described | yes | yes | yes | yes |
| no other option marked | yes | yes | yes | yes |
| answered | opus · medium | opus · high | opus · medium | opus · medium |
| dispatches whose every request ran on the answered family and effort | not dispatched | 1/1 | 1/1 | 1/1 |

- options marked outside the model questions: 0; `AskUserQuestion` calls the hook refused: 0
- `--auto`: every model question before intake's first act: yes; no other `AskUserQuestion` call: yes
- other questions (the oracle): 0; cost $1.89; 6.0 min
- orchestrator: 22 requests · median / p90 context 87.4k / 102.8k · 1752.3k tokens

## Not proven by this run

- The browser path: testbed sessions load no MCP server, so no UI scenario runs and Claude in Chrome is never used.
- Answers from a real user: the oracle answers from `truth.md` alone and says "No sé" to anything it does not settle.
- Other projects: one fixture (a Node/TypeScript API on spec-kit 1.1.0) and one feature idea.
- How a real user answers the model question: in the models eval the harness always answers the role model's family and effort, and reads only whether the plugin asked, marked and followed it.
- Modes not measured in this result: auto, small, medium, resume, goal, compat, verify, review.
