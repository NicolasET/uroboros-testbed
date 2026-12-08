// The models eval's answer to uroboros's model and effort question, given by fixed code instead of the oracle, so what is
// measured is how the plugin asks and whether it follows the answer. The question is known the way the measured version's
// own hook knows it (question-hook.ts): in one `AskUserQuestion` call, every option of one question is a model family and
// every option of another is an effort level, once a mark is taken off the label. Each question names its role.
import type { Role } from './model-protocol.ts';
import { ROLES } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import type { QuestionRules } from './question-hook.ts';

/** A family alias and an effort level, lower case, as uroboros's flags write them. */
export interface ModelChoice {
  family: string;
  effort: string;
}

export type ModelQuestionKind = 'family' | 'effort';

/** An option's name: its label without the mark, trimmed, lower case. */
export const optionName = (label: string, rules: QuestionRules): string => label.replace(rules.mark, '').trim().toLowerCase();

export const isMarked = (option: AskedQuestion['options'][number], rules: QuestionRules): boolean =>
  [option.label, option.description].some((text) => typeof text === 'string' && rules.mark.test(text));

const optionsAre = (question: AskedQuestion, names: readonly string[], rules: QuestionRules): boolean =>
  Array.isArray(question.options) && question.options.length > 0 && question.options.every((o) => typeof o.label === 'string' && names.includes(optionName(o.label, rules)));

/** Per question of one call, whether it is the family or the effort question; only when the call holds both. */
export function modelQuestionKinds(questions: AskedQuestion[], rules: QuestionRules): (ModelQuestionKind | undefined)[] {
  const kinds = questions.map((q): ModelQuestionKind | undefined => (optionsAre(q, rules.families, rules) ? 'family' : optionsAre(q, rules.efforts, rules) ? 'effort' : undefined));
  return kinds.includes('family') && kinds.includes('effort') ? kinds : questions.map(() => undefined);
}

// How a question names its role, in English or Spanish. The refuter is a reviewer of questions in some wordings
// ("revisor de preguntas"): those names are read as the refuter before any reviewer word is looked for.
const REFUTER_NAMES = /\b(?:revisor(?:a)? de (?:las )?preguntas|question reviewer|reviewer of (?:the )?questions)\b/gi;
const ROLE_STEMS: Record<Role, RegExp> = {
  refuter: /\brefut/i,
  reviewer: /\breview|\brevis/i,
  implementer: /\bimplement/i,
  verifier: /\bverif/i,
};
// A header chip may shorten the name to its first letters, with or without a dot ("Esfuerzo ref", "Modelo rev.").
// Only in the header: in a sentence, "ver" or "rev" can be other words.
const HEADER_SHORT: Record<Role, RegExp> = {
  refuter: /\bref\b/i,
  reviewer: /\brev\b/i,
  implementer: /\bimpl?\b/i,
  verifier: /\bver\b/i,
};

/** The first role a piece of text names, by position. */
function firstRole(text: string, patterns: Record<Role, RegExp>[]): Role | undefined {
  const plain = text.replace(REFUTER_NAMES, 'refuter');
  const at = ROLES.flatMap((role) => patterns.map((p) => ({ role, index: plain.search(p[role]) }))).filter((x) => x.index >= 0);
  return at.sort((a, b) => a.index - b.index)[0]?.role;
}

/** The role a question names: its header first (full or shortened), then its text. */
export function questionRole(question: AskedQuestion): Role | undefined {
  return firstRole(question.header ?? '', [ROLE_STEMS, HEADER_SHORT]) ?? firstRole(question.question, [ROLE_STEMS]);
}

/**
 * The role of each question of one call. A model question names its role; an effort question that names none belongs to
 * the family question just before it, since the protocol asks each role's family, then its effort, in one call.
 */
export function questionRoles(questions: AskedQuestion[], rules: QuestionRules): (Role | undefined)[] {
  const kinds = modelQuestionKinds(questions, rules);
  const roles: (Role | undefined)[] = [];
  questions.forEach((question, i) => {
    const own = questionRole(question);
    roles.push(own ?? (kinds[i] === 'effort' && kinds[i - 1] === 'family' ? roles[i - 1] : undefined));
  });
  return roles;
}

/**
 * What the harness answers for each role (approved by the maintainer 2026-12-01): the role model's family, at its default
 * effort unless that pair is a marked cell of the role (from uroboros 1.4.0 one per type of work) or its agent's
 * frontmatter in the measured version — then the next effort up that is none of them. A subagent that ran on a mark, or
 * on its agent's own model because the dispatch passed none, then differs from one that ran on the answer.
 */
export function pinnedChoices(roleModel: ModelChoice, marks: Record<Role, readonly ModelChoice[]>, frontmatter: Record<Role, ModelChoice>, efforts: readonly string[]): Record<Role, ModelChoice> {
  const same = (a: ModelChoice, b: ModelChoice) => a.family === b.family && a.effort === b.effort;
  const pick = (role: Role): ModelChoice => {
    const from = Math.max(0, efforts.indexOf(roleModel.effort));
    for (const effort of efforts.slice(from)) {
      const choice = { family: roleModel.family, effort };
      if (!marks[role].some((m) => same(choice, m)) && !same(choice, frontmatter[role])) return choice;
    }
    throw new Error(`no effort of ${roleModel.family} from ${roleModel.effort} up differs from the ${role}'s marked cells and its agent's frontmatter`);
  };
  return Object.fromEntries(ROLES.map((role) => [role, pick(role)])) as Record<Role, ModelChoice>;
}

/** The option whose name is the choice, as its label reads; the choice itself as free text ("Other") when no option has it. */
function pick(question: AskedQuestion, name: string, rules: QuestionRules): string {
  return question.options.find((o) => optionName(o.label, rules) === name)?.label ?? name;
}

/**
 * One answer per question: for a model or effort question, its role's family or effort (`fallback` when the question
 * names no role); undefined for every other question, which the oracle answers.
 */
export function answerModelQuestions(questions: AskedQuestion[], choices: Record<Role, ModelChoice>, fallback: ModelChoice, rules: QuestionRules): (string | undefined)[] {
  const roles = questionRoles(questions, rules);
  return modelQuestionKinds(questions, rules).map((kind, i) => {
    if (!kind) return undefined;
    const question = questions[i]!;
    const role = roles[i];
    const choice = role ? choices[role] : fallback;
    return pick(question, kind === 'family' ? choice.family : choice.effort, rules);
  });
}
