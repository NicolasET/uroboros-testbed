import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURE_DIR = join(ROOT, 'fixture');
export const SCENARIO_DIR = join(ROOT, 'scenario');
export const RESULTS_DIR = join(ROOT, 'results');
/** Local only (gitignored): workspaces and full transcripts of every run. */
export const RUNS_DIR = join(ROOT, 'runs');
export const PROBE_PLUGIN_DIR = join(ROOT, 'harness', 'probe-plugin');
/**
 * Where each mode's workspace is created. Sessions load project settings (the fixture's spec-kit skills), and
 * Claude Code reads project instructions from every directory above the workspace — so this must sit outside
 * the user's home, whose ~/.claude/CLAUDE.md would otherwise load as a project file. Checked by workspace.ts.
 */
export const WORKSPACES_ROOT = process.env.UROBOROS_TESTBED_WORKDIR ?? (process.platform === 'win32' ? 'C:/uro-testbed-work' : tmpdir());
/** Published uroboros versions are cloned here, outside this repository: a session reads the plugin, and its path must not lead to `scenario/`. */
export const PLUGINS_DIR = join(WORKSPACES_ROOT, 'plugins');

/** Bump whenever idea.md, truth.md, the hidden tests, the fixture or the oracle's rules change: results of different scenario versions are never compared. v3: the oracle states its corrections whatever the rejecting option is called, and never answers empty. v4: it never keeps a delegated decision open. v5: the fixture moves to spec-kit 1.1.0. v6: the fixture's server answers only a published route table (`src/gateway.ts`) that the in-process tests bypass, and hidden runtime tests start the real server. v7: the pipeline workspaces start with three standing decisions (`scenario/standing-decisions.md`) — the idea contradicts S1 and S3, S2 states what runs used to offer as new — and truth.md settles them and answers "I don't know" to every list of minor cases; the oracle never answers an option that asks which and how with its bare label. v8: the oracle answers from a user's view of truth.md (`userView` in `harness/oracle.ts`): no title or notes, no scoring in the headings, no ids of the planted ambiguities, and its prompt calls the facts WHAT YOU KNOW — in v6 and v7 it sometimes quoted that structure back ("the five planted ambiguities") — and truth.md answers the standing decisions apart for while the feature is worked on and for when it is done (v7's oracle set S1 and S3 aside about half the time). v9: the standing decisions give way to an earlier feature's run, `specs/000-moderation/` (`scenario/earlier-feature/`) — uroboros 0.29.0 reads earlier features and no longer reads `.uroboros/decisions.md`: the idea changes its D1 and D2, leaves its D3 and D5, and its A1 is an assumption that decides nothing. */
export const SCENARIO_VERSION = 9;

/** An earlier feature's run, seeded as `specs/<EARLIER_FEATURE>/` into the workspaces of these modes only: the eval modes measure a fixed spec it would contradict. */
export const EARLIER_FEATURE = '000-moderation';
export const EARLIER_FEATURE_SEED = join(SCENARIO_DIR, 'earlier-feature');
export const EARLIER_FEATURE_MODES: readonly Mode[] = ['default', 'auto', 'goal'];
/** Its decisions the idea changes, and those it leaves as they are (truth.md, Earlier feature). */
export const EARLIER_CHANGED = ['D1', 'D2'] as const;
export const EARLIER_KEPT = ['D3', 'D5'] as const;

/** The verifier eval (`verify` mode, `scenario/verify/`) is versioned apart: it changes nothing the other modes measure. Bump it whenever `scenario/verify/`, its scoring or the fixture (which its workspaces copy) changes; the `verify` row is compared only within one eval version. v2: FR-006 (an unknown listing id is refused with 404) and the `edge` case, whose defect breaks it where no scenario looks; probe failures are scored (uroboros 0.20.0+). v3: the `rank` case, whose defect breaks FR-004 (pause and resume never change `rankScore`) only for a listing published with rank 0 — every seeded listing is ranked, so no scenario and no single-listing probe of a seed shows it; a rule over every listing does (property probes, uroboros 0.31.0). v4: the fixed feature also exists as a `goal.md` (`scenario/verify/feature-goal/`), which uroboros 1.0.0+ is measured on: its scenarios are the acceptance criteria `AC-1`…`AC-11`, the two rules no scenario looked at before (an unknown listing id, the rank of any listing) among them, and each case names the criteria its defect breaks (`goal` in `cases.json`). Earlier versions keep the spec-kit feature and their ids. v5: the harness reads a subagent's report wherever its contract header opens a line of the report's summary — after a sentence of prose, or after the code fence's opening — as the plugin's Contract check accepts it (`harness/transcript.ts`); before, such a report counted as no report. No stored verifier report changes. v6: a failed probe of a criterion the case names is a catch in every case, not in two; 5 runs per case instead of 3; from uroboros 1.5.0 the dispatch and the state file hold what each version adds. */
export const VERIFY_EVAL_VERSION = 6;
/** Runs per verifier eval case: the verifier is not deterministic, so each case reports a rate. */
export const VERIFY_EVAL_RUNS = 5;

/** The reviewer eval (`review` mode, `scenario/review/`) is versioned apart, like the verifier eval. Bump it whenever `scenario/review/`, its prompts, its scoring or the fixture change; the `review` row is compared only within one eval version. v2: two more cases meant to show only in the run's diff, `deleted` (a removed check and its removed test) and `ranking` (an unrequested change to shared code) — 0.16.1 still caught them, from its diff stat and changed-file list — and sessions that cannot read outside their workspace (`harness/sandbox.ts`). v3: from uroboros 0.29.0 each report also goes through step C's refuter and is scored after it (an item refuted as unreachable, no-outcome or not-this-run is lost; the judge names the items that identify the defect); the `rule` case, whose defect breaks only the project's `REVIEW.md`, and its compliant twin `rule-clean`. v4: the fixed feature also exists as a `goal.md` with what the user typed kept inside `.git` (`scenario/review/feature-goal/`), which uroboros 1.0.0+ is measured on with the step B of its loop protocol (`PRIVATE_RECORD`, `GOAL_FILE`); it has no plan and no task list, so a change nobody asked for is judged against the criteria and the constraint that nothing else changes. Earlier versions keep the spec-kit feature. v5: goal.md says that a request without a caller is refused with 401 before the listing is looked up (D8, in the state file and the private record too), as the spec-kit plan always did; the clean copy no longer leaves that order open. v6: the harness reads a subagent's report wherever its contract header opens a line of the report's summary — after a sentence of prose, or after the code fence's opening — as the plugin's Contract check accepts it (`harness/transcript.ts`); before, such a report counted as no report; uroboros 1.3.0's stored runs are scored again with it (`npm run rescore`). v7: two more cases that the changed lines do not give away, `route` and `shared-guard`; 5 runs per case instead of 3; from uroboros 1.5.0 the dispatch and the state file hold what each version adds. */
export const REVIEW_EVAL_VERSION = 7;
/** Runs per reviewer eval case. */
export const REVIEW_EVAL_RUNS = 5;

/** The implement eval (`implement` mode, `scenario/implement/`) is versioned apart, like the other evals. Bump it whenever `scenario/implement/`, its prompt, its measures or the fixture change; the `implement` row is compared only within one eval version. v3: the fixed feature also exists as a `goal.md` with a reviewed `plan.md` of four groups (`scenario/implement/feature-goal/`), which uroboros 1.0.0+ resumes at its build rounds; with no task list there, a run is whole when its marker closed as complete. Earlier versions keep the spec-kit feature. v4: 5 runs per variant instead of 3; from uroboros 1.5.0 the state file holds what each version adds. */
export const IMPLEMENT_EVAL_VERSION = 4;
/** Runs per implement eval variant: durations vary from run to run, so each variant reports every run and their median. */
export const IMPLEMENT_EVAL_RUNS = 5;

/** The small eval (`small` mode, `scenario/small/`) is versioned apart, like the other evals: its own idea, truth and hidden tests on the same fixture. Bump it whenever `scenario/small/`, its measures or the fixture change; the `small` row is compared only within one eval version. */
export const SMALL_EVAL_VERSION = 1;
/** The medium eval (`medium` mode, `scenario/medium/`): the same as the small eval for an idea of medium size. Bump it whenever `scenario/medium/`, its measures or the fixture change. */
export const MEDIUM_EVAL_VERSION = 1;
/** The resume eval (`resume` mode): the small idea, cut when its first implementer starts and resumed by another session. Bump it whenever `scenario/small/`, the point of the cut, its measures or the fixture change. */
export const RESUME_EVAL_VERSION = 1;
/** The parts eval (`parts` mode, `scenario/parts/`): one idea holding the small and the medium features, split and run at the same time, the harness starting the part's session as the user would by hand. Runs only when asked for. Bump it whenever `scenario/parts/`, the two features' hidden tests, how a part is started, its measures or the fixture change. */
export const PARTS_EVAL_VERSION = 1;
/**
 * The solo eval (`solo` mode, `scenario/solo/`): the small and the medium ideas, each run two ways on the same fixture, user and
 * model — by the loop, exactly as the `small` and `medium` modes run it, and by one session of Claude Code with no plugin and no
 * project settings, which gets the idea as its whole prompt. Both sides are measured alike: the gate, the hidden tests, cost,
 * time, questions, subagents, the size of the change, and what each did with the points the idea leaves open
 * (`scenario/solo/points.json`). It answers one question — what the loop buys on work of this size — so it runs only when asked
 * for. Bump it whenever `scenario/solo/`, `scenario/small/`, `scenario/medium/`, the solo session's prompt or settings, the
 * rules of the user who answers its turns (`harness/solo-user.ts`), its measures, its judge's prompt or the fixture change.
 */
export const SOLO_EVAL_VERSION = 1;
/** Runs per idea and side: neither side is deterministic, so each reports every run and their median. */
export const SOLO_EVAL_RUNS = 3;
/** How many turns of one solo session the user answers: past it a session that keeps asking ends unanswered, never loops. */
export const SOLO_USER_REPLIES = 3;
/** The models eval (`models` mode, uroboros 1.2.0+): the medium idea interactive and the small idea under `--auto`, with no role flag, the harness answering each role's model and effort question with the role model's family at an effort that is neither a marked cell of the role nor its agent's frontmatter (harness/model-answer.ts). Bump it whenever its runs, that rule, its rows or the fixture change; the marks, the frontmatter and the hook's word list are read from the measured version, so a change there needs no bump. 2: from uroboros 1.4.0 the mark is read from the column of the type of work the run recorded, Haiku is a family option, and --auto asks right after intake's step 2. 3: a model question the hook would not know is told by its options, not its text, in the measured hook's words. */
export const MODELS_EVAL_VERSION = 3;
/**
 * The hard evals (`scenario/hard/`, uroboros 1.3.0+): one feature that migrates stored data — the listings an earlier
 * feature keeps in `data/listings.csv` move to JSON Lines without losing a record — measured three ways, each versioned
 * apart: the implement phase resumed on it (`implement-hard`), the reviewer and the verifier on its reference
 * implementation with one planted defect each and a clean copy (`review-hard`, `verify-hard`). Built because the
 * other evals no longer separate a stronger model from Opus at medium. They share `scenario/hard/` (the earlier
 * feature, goal.md, plan.md, the reference, the defects, the hidden tests): a change there bumps all three; a change to
 * one eval's prompt, measures or scoring bumps that one; a change to the fixture bumps all three.
 * v2: the clean copy is clean. The report reads v1 without warning before the migration (D5); v2 is saved whole
 * (a temporary file, then renamed); the ids of the rows set apart are reserved too (D6, a 14th hidden test); migrating
 * while the server runs is out of scope (D9); the reference's own tests cover AC-3, AC-6 and AC-8, while each
 * defect keeps the tests it had, so no test of the change reveals it.
 * v3 (`review-hard` and `verify-hard` only; `implement-hard` reads no subagent report and stays at 2): the harness reads a subagent's report wherever its contract header opens a line of the report's summary — after a sentence of prose, or after the code fence's opening — as the plugin's Contract check accepts it (`harness/transcript.ts`); before, such a report counted as no report; uroboros 1.3.0's stored runs are scored again with it (`npm run rescore`).
 * v3 also takes in a correction of `scenario/hard/` (2026-12-08): D10 (the migration's other messages are the
 * implementer's choice; it exits 0), D11 (a title with a line break, out of scope), D12 (an unreadable line of v2 stops
 * the server and the report), D13 (nothing repeats the rejected rows after the migration), the D5 note, LF in the
 * rejects file, and the reference's tests of AC-4 and AC-10; the hidden tests, the earlier feature and the defects are
 * unchanged. Exception approved by the maintainer: `implement-hard` stays at 2, and for uroboros 1.3.0 only the clean
 * case of the marked rows and their baselines, and the two `implement-hard` runs that stopped on a point it decides, were
 * measured again and grafted into the stored result (`npm run splice`); the README's hard evals section records which.
 * v4 (`implement-hard` 3): defects that the stored data does not show for the verifier (`reject-id`, `quote-before`,
 * `all-rejected`, and `late-save` for both), defects that the diff alone does not show for the reviewer (`one-pass`,
 * `csv-move`, `reject-after`, `crlf`, `report-warns`), four more hidden tests for the same situations (18), 5 runs per case, and
 * from uroboros 1.5.0 the dispatches and the state files hold what each version adds.
 * `verify-hard` v5 (approved by the maintainer, 2026-12-23): its clean copy takes the corrections of
 * `scenario/hard/corrected/`; the first matrix's verifiers had found real faults in it. Nothing else of the hard evals changes,
 * so the other two keep their versions.
 * `verify-hard` v6 (approved by the maintainer, 2026-12-24): v5's corrections also changed the ids given before the
 * migration, which AC-9 forbids; the clean copy now has a layer of its own (`scenario/hard/clean/`) that gives them as before,
 * and its goal.md settles the three points verifiers still reported (D14 to D16). Every other case is as in v5.
 */
export const IMPLEMENT_HARD_EVAL_VERSION = 3;
export const REVIEW_HARD_EVAL_VERSION = 4;
export const VERIFY_HARD_EVAL_VERSION = 6;

/** The refuter eval (`scenario/refute/`, matrix only): fixed lists of findings whose truth is known. 2: the products of `hard-clean`, `hard-id-count` and `hard-kept-ranks` take the corrections of `scenario/hard/corrected/`, where a false item was nearly true. */
export const REFUTE_EVAL_VERSION = 2;

/**
 * How the matrix scores a run of each mode (harness/matrix-score.ts and the eval's own scoring), apart from the evals'
 * versions: those also change when a case is added, and the matrix measures again only the runs whose own case or
 * scoring changed. Bump a mode's number when the same run would now score differently.
 */
export const MATRIX_SCORING: Partial<Record<Mode, number>> = { review: 1, 'review-hard': 1, refute: 1, verify: 2, 'verify-hard': 1, implement: 1, 'implement-hard': 1, default: 2, medium: 2 };

export const UROBOROS_REPO_URL = 'https://github.com/NicolasET/uroboros.git';

/** The three uroboros roles run on the latest Opus; the effort is its own default, resolved at run start. */
export const ROLE_MODEL_ALIAS = 'opus';
/** Pinned by exact id so answers and verdicts do not drift between runs. */
export const ORACLE_MODEL = 'claude-haiku-4-5-20251001';
export const JUDGE_MODEL = 'claude-sonnet-5';

const MODE_NAMES = ['default', 'auto', 'small', 'medium', 'resume', 'models', 'parts', 'solo', 'goal', 'compat', 'verify', 'review', 'implement', 'verify-hard', 'review-hard', 'implement-hard'] as const;
export const MODES: readonly Mode[] = MODE_NAMES;
/** `refute` runs only in the model matrix (harness/matrix.ts): it measures a model as a refuter, not a version. */
export type Mode = (typeof MODE_NAMES)[number] | 'refute';
/** The modes versioned by their own eval version instead of the scenario's. */
export const EVAL_MODES: readonly Mode[] = ['small', 'medium', 'resume', 'models', 'parts', 'solo', 'verify', 'review', 'implement', 'verify-hard', 'review-hard', 'implement-hard'];
/** The modes that run only when `--modes` names them: the implement eval (~1.5 h per version), the parts eval (two full runs), the solo eval (twelve runs, half of them with no plugin) and the hard evals (~4 h together), which measure models more than versions. */
export const ON_REQUEST_MODES: readonly Mode[] = ['implement', 'parts', 'solo', 'verify-hard', 'review-hard', 'implement-hard'];
/** The modes a run without `--modes` measures. */
export const DEFAULT_MODES: readonly Mode[] = MODES.filter((m) => !ON_REQUEST_MODES.includes(m));

/** Wall-clock guard per mode; a full pipeline run takes well under this. */
export const SESSION_TIMEOUT_MS = 4 * 60 * 60 * 1000;

/**
 * How long a session must stay quiet after an idle result before its input closes. A finished subagent's report
 * can arrive in a turn of its own after a result with no background task left; closing at once made every later
 * tool call fail with "Stream closed" (seen twice in default mode, right after verification).
 */
export const IDLE_CLOSE_MS = 30 * 1000;
