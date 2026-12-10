// The models eval's answers to each role's model and effort question over one run. Up to uroboros 1.4.x a role's answer
// stays clear of every marked cell of the role and of its agent's frontmatter (model-answer.ts, `pinnedChoices`). From
// 1.5.0, whose marks follow the run's level, it stays clear of the role's mark at the level the run has recorded when the
// question arrives — read from the run's state on disk, as the scoring reads the `LEVEL:` line — and of the frontmatter;
// with no level recorded yet, of the mark at every level, so the answer can never be a mark. A role keeps the pair it was
// first given: that pair is the one its dispatches are checked against and a question that raises its choice is answered with.
import { answerModelQuestions, pinnedChoices, questionRoles, type ModelChoice } from './model-answer.ts';
import { isLadder, markAt, markedCells, ROLES, type MarkedCell, type ModelProtocol, type Role } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import type { QuestionRules } from './question-hook.ts';

/** The cells a role's answer stays clear of: its mark at the level given (1.5.0+), or every cell it may mark when no level is. */
export function avoidedMarks(protocol: ModelProtocol, level: number | undefined): Record<Role, MarkedCell[]> {
  const of = (role: Role): MarkedCell[] => {
    if (!isLadder(protocol) || level === undefined) return markedCells(protocol, role);
    const mark = markAt(protocol, role, level);
    return mark ? [mark] : [];
  };
  return Object.fromEntries(ROLES.map((role) => [role, of(role)])) as Record<Role, MarkedCell[]>;
}

export interface RunAnswersOptions {
  protocol: ModelProtocol;
  frontmatter: Record<Role, ModelChoice>;
  /** The role model's family at its default effort: where the search for an answer starts, and the answer to a question that names no role. */
  fallback: ModelChoice;
  rules: QuestionRules;
  /** The level the run has recorded now; undefined before it records one, or for a version that marks by no level. */
  levelNow: () => number | undefined;
}

export class RunAnswers {
  private readonly given: Partial<Record<Role, ModelChoice>> = {};
  private readonly anyLevel: Record<Role, ModelChoice>;

  constructor(private readonly options: RunAnswersOptions) {
    this.anyLevel = this.pinsAt(undefined);
  }

  private pinsAt(level: number | undefined): Record<Role, ModelChoice> {
    const { protocol, frontmatter, fallback, rules } = this.options;
    return pinnedChoices(fallback, avoidedMarks(protocol, level), frontmatter, rules.efforts);
  }

  /** One answer per question of a call (undefined for a question that is not a model question); each role answered keeps its pair. */
  answer(questions: AskedQuestion[]): (string | undefined)[] {
    const choices = { ...this.pinsAt(this.options.levelNow()), ...this.given };
    const answers = answerModelQuestions(questions, choices, this.options.fallback, this.options.rules);
    questionRoles(questions, this.options.rules).forEach((role, i) => {
      if (role && answers[i] !== undefined) this.given[role] ??= choices[role];
    });
    return answers;
  }

  /** The pairs given so far: what a question that raises a role's choice is answered with. */
  current(): Partial<Record<Role, ModelChoice>> {
    return { ...this.given };
  }

  /** Each role's pair for the run: the one it was given, or for a role never asked the one that avoids its mark at every level. */
  pairs(): Record<Role, ModelChoice> {
    return { ...this.anyLevel, ...this.given };
  }
}
