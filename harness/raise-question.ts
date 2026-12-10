// The question that offers to raise a role's choice mid-run (uroboros 1.5.0+, loop protocol, A choice that proves too
// low): every option is `<Family> · <effort>` — the current pair, the next effort up, the next family at one effort lower —
// and one carries the mark. The harness, not the oracle, answers it, with the role's current pair, so a run keeps the
// models it is measured on and stays comparable with a run that never asked; the session logs that it appeared
// (session.ts). It is known by its options, in the measured hook's own words (`PAIRS`, question-hook.ts): a version
// whose hook has none never asks it.
import type { ModelChoice } from './model-answer.ts';
import { questionRole } from './model-answer.ts';
import { ROLES, type Role } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import type { QuestionRules } from './question-hook.ts';

/** An option's pair: its label without the mark, lower case, ` · ` spaced alike (as the hook reads it). */
export const pairName = (label: string, rules: QuestionRules): string => label.replace(rules.mark, '').trim().toLowerCase().replace(/\s*·\s*/g, ' · ');

const pairOf = (choice: ModelChoice): string => `${choice.family} · ${choice.effort}`;

/** Whether every option of the question is a `<Family> · <effort>` pair the measured hook knows. */
export function isRaiseQuestion(question: AskedQuestion, rules: QuestionRules): boolean {
  return rules.pairs.length > 0 && Array.isArray(question.options) && question.options.length > 0 && question.options.every((o) => typeof o.label === 'string' && rules.pairs.includes(pairName(o.label, rules)));
}

/** The role flags of a `/uroboros:run` prompt (`--reviewer=opus:medium`): each role's current choice. */
export function roleChoicesFromFlags(prompt: string): Partial<Record<Role, ModelChoice>> {
  const choices: Partial<Record<Role, ModelChoice>> = {};
  for (const m of prompt.matchAll(/--(refuter|reviewer|implementer|verifier)=([a-z]+):([a-z]+)/g)) choices[m[1] as Role] = { family: m[2]!, effort: m[3]! };
  return choices;
}

/**
 * The option that is the role's current pair, as its label reads. The role is the one the question names; a question that
 * names none is answered only when exactly one of its options is some role's current pair. Undefined when no option is,
 * or when the role it names has no current pair the harness knows: the oracle answers it then.
 */
export function answerRaise(question: AskedQuestion, choices: Partial<Record<Role, ModelChoice>>, rules: QuestionRules): string | undefined {
  const role = questionRole(question);
  const current = role ? (choices[role] ? [pairOf(choices[role])] : []) : ROLES.flatMap((r) => (choices[r] ? [pairOf(choices[r])] : []));
  const matching = question.options.filter((o) => current.includes(pairName(o.label, rules)));
  return matching.length === 1 ? matching[0]!.label : undefined;
}

/** One answer per question of a call: the current pair for a raise question, undefined for every other. */
export function raiseAnswers(questions: AskedQuestion[], choices: Partial<Record<Role, ModelChoice>>, rules: QuestionRules): (string | undefined)[] {
  return questions.map((q) => (isRaiseQuestion(q, rules) ? answerRaise(q, choices, rules) : undefined));
}
