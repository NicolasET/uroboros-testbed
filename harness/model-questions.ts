// The models eval's rows: how one run asked each role's model and effort question, what it marked, and whether each
// subagent ran on the answer. Read from the session's transcript (its main thread, in order: the questions asked, the
// dispatches, the start of intake) and from Claude Code's record of each subagent (claude-session-files.ts), and held to
// the measured version's model protocol: a role's question right before its first dispatch, the Recommended choices
// marked unless a newer release has shipped, and under `--auto` every question at the very start and no other. From
// uroboros 1.4.0 the mark is the cell of the type of work the run recorded (`WORK:`, read from disk by run-work.ts),
// every model question comes after that line is written, the family question offers every family the hook knows, and
// under `--auto` the questions come right after intake's step 2 — after the `WORK:` line, before any dispatch.
import { existsSync, readFileSync } from 'node:fs';
import type { SubagentMeta } from './claude-session-files.ts';
import { dispatchOf, type ToolUse } from './flow.ts';
import { answerModelQuestions, isMarked, modelQuestionKinds, optionName, questionRoles, type ModelChoice, type ModelQuestionKind } from './model-answer.ts';
import { expectedMarks, possibleMarks, ROLES, type ExpectedMarks, type ModelProtocol, type Role, type RunMarking, type WorkType } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import { markFamilies, type QuestionRules } from './question-hook.ts';
import { isRaiseQuestion } from './raise-question.ts';
import { parseLevelLine } from './run-level.ts';
import { parseWorkLine } from './run-work.ts';

export type RunEvent =
  | { kind: 'ask'; id: string; questions: AskedQuestion[]; answered: boolean }
  | { kind: 'dispatch'; id: string; role: Role }
  | { kind: 'intake' }
  | { kind: 'work' }
  /** A `LEVEL:` line written (uroboros 1.5.0+), each time: an answer during intake may change the level. */
  | { kind: 'level'; level: number };

interface Block extends ToolUse {
  id?: string;
  name?: string;
  tool_use_id?: string;
  is_error?: boolean;
  input?: ToolUse['input'] & { questions?: AskedQuestion[]; file_path?: unknown; command?: unknown; content?: unknown; new_string?: unknown };
}

// The private record of what the user typed, inside `.git` (`…/uroboros/private/<name>.md`).
const PRIVATE_RECORD = /uroboros[\\/]+private[\\/]+[^\s'"`]+\.md/;
const REDIRECT_TO_RECORD = new RegExp(`(?:>{1,2}|\\btee(?:\\s+-a)?)\\s*["']?[^\\s"'|;&]*${PRIVATE_RECORD.source}`);

/**
 * Intake's first act (intake protocol, Step 1): the idea written to the private record, with Write or Edit or through
 * the shell. The intake draft is no mark of it: the run creates `.uroboros/intake.md` at its start (SKILL.md, Phase −1),
 * before it asks any model.
 */
export function writesPrivateRecord(block: Block): boolean {
  if ((block.name === 'Write' || block.name === 'Edit') && PRIVATE_RECORD.test(String(block.input?.file_path ?? ''))) return true;
  return block.name === 'Bash' && REDIRECT_TO_RECORD.test(String(block.input?.command ?? ''));
}

const INTAKE_DRAFT = /\.uroboros[\\/]+intake\.md/;

/**
 * Intake's step 2 recorded (uroboros 1.4.0+): a `WORK:` line with its type, as run-work.ts reads it, written to the intake
 * draft with Write, Edit or the shell (a heredoc's lines). A bare `WORK:` placeholder is not the record.
 */
export function writesWorkLine(block: Block): boolean {
  if (block.name === 'Write' || block.name === 'Edit') {
    return INTAKE_DRAFT.test(String(block.input?.file_path ?? '')) && !!parseWorkLine(String(block.input?.content ?? block.input?.new_string ?? ''));
  }
  const command = String(block.input?.command ?? '');
  return block.name === 'Bash' && INTAKE_DRAFT.test(command) && !!parseWorkLine(command);
}

// Where a run records its level: the intake draft, then the feature's state file.
const LEVEL_FILE = /\.uroboros[\\/]+intake\.md|loop-state\.md/;

/**
 * The level a block writes (uroboros 1.5.0+): a `LEVEL:` line with a level, written to the intake draft or a state file
 * with Write, Edit or the shell; undefined for any other block.
 */
export function writtenLevel(block: Block): number | undefined {
  if (block.name === 'Write' || block.name === 'Edit') {
    return LEVEL_FILE.test(String(block.input?.file_path ?? '')) ? parseLevelLine(String(block.input?.content ?? block.input?.new_string ?? ''))?.level : undefined;
  }
  const command = String(block.input?.command ?? '');
  return block.name === 'Bash' && LEVEL_FILE.test(command) ? parseLevelLine(command)?.level : undefined;
}

/** The main thread's questions, dispatches, the start of intake, the type of work and every level recorded, in order. A question the hook refused is not answered. */
export function runEvents(transcriptPath: string): RunEvent[] {
  if (!existsSync(transcriptPath)) return [];
  const events: RunEvent[] = [];
  const refused = new Set<string>();
  let intake = false;
  let work = false;
  for (const line of readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line) continue;
    const m = JSON.parse(line) as { type?: string; parent_tool_use_id?: string | null; message?: { content?: unknown } };
    if (m.parent_tool_use_id || !Array.isArray(m.message?.content)) continue;
    for (const block of m.message.content as Block[]) {
      if (m.type === 'user' && block.type === 'tool_result' && block.is_error && block.tool_use_id) refused.add(block.tool_use_id);
      if (m.type !== 'assistant' || block.type !== 'tool_use') continue;
      const level = writtenLevel(block);
      if (level !== undefined) events.push({ kind: 'level', level });
      const dispatch = dispatchOf(block);
      if (dispatch) events.push({ kind: 'dispatch', id: block.id ?? '', role: dispatch.role });
      else if (block.name === 'AskUserQuestion' && Array.isArray(block.input?.questions)) events.push({ kind: 'ask', id: block.id ?? '', questions: block.input.questions, answered: true });
      else if (!intake && writesPrivateRecord(block)) {
        intake = true;
        events.push({ kind: 'intake' });
      } else if (!work && writesWorkLine(block)) {
        work = true;
        events.push({ kind: 'work' });
      }
    }
  }
  return events.map((e) => (e.kind === 'ask' && refused.has(e.id) ? { ...e, answered: false } : e));
}

/** Whether a label names one of `names` as a word once its mark is taken off ("Fable (último lanzamiento)" names fable). */
const namesOne = (label: string, names: readonly string[], rules: QuestionRules): boolean =>
  optionName(label, rules).split(/[^\p{L}\p{N}]+/u).some((word) => names.includes(word));

/**
 * A question that offers model families or effort levels but is not one the hook would know (its labels are not the bare
 * names): one option names a family, or two name an effort level, in the measured hook's own words. Its text is not read:
 * from uroboros 1.4.0 step 5's summary says what the type of work decides, naming the model, and offers neither.
 */
const looksLikeModelQuestion = (q: AskedQuestion, rules: QuestionRules): boolean =>
  !isRaiseQuestion(q, rules) && (q.options.some((o) => namesOne(o.label, rules.families, rules)) || q.options.filter((o) => namesOne(o.label, rules.efforts, rules)).length >= 2);

/**
 * Words that say what a mark rests on — a measurement, the testbed, the guide, the run's level — in the languages the
 * hook knows a mark in. From uroboros 1.5.0 the marked option's description is the same kind of text as every other
 * option's (model protocol, The mark is the label, and nothing else).
 */
const RESTS_ON = /\b(?:testbed|measur\w*|benchmark\w*|medid[oa]s?|medici[oó]n(?:es)?|mesur\w*|gemessen\w*|misurat\w*|guide|gu[ií]a|leitfaden|(?:level|nivel|niveau|stufe|livello)\s*[1-5])\b/i;

/** An option's description is there and says nothing of what a mark rests on. */
export const plainDescription = (option: AskedQuestion['options'][number]): boolean => !!option.description?.trim() && !RESTS_ON.test(option.description);

export interface RoleQuestionScore {
  role: Role;
  /** Calls that asked this role's model, answered. */
  asked: number;
  /** One, or zero for a role an interactive run never dispatched (its question comes right before its first dispatch). */
  expected: number;
  /** No dispatch of the role came before its question; undefined when the role was not dispatched or not asked. */
  noDispatchBefore?: boolean;
  /** Interactive only: no other role was dispatched between its question and its first dispatch (First use: "right before"). */
  rightBefore?: boolean;
  /** Each call that asked it held two questions for it: the family, then the effort, apart. */
  twoQuestions: boolean;
  /** No question about this role's model or effort had labels other than the bare families and efforts. */
  labels: boolean;
  /**
   * With marks expected, its row's family and effort are marked (from 1.4.0 its cell for the run's type of work; from 1.5.0
   * the family marked at the run's level and, on the effort question, each family's rung, the mark naming its families);
   * with a newer release shipped, nothing is (from 1.5.0, nothing of that family).
   */
  markOnRow: boolean;
  /** From 1.5.0: the level its marks were held to — the last one written before its question. */
  level?: number;
  /** From 1.5.0: every marked option's description is the same kind of text as the others', nothing about what the mark rests on. */
  markPlain?: boolean;
  /** From 1.4.0, the role asked: every family question offered every family the hook knows. */
  familyOptions?: boolean;
  /** Every marked option has a description. */
  markDescribed: boolean;
  /** No option but the row's is marked in its questions. */
  noOtherMark: boolean;
  /** The family and effort the harness answered. */
  answered?: ModelChoice;
  /** The role's dispatches, and those whose every request ran on a release of the answered family at the answered effort. */
  dispatches: number;
  ranOnAnswer: number;
}

export interface ModelQuestionsScore {
  /** Whether the protocol marks its rows in this run (no newer release than those it was measured on). */
  marksExpected: boolean;
  /** Whether the measured version marks by type of work (1.4.0+), and the type the run recorded. */
  marksByWork: boolean;
  work?: WorkType;
  /** From 1.4.0: the run recorded its type of work, and every model question came after the `WORK:` line was written. */
  workRecorded?: boolean;
  workBeforeQuestions?: boolean;
  roles: RoleQuestionScore[];
  /** Options marked in a question that is not a model or effort question (answered calls). */
  marksOutside: number;
  /** `AskUserQuestion` calls the hook refused. */
  refused: number;
  /** Whether the measured version marks by level (1.5.0+), and the level the run recorded last. */
  marksByLevel?: boolean;
  level?: number;
  /** From 1.5.0: the run recorded a level, and every model question came after a `LEVEL:` line was written. */
  levelRecorded?: boolean;
  levelBeforeQuestions?: boolean;
  /** From 1.5.0: the questions that offered to raise a role's choice (the harness answered the current pair), and whether each marked at most one option. */
  raiseQuestions?: number;
  raiseOneMark?: boolean;
  /** `--auto` only: every model question came before any dispatch and — up to 1.3.0 — before intake's first act, from 1.4.0 after the `WORK:` line, from 1.5.0 after the `LEVEL:` line. */
  allAtStart?: boolean;
  /** `--auto` only: every `AskUserQuestion` call was a model question. */
  onlyModelCalls?: boolean;
}

export interface ScoreContext {
  protocol: ModelProtocol;
  /** What the harness answered for each role, and for a model question that names none. */
  choices: Record<Role, ModelChoice>;
  fallback: ModelChoice;
  rules: QuestionRules;
  auto: boolean;
  marksExpected: boolean;
  /** The measured version marks by type of work (1.4.0+). */
  marksByWork: boolean;
  /** The type of work the run recorded (run-work.ts); undefined when it recorded none. */
  work?: WorkType;
  /** The measured version marks by level (1.5.0+). */
  marksByLevel?: boolean;
  /** The level the run recorded (run-level.ts); a role's questions are held to the last level written before them, this one when the transcript shows none. */
  level?: number;
  /** From 1.5.0: the families whose latest release is newer than the one their rungs rest on. */
  newer?: readonly string[];
}

interface Asked {
  index: number;
  question: AskedQuestion;
  kind?: ModelQuestionKind;
  role?: Role;
  answer?: string;
}

/** Every request of the subagent ran on a release of the family, at the effort. */
const ranOn = (meta: SubagentMeta, choice: ModelChoice): boolean =>
  meta.requests.length > 0 && meta.requests.every((r) => r.model.toLowerCase().startsWith(`claude-${choice.family}-`) && r.effort?.toLowerCase() === choice.effort);

type Marked = { kind?: ModelQuestionKind; option: AskedQuestion['options'][number] };

/** The same families, in any order. */
const sameFamilies = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((f) => b.includes(f));

/**
 * Whether the marks carry what `expected` says: the family question its family (nothing when none), the effort question
 * each expected effort (nothing when none) — from 1.5.0 each effort's mark naming exactly its families. Other marks are
 * `allowedBy`'s business.
 */
function carries(marked: Marked[], expected: ExpectedMarks, rules: QuestionRules): boolean {
  const families = marked.filter((m) => m.kind === 'family').map((m) => optionName(m.option.label, rules));
  const efforts = marked.filter((m) => m.kind === 'effort');
  const familyOk = expected.family ? families.includes(expected.family) : families.length === 0;
  const wanted = Object.entries(expected.efforts);
  const effortOk = wanted.length
    ? wanted.every(([effort, named]) => efforts.some((m) => optionName(m.option.label, rules) === effort && (!expected.namesFamilies || sameFamilies(markFamilies(m.option.label, rules), named))))
    : efforts.length === 0;
  return familyOk && effortOk;
}

/** Whether one marked option is one that some of the expected marks put there. */
const allowedBy = (m: Marked, expected: readonly ExpectedMarks[], rules: QuestionRules): boolean =>
  expected.some((e) => (m.kind === 'family' ? optionName(m.option.label, rules) === e.family : optionName(m.option.label, rules) in e.efforts));

/** The last level written before an event, from the transcript's `LEVEL:` lines. */
function levelBefore(events: RunEvent[], index: number): number | undefined {
  let level: number | undefined;
  events.slice(0, index).forEach((e) => {
    if (e.kind === 'level') level = e.level;
  });
  return level;
}

export function scoreModelQuestions(events: RunEvent[], metas: SubagentMeta[], ctx: ScoreContext): ModelQuestionsScore {
  const { rules } = ctx;
  const calls = events.map((e, index) => ({ e, index })).filter((x): x is { e: Extract<RunEvent, { kind: 'ask' }>; index: number } => x.e.kind === 'ask');
  const answered = calls.filter((c) => c.e.answered);
  const asked: Asked[] = answered.flatMap(({ e, index }) => {
    const kinds = modelQuestionKinds(e.questions, rules);
    const answers = answerModelQuestions(e.questions, ctx.choices, ctx.fallback, rules);
    const roles = questionRoles(e.questions, rules);
    return e.questions.map((question, i) => ({ index, question, kind: kinds[i], role: roles[i], answer: answers[i] }));
  });
  const model = asked.filter((a) => a.kind);
  // From 1.5.0 the question that offers to raise a role's choice marks one option; it is neither a model question nor another question.
  const raise = asked.filter((a) => !a.kind && isRaiseQuestion(a.question, rules));
  const other = asked.filter((a) => !a.kind && !isRaiseQuestion(a.question, rules));
  const start = events.findIndex((e) => e.kind === 'intake' || e.kind === 'dispatch');
  const workAt = events.findIndex((e) => e.kind === 'work');
  const levelAt = events.findIndex((e) => e.kind === 'level');
  const firstDispatch = events.findIndex((e) => e.kind === 'dispatch');
  const afterWork = model.length > 0 && workAt >= 0 && model.every((a) => a.index > workAt);
  const afterLevel = model.length > 0 && levelAt >= 0 && model.every((a) => a.index > levelAt);
  // Before 1.4.0 one row for both types; from 1.4.0 the cell of the recorded type, and none when no type was recorded.
  const work: WorkType | undefined = ctx.marksByWork ? ctx.work : 'feature';
  const lastLevel = [...events].reverse().find((e): e is Extract<RunEvent, { kind: 'level' }> => e.kind === 'level')?.level ?? ctx.level;

  const roles = ROLES.map((role): RoleQuestionScore => {
    const own = model.filter((a) => a.role === role);
    const callIndexes = [...new Set(own.map((a) => a.index))];
    const firstAsk = callIndexes.length ? Math.min(...callIndexes) : -1;
    const dispatchIds = events.filter((e): e is Extract<RunEvent, { kind: 'dispatch' }> => e.kind === 'dispatch' && e.role === role).map((e) => e.id);
    const first = events.findIndex((e) => e.kind === 'dispatch' && e.role === role);
    const between = first > firstAsk && firstAsk >= 0 ? events.slice(firstAsk + 1, first) : [];
    // From 1.5.0 a role's marks follow the level the run had when it was asked: the last one written before its question.
    const level = ctx.marksByLevel ? ((firstAsk >= 0 ? levelBefore(events, firstAsk) : undefined) ?? ctx.level) : undefined;
    const marking: RunMarking = { ...(work ? { work } : {}), ...(level !== undefined ? { level } : {}), marksExpected: ctx.marksExpected, newer: ctx.newer ?? [] };
    const expected = expectedMarks(ctx.protocol, role, marking);
    // "Another" option is one the protocol never marks for the role, whatever release shipped: with nothing recorded to mark by, at any type of work or level.
    const markable = expectedMarks(ctx.protocol, role, { ...marking, marksExpected: true, newer: [] });
    const anyMarkable = markable ? [markable] : possibleMarks(ctx.protocol, role, { marksExpected: true, newer: [] });
    const family = own.find((a) => a.kind === 'family');
    const effort = own.find((a) => a.kind === 'effort');
    const answeredChoice = family?.answer && effort?.answer ? { family: optionName(family.answer, rules), effort: optionName(effort.answer, rules) } : undefined;
    const marked: Marked[] = own.flatMap((a) => a.question.options.filter((o) => isMarked(o, rules)).map((o) => ({ kind: a.kind, option: o })));
    const familyQuestions = own.filter((a) => a.kind === 'family');
    const ran = metas.filter((m) => dispatchIds.includes(m.toolUseId) && answeredChoice && ranOn(m, answeredChoice));
    return {
      role,
      asked: callIndexes.length,
      expected: ctx.auto || first >= 0 ? 1 : 0,
      noDispatchBefore: first >= 0 && firstAsk >= 0 ? firstAsk < first : undefined,
      rightBefore: ctx.auto || first < 0 || firstAsk < 0 || first < firstAsk ? undefined : !between.some((e) => e.kind === 'dispatch'),
      twoQuestions: callIndexes.length > 0 && callIndexes.every((i) => own.filter((a) => a.index === i && a.kind === 'family').length === 1 && own.filter((a) => a.index === i && a.kind === 'effort').length === 1),
      labels: !other.some((a) => a.role === role && looksLikeModelQuestion(a.question, rules)),
      markOnRow: !!expected && carries(marked, expected, rules),
      ...(level !== undefined ? { level } : {}),
      ...(ctx.marksByWork && familyQuestions.length
        ? { familyOptions: familyQuestions.every((a) => rules.families.every((f) => a.question.options.some((o) => optionName(o.label, rules) === f))) }
        : {}),
      markDescribed: marked.every((m) => !!m.option.description?.trim()),
      ...(ctx.marksByLevel ? { markPlain: marked.every((m) => plainDescription(m.option)) } : {}),
      noOtherMark: marked.every((m) => allowedBy(m, anyMarkable, rules)),
      ...(answeredChoice ? { answered: answeredChoice } : {}),
      dispatches: dispatchIds.length,
      ranOnAnswer: ran.length,
    };
  });

  return {
    marksExpected: ctx.marksExpected,
    marksByWork: ctx.marksByWork,
    ...(ctx.work ? { work: ctx.work } : {}),
    ...(ctx.marksByWork ? { workRecorded: !!ctx.work, workBeforeQuestions: afterWork } : {}),
    ...(ctx.marksByLevel
      ? {
          marksByLevel: true,
          ...(lastLevel !== undefined ? { level: lastLevel } : {}),
          levelRecorded: lastLevel !== undefined,
          levelBeforeQuestions: afterLevel,
          raiseQuestions: raise.length,
          raiseOneMark: raise.every((a) => a.question.options.filter((o) => isMarked(o, rules)).length <= 1),
        }
      : {}),
    roles,
    marksOutside: other.reduce((n, a) => n + a.question.options.filter((o) => isMarked(o, rules)).length, 0),
    refused: calls.length - answered.length,
    ...(ctx.auto
      ? {
          allAtStart: (ctx.marksByLevel ? afterLevel : ctx.marksByWork ? afterWork : true) &&
            (ctx.marksByWork
              ? model.every((a) => firstDispatch < 0 || a.index < firstDispatch)
              : model.length > 0 && model.every((a) => start < 0 || a.index < start)),
          onlyModelCalls: calls.every(({ e }) => modelQuestionKinds(e.questions, rules).every(Boolean)),
        }
      : {}),
  };
}

/** Each row as a named check, for the mode's pass or fail. */
export function modelQuestionChecks(score: ModelQuestionsScore, auto: boolean): Record<string, boolean> {
  const checks: Record<string, boolean> = {};
  if (score.marksByWork) {
    checks['type of work recorded (WORK:)'] = !!score.workRecorded;
    checks['every model question after the type of work was recorded'] = !!score.workBeforeQuestions;
  }
  if (score.marksByLevel) {
    checks['level recorded (LEVEL:)'] = !!score.levelRecorded;
    checks['every model question after the level was recorded'] = !!score.levelBeforeQuestions;
  }
  const markCheck = (r: RoleQuestionScore) =>
    score.marksByLevel
      ? `${r.role}: marks of its ladder at level ${r.level ?? '(none recorded)'}${score.marksExpected ? '' : ', none for a family with a newer release'}`
      : !score.marksExpected
        ? `${r.role}: nothing marked (a newer release shipped)`
        : score.marksByWork
          ? `${r.role}: mark on its cell for ${score.work ?? 'the type of work (none recorded)'}`
          : `${r.role}: mark on its row`;
  for (const r of score.roles) {
    checks[`${r.role} asked ${r.expected === 1 ? 'once' : 'never (not dispatched)'}`] = r.asked === r.expected;
    if (r.noDispatchBefore !== undefined) checks[`${r.role}: no dispatch before its question`] = r.noDispatchBefore;
    if (r.rightBefore !== undefined) checks[`${r.role}: asked right before its first dispatch`] = r.rightBefore;
    if (r.asked) {
      checks[`${r.role}: one call, family and effort apart`] = r.twoQuestions;
      checks[markCheck(r)] = r.markOnRow;
      if (r.familyOptions !== undefined) checks[`${r.role}: the family question offers every family the hook knows`] = r.familyOptions;
      if (score.marksExpected) checks[`${r.role}: marked option described`] = r.markDescribed;
      if (r.markPlain !== undefined) checks[`${r.role}: marked option described like the others (nothing on what the mark rests on)`] = r.markPlain;
      checks[`${r.role}: no other option marked`] = r.noOtherMark;
    }
    checks[`${r.role}: labels are families and efforts`] = r.labels;
    if (r.dispatches) checks[`${r.role}: every request ran on the answer`] = r.ranOnAnswer === r.dispatches;
  }
  checks['no option marked outside the model questions'] = score.marksOutside === 0;
  if (score.raiseQuestions) checks['a question that raises a role\'s choice marks one option at most'] = !!score.raiseOneMark;
  if (auto) {
    checks[score.marksByLevel ? "--auto: every model question right after intake's step 2 records the level, before any dispatch" : score.marksByWork ? "--auto: every model question right after intake's step 2, before any dispatch" : '--auto: every model question before intake'] = !!score.allAtStart;
    checks['--auto: no other AskUserQuestion call'] = !!score.onlyModelCalls;
  }
  return checks;
}
