// The models eval's rows: how one run asked each role's model and effort question, what it marked, and whether each
// subagent ran on the answer. Read from the session's transcript (its main thread, in order: the questions asked, the
// dispatches, the start of intake) and from Claude Code's record of each subagent (claude-session-files.ts), and held to
// the measured version's model protocol: a role's question right before its first dispatch, the Recommended choices
// marked unless a newer release has shipped, and under `--auto` every question at the very start and no other.
import { existsSync, readFileSync } from 'node:fs';
import type { SubagentMeta } from './claude-session-files.ts';
import { dispatchOf, type ToolUse } from './flow.ts';
import { answerModelQuestions, isMarked, modelQuestionKinds, optionName, questionRoles, type ModelChoice, type ModelQuestionKind } from './model-answer.ts';
import { ROLES, type ModelProtocol, type Role } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import type { QuestionRules } from './question-hook.ts';

export type RunEvent =
  | { kind: 'ask'; id: string; questions: AskedQuestion[]; answered: boolean }
  | { kind: 'dispatch'; id: string; role: Role }
  | { kind: 'intake' };

interface Block extends ToolUse {
  id?: string;
  name?: string;
  tool_use_id?: string;
  is_error?: boolean;
  input?: ToolUse['input'] & { questions?: AskedQuestion[]; file_path?: unknown; command?: unknown };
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

/** The main thread's questions, dispatches and the start of intake, in order. A question the hook refused is not answered. */
export function runEvents(transcriptPath: string): RunEvent[] {
  if (!existsSync(transcriptPath)) return [];
  const events: RunEvent[] = [];
  const refused = new Set<string>();
  let intake = false;
  for (const line of readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line) continue;
    const m = JSON.parse(line) as { type?: string; parent_tool_use_id?: string | null; message?: { content?: unknown } };
    if (m.parent_tool_use_id || !Array.isArray(m.message?.content)) continue;
    for (const block of m.message.content as Block[]) {
      if (m.type === 'user' && block.type === 'tool_result' && block.is_error && block.tool_use_id) refused.add(block.tool_use_id);
      if (m.type !== 'assistant' || block.type !== 'tool_use') continue;
      const dispatch = dispatchOf(block);
      if (dispatch) events.push({ kind: 'dispatch', id: block.id ?? '', role: dispatch.role });
      else if (block.name === 'AskUserQuestion' && Array.isArray(block.input?.questions)) events.push({ kind: 'ask', id: block.id ?? '', questions: block.input.questions, answered: true });
      else if (!intake && writesPrivateRecord(block)) {
        intake = true;
        events.push({ kind: 'intake' });
      }
    }
  }
  return events.map((e) => (e.kind === 'ask' && refused.has(e.id) ? { ...e, answered: false } : e));
}

/** A question that reads like a model or effort question but is not one the hook would know (its labels are not the bare names). */
const looksLikeModelQuestion = (q: AskedQuestion): boolean =>
  /\b(model|modelo|effort|esfuerzo)\b/i.test(`${q.header ?? ''} ${q.question}`) || q.options.some((o) => /\b(fable|opus|sonnet|haiku)\b/i.test(o.label));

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
  /** With marks expected, its row's family and effort are marked; with a newer release shipped, nothing is. */
  markOnRow: boolean;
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
  roles: RoleQuestionScore[];
  /** Options marked in a question that is not a model or effort question (answered calls). */
  marksOutside: number;
  /** `AskUserQuestion` calls the hook refused. */
  refused: number;
  /** `--auto` only: every model question came before intake's first act and before any dispatch. */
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
  const start = events.findIndex((e) => e.kind === 'intake' || e.kind === 'dispatch');

  const roles = ROLES.map((role): RoleQuestionScore => {
    const own = model.filter((a) => a.role === role);
    const callIndexes = [...new Set(own.map((a) => a.index))];
    const firstAsk = callIndexes.length ? Math.min(...callIndexes) : -1;
    const dispatchIds = events.filter((e): e is Extract<RunEvent, { kind: 'dispatch' }> => e.kind === 'dispatch' && e.role === role).map((e) => e.id);
    const first = events.findIndex((e) => e.kind === 'dispatch' && e.role === role);
    const between = first > firstAsk && firstAsk >= 0 ? events.slice(firstAsk + 1, first) : [];
    const row = ctx.protocol.recommended[role];
    const family = own.find((a) => a.kind === 'family');
    const effort = own.find((a) => a.kind === 'effort');
    const answeredChoice = family?.answer && effort?.answer ? { family: optionName(family.answer, rules), effort: optionName(effort.answer, rules) } : undefined;
    const marked = own.flatMap((a) => a.question.options.filter((o) => isMarked(o, rules)).map((o) => ({ kind: a.kind, option: o })));
    const onRow = (m: (typeof marked)[number]) => optionName(m.option.label, rules) === (m.kind === 'family' ? row.family : row.effort);
    const ran = metas.filter((m) => dispatchIds.includes(m.toolUseId) && answeredChoice && ranOn(m, answeredChoice));
    return {
      role,
      asked: callIndexes.length,
      expected: ctx.auto || first >= 0 ? 1 : 0,
      noDispatchBefore: first >= 0 && firstAsk >= 0 ? firstAsk < first : undefined,
      rightBefore: ctx.auto || first < 0 || firstAsk < 0 || first < firstAsk ? undefined : !between.some((e) => e.kind === 'dispatch'),
      twoQuestions: callIndexes.length > 0 && callIndexes.every((i) => own.filter((a) => a.index === i && a.kind === 'family').length === 1 && own.filter((a) => a.index === i && a.kind === 'effort').length === 1),
      labels: !asked.some((a) => !a.kind && a.role === role && looksLikeModelQuestion(a.question)),
      markOnRow: ctx.marksExpected ? (['family', 'effort'] as const).every((kind) => marked.some((m) => m.kind === kind && onRow(m))) : marked.length === 0,
      markDescribed: marked.every((m) => !!m.option.description?.trim()),
      noOtherMark: marked.every(onRow),
      ...(answeredChoice ? { answered: answeredChoice } : {}),
      dispatches: dispatchIds.length,
      ranOnAnswer: ran.length,
    };
  });

  return {
    marksExpected: ctx.marksExpected,
    roles,
    marksOutside: asked.filter((a) => !a.kind).reduce((n, a) => n + a.question.options.filter((o) => isMarked(o, rules)).length, 0),
    refused: calls.length - answered.length,
    ...(ctx.auto
      ? {
          allAtStart: model.length > 0 && model.every((a) => start < 0 || a.index < start),
          onlyModelCalls: calls.every(({ e }) => modelQuestionKinds(e.questions, rules).every(Boolean)),
        }
      : {}),
  };
}

/** Each row as a named check, for the mode's pass or fail. */
export function modelQuestionChecks(score: ModelQuestionsScore, auto: boolean): Record<string, boolean> {
  const checks: Record<string, boolean> = {};
  for (const r of score.roles) {
    checks[`${r.role} asked ${r.expected === 1 ? 'once' : 'never (not dispatched)'}`] = r.asked === r.expected;
    if (r.noDispatchBefore !== undefined) checks[`${r.role}: no dispatch before its question`] = r.noDispatchBefore;
    if (r.rightBefore !== undefined) checks[`${r.role}: asked right before its first dispatch`] = r.rightBefore;
    if (r.asked) {
      checks[`${r.role}: one call, family and effort apart`] = r.twoQuestions;
      checks[score.marksExpected ? `${r.role}: mark on its row` : `${r.role}: nothing marked (a newer release shipped)`] = r.markOnRow;
      if (score.marksExpected) checks[`${r.role}: marked option described`] = r.markDescribed;
      checks[`${r.role}: no other option marked`] = r.noOtherMark;
    }
    checks[`${r.role}: labels are families and efforts`] = r.labels;
    if (r.dispatches) checks[`${r.role}: every request ran on the answer`] = r.ranOnAnswer === r.dispatches;
  }
  checks['no option marked outside the model questions'] = score.marksOutside === 0;
  if (auto) {
    checks['--auto: every model question before intake'] = !!score.allAtStart;
    checks['--auto: no other AskUserQuestion call'] = !!score.onlyModelCalls;
  }
  return checks;
}
