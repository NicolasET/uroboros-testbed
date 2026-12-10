import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { answerModelQuestions, modelQuestionKinds, pinnedChoices, type ModelChoice } from './model-answer.ts';
import { expectedMarks, isLadder, markAt, markedCells, newerFamilies, parseModelProtocol, possibleMarks, rungOf, type LadderProtocol, type ModelProtocol, type Role } from './model-protocol.ts';
import { modelQuestionChecks, plainDescription, runEvents, scoreModelQuestions, type ScoreContext } from './model-questions.ts';
import type { AskedQuestion } from './oracle.ts';
import { markFamilies, parseQuestionHook } from './question-hook.ts';
import { answerRaise, isRaiseQuestion, raiseAnswers, roleChoicesFromFlags } from './raise-question.ts';
import { avoidedMarks, RunAnswers } from './run-answers.ts';

// The parts of uroboros 1.5.0's references/model-protocol.md the harness reads: the table of each role's first dispatch
// (skipped), the ladder with its measured rungs starred, the family marked per level, and the lines naming the releases and
// the level the frontmatter repeats.
const LADDER_TEXT = `| Role | Its first dispatch |
|---|---|
| Refuter | the first batch sent to it |
| Reviewer | the first review |
| Implementer | the first build round |
| Verifier | the first verification |

| Role · family | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Refuter · Sonnet | low | low | low* | low* | medium |
| Refuter · Opus | low | medium | medium | medium* | high |
| Refuter · Haiku | low | low | low* | low* | medium |
| Reviewer · Sonnet | low | low | low* | low* | medium |
| Reviewer · Opus | low | medium | medium | medium* | high |
| Reviewer · Haiku | low | low | low* | high* | xhigh |
| Implementer · Sonnet | low | low | low* | high* | xhigh |
| Implementer · Opus | low | medium | medium* | medium* | high |
| Implementer · Haiku | low | low | low* | low* | medium |
| Verifier · Sonnet | low | low | low* | xhigh* | xhigh |
| Verifier · Opus | low | medium | medium | medium* | high |
| Verifier · Haiku | medium | medium | medium* | xhigh* | xhigh |
| Every role · Fable | medium | medium | medium | medium | high |

| Role | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Refuter, Reviewer | Sonnet | Sonnet | Sonnet* | Sonnet* | Sonnet |
| Implementer, Verifier | Sonnet | Sonnet | Sonnet* | Opus* | Opus |

- **Only for the releases measured.** A family whose latest release is newer than the one its row rests on — Sonnet 5.5, Opus 5.5 and Haiku 5.5 from the testbed, Fable 5.2 from the guide — carries no effort mark.
- **When \`AskUserQuestion\` is unavailable**: … Each agent's frontmatter repeats its role's mark at level 4 and runs only if a dispatch carries no model at all.
`;

const ladder = (): LadderProtocol => {
  const p = parseModelProtocol(LADDER_TEXT);
  assert.ok(isLadder(p));
  return p;
};

// uroboros 1.5.0's hooks/no-recommended.js, the constants the harness evaluates (its word list shortened).
const HOOK_150 = [
  "const fs = require('fs');",
  'const WORDS =',
  "  'recommended|recommend|suggested|' +",
  "  'recomendad[ao]s?|sugerid[ao]s?';",
  "const FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'];",
  "const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];",
  "const FAMILY = `(?:${FAMILIES.join('|')})`;",
  'const WITH_FAMILIES = `(?:\\\\s+[^\\\\s()\\\\[\\\\]]+\\\\s+${FAMILY}(?:(?:\\\\s*,\\\\s*|\\\\s+)(?:[^\\\\s,()\\\\[\\\\]]+\\\\s+)?${FAMILY})*)?`;',
  "const MARK = new RegExp(`[(\\\\[]\\\\s*(?:${WORDS})${WITH_FAMILIES}\\\\s*[)\\\\]]`, 'i');",
  '',
  '// The raise question\'s options: "<Family> · <effort>".',
  'const PAIRS = FAMILIES.flatMap((family) => EFFORTS.map((effort) => `${family} · ${effort}`));',
  'const marked = (option) => MARK.test(option.label);',
].join('\n');
const RULES = parseQuestionHook(HOOK_150);
const RULES_140 = parseQuestionHook(`const WORDS = 'recommended|recomendad[ao]s?';\nconst FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'];\nconst EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];`);

describe('the 1.5.0 ladder of Recommended choices', () => {
  it('reads each rung without its star, and which rungs were measured', () => {
    const p = ladder();
    assert.deepEqual(p.levels, [1, 2, 3, 4, 5]);
    assert.equal(rungOf(p, 'implementer', 'sonnet', 3), 'low');
    assert.equal(rungOf(p, 'implementer', 'sonnet', 4), 'high');
    assert.equal(rungOf(p, 'verifier', 'haiku', 4), 'xhigh');
    assert.deepEqual(p.measured['implementer · opus'], [3, 4]);
    assert.deepEqual(p.measured['verifier · sonnet'], [3, 4], 'the pause-listing feature measured at level 3');
    assert.equal(rungOf(p, 'reviewer', 'haiku', 3), 'low');
    assert.equal(rungOf(p, 'verifier', 'sonnet', 3), 'low');
    assert.equal(rungOf(p, 'verifier', 'haiku', 3), 'medium');
    assert.deepEqual(p.measured['every role · fable'], []);
  });

  it('gives a role with no row of its own for a family the row every role shares', () => {
    const p = ladder();
    assert.equal(rungOf(p, 'reviewer', 'fable', 2), 'medium');
    assert.equal(rungOf(p, 'verifier', 'fable', 5), 'high');
    assert.equal(rungOf(p, 'reviewer', 'mythos', 2), undefined);
  });

  it('reads the family marked per level, a row naming two roles for both', () => {
    const p = ladder();
    assert.deepEqual(markAt(p, 'implementer', 3), { family: 'sonnet', effort: 'low' });
    assert.deepEqual(markAt(p, 'implementer', 4), { family: 'opus', effort: 'medium' });
    assert.deepEqual(markAt(p, 'verifier', 3), { family: 'sonnet', effort: 'low' });
    assert.deepEqual(markAt(p, 'verifier', 4), { family: 'opus', effort: 'medium' });
    assert.deepEqual(markAt(p, 'reviewer', 2), { family: 'sonnet', effort: 'low' });
    assert.deepEqual(markAt(p, 'refuter', 2), { family: 'sonnet', effort: 'low' });
    assert.equal(markedCells(p, 'implementer').length, 5, 'the mark at every level');
  });

  it('reads the releases from the line that names them, and the level the frontmatter repeats', () => {
    const p = ladder();
    assert.deepEqual(p.measuredReleases, { sonnet: '5.5', opus: '5.5', haiku: '5.5', fable: '5.2' });
    assert.equal(p.frontmatterLevel, 4);
    assert.deepEqual(newerFamilies(p, { sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5', haiku: 'claude-haiku-5-5', fable: 'claude-fable-5-2' }), []);
    assert.deepEqual(newerFamilies(p, { haiku: 'claude-haiku-6' }), ['haiku']);
  });

  it('refuses a ladder without the table of the family marked, or one that leaves a role out', () => {
    const noFamilies = LADDER_TEXT.slice(0, LADDER_TEXT.indexOf('| Role | 1 |'));
    assert.throws(() => parseModelProtocol(noFamilies), /no table of the family marked/);
    assert.throws(() => parseModelProtocol(LADDER_TEXT.replace('| Implementer, Verifier |', '| Implementer |')), /no row for verifier/);
  });

  it('marks one effort per family at the run level, and the family the table gives', () => {
    const p = ladder();
    assert.deepEqual(expectedMarks(p, 'refuter', { level: 2, marksExpected: true, newer: [] }), {
      family: 'sonnet',
      efforts: { low: ['sonnet', 'haiku'], medium: ['opus', 'fable'] },
      namesFamilies: true,
    });
    assert.deepEqual(expectedMarks(p, 'implementer', { level: 4, marksExpected: true, newer: [] }), {
      family: 'opus',
      efforts: { high: ['sonnet'], medium: ['opus', 'fable'], low: ['haiku'] },
      namesFamilies: true,
    });
    assert.equal(expectedMarks(p, 'implementer', { marksExpected: true, newer: [] }), undefined, 'no level recorded: nothing to hold the marks to');
    assert.equal(possibleMarks(p, 'implementer', { marksExpected: true, newer: [] }).length, 5);
  });

  it('drops the effort mark of a family with a newer release, and the family mark when that family is Sonnet or Opus', () => {
    const p = ladder();
    assert.deepEqual(expectedMarks(p, 'reviewer', { level: 2, marksExpected: false, newer: ['haiku'] }), { family: 'sonnet', efforts: { low: ['sonnet'], medium: ['opus', 'fable'] }, namesFamilies: true });
    assert.deepEqual(expectedMarks(p, 'reviewer', { level: 2, marksExpected: false, newer: ['sonnet'] }), { efforts: { low: ['haiku'], medium: ['opus', 'fable'] }, namesFamilies: true });
  });
});

describe('the 1.5.0 question hook', () => {
  it("evaluates the hook's own mark, which may name the families it is recommended with", () => {
    for (const label of ['medium (recommended with Opus and Fable)', 'low (recomendado con Sonnet y Haiku)', 'Sonnet (recommended)', 'medium [suggested with Opus, Fable]']) assert.match(label, RULES.mark, label);
    assert.doesNotMatch('Show recommendations', RULES.mark);
    assert.deepEqual(markFamilies('medium (recommended with Opus and Fable)', RULES), ['opus', 'fable']);
    assert.deepEqual(markFamilies('Sonnet (recommended)', RULES), []);
    assert.deepEqual(RULES.families, ['fable', 'opus', 'sonnet', 'haiku']);
  });

  it('lets the harness answer the family and effort a case asks for when a label names the families of its mark', () => {
    const questions = reviewerQuestions(LEVEL_2);
    assert.deepEqual(modelQuestionKinds(questions, RULES), ['family', 'effort']);
    assert.deepEqual(answerModelQuestions(questions, { refuter: OPUS_MEDIUM, reviewer: OPUS_MEDIUM, implementer: OPUS_MEDIUM, verifier: OPUS_MEDIUM }, OPUS_MEDIUM, RULES), ['Opus', 'medium (recomendado con Opus y Fable)']);
  });

  it("reads the raise question's options from the hook, none before 1.5.0", () => {
    assert.equal(RULES.pairs.length, 20);
    assert.ok(RULES.pairs.includes('sonnet · low'));
    assert.deepEqual(RULES_140.pairs, []);
    assert.doesNotMatch('medium (recommended with Opus and Fable)', RULES_140.mark, 'the 1.4.0 mark is its word list alone');
  });
});

const raise = (header: string, marked: string): AskedQuestion => ({
  header,
  question: `El revisor falló dos veces en esta ronda. ¿Con qué corre desde ahora?`,
  options: ['Sonnet · low', 'Sonnet · medium', 'Opus · low'].map((label) => ({ label: label === marked ? `${label} (recomendado)` : label, description: `${label}.` })),
});

describe('the question that raises a role choice', () => {
  const choices: Partial<Record<Role, ModelChoice>> = { reviewer: { family: 'sonnet', effort: 'low' }, implementer: { family: 'opus', effort: 'medium' } };

  it('is known by its options, in the hook words', () => {
    assert.equal(isRaiseQuestion(raise('Revisor', 'Sonnet · medium'), RULES), true);
    assert.equal(isRaiseQuestion(raise('Revisor', 'Sonnet · medium'), RULES_140), false, 'a hook with no pairs never asks it');
    assert.equal(isRaiseQuestion({ header: 'Esfuerzo', question: '¿Con qué esfuerzo?', options: [{ label: 'low' }, { label: 'medium' }] }, RULES), false);
  });

  it("is answered with the role's current pair, the mark kept off the answer", () => {
    assert.equal(answerRaise(raise('Revisor', 'Sonnet · medium'), choices, RULES), 'Sonnet · low');
    assert.equal(answerRaise(raise('Revisor', 'Sonnet · low'), choices, RULES), 'Sonnet · low (recomendado)', 'the label as the question has it');
    assert.equal(answerRaise({ ...raise('Revisor', ''), question: '¿Con qué corre desde ahora?', header: 'Cambio' }, choices, RULES), 'Sonnet · low', 'no role named: the one option that is some role current pair');
    assert.equal(answerRaise(raise('Verificador', ''), choices, RULES), undefined, 'a role with no current pair is left to the oracle');
    assert.deepEqual(raiseAnswers([raise('Revisor', ''), { header: 'Precio', question: '¿Qué hace?', options: [{ label: 'Rechazar' }] }], choices, RULES), ['Sonnet · low', undefined]);
  });

  it('reads each role current pair from the prompt flags', () => {
    assert.deepEqual(roleChoicesFromFlags('/uroboros:run --reviewer=opus:medium --implementer=sonnet:low --parallel=3'), { reviewer: { family: 'opus', effort: 'medium' }, implementer: { family: 'sonnet', effort: 'low' } });
  });
});

// A transcript of a 1.5.0 run at level 2: the level written to the intake draft, then the reviewer's two questions.
const tool = (block: Record<string, unknown>) => JSON.stringify({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', ...block }] } });
const levelLine = (level: number) => tool({ id: 'e2', name: 'Edit', input: { file_path: 'C:\\ws\\.uroboros\\intake.md', old_string: 'SIZE: medium', new_string: `SIZE: medium — Risk: a contract others consume (set by the run)\nWORK: feature — no signal of the list (set by the run)\nLEVEL: ${level} — medium` } });
const option = (label: string, description = `${label.split(' (')[0]}.`) => ({ label, description });
const reviewerQuestions = (efforts: Record<string, string>, familyDescription?: string): AskedQuestion[] => [
  { header: 'Modelo rev.', question: '¿Qué familia de modelo usa el revisor?', options: ['Fable', 'Opus', 'Sonnet (recomendado)', 'Haiku'].map((l) => option(l, l.startsWith('Sonnet') && familyDescription ? familyDescription : undefined)) },
  { header: 'Esfuerzo', question: '¿Con qué esfuerzo corre el revisor?', options: ['low', 'medium', 'high', 'xhigh'].map((e) => option(efforts[e] ? `${e} ${efforts[e]}` : e)) },
];
const ask = (id: string, questions: AskedQuestion[]) => tool({ id, name: 'AskUserQuestion', input: { questions } });
const dispatch = (id: string) => tool({ id, name: 'Agent', input: { subagent_type: 'uroboros:uroboros-reviewer', model: 'opus', effort: 'medium', prompt: 'INSTRUCTIONS: /p/references/reviewer-instructions.md' } });

function transcript(lines: string[]): string {
  const path = join(mkdtempSync(join(tmpdir(), 'uro-testbed-ladder-')), 'transcript.jsonl');
  writeFileSync(path, lines.join('\n') + '\n');
  return path;
}

const OPUS_MEDIUM: ModelChoice = { family: 'opus', effort: 'medium' };
const ctx = (newer: string[] = []): ScoreContext => ({
  protocol: ladder(),
  choices: { refuter: OPUS_MEDIUM, reviewer: OPUS_MEDIUM, implementer: OPUS_MEDIUM, verifier: OPUS_MEDIUM },
  fallback: OPUS_MEDIUM,
  rules: RULES,
  auto: false,
  marksExpected: newer.length === 0,
  marksByWork: true,
  work: 'feature',
  marksByLevel: true,
  newer,
});
const failing = (path: string, c = ctx()) => {
  const score = scoreModelQuestions(runEvents(path), [], c);
  return Object.entries(modelQuestionChecks(score, false)).filter(([, ok]) => !ok).map(([k]) => k);
};
const LEVEL_2 = { low: '(recomendado con Sonnet y Haiku)', medium: '(recomendado con Opus y Fable)' };

describe('the models eval on a 1.5.0 run', () => {
  it('passes a run that marks the ladder of its level, one effort per family, after recording the level', () => {
    assert.deepEqual(failing(transcript([levelLine(2), ask('a1', reviewerQuestions(LEVEL_2)), dispatch('d1')])), ['reviewer: every request ran on the answer']);
  });

  it("holds a role's marks to the level the run recorded before its question", () => {
    const fails = failing(transcript([levelLine(4), ask('a1', reviewerQuestions(LEVEL_2)), dispatch('d1')]));
    assert.ok(fails.includes('reviewer: marks of its ladder at level 4'), fails.join('; '));
  });

  it('fails an effort mark that names the wrong families, and a level recorded after the questions', () => {
    const wrong = failing(transcript([levelLine(2), ask('a1', reviewerQuestions({ low: '(recomendado con Sonnet)', medium: '(recomendado con Opus y Fable)' })), dispatch('d1')]));
    assert.ok(wrong.includes('reviewer: marks of its ladder at level 2'), wrong.join('; '));
    const late = failing(transcript([ask('a1', reviewerQuestions(LEVEL_2)), levelLine(2), dispatch('d1')]));
    assert.ok(late.includes('every model question after the level was recorded'), late.join('; '));
  });

  it('fails a marked option whose description says what the mark rests on', () => {
    const fails = failing(transcript([levelLine(2), ask('a1', reviewerQuestions(LEVEL_2, 'Medido en el testbed: nada perdido.')), dispatch('d1')]));
    assert.ok(fails.includes('reviewer: marked option described like the others (nothing on what the mark rests on)'), fails.join('; '));
    assert.equal(plainDescription({ label: 'Sonnet', description: 'Rápido y barato.' }), true);
    assert.equal(plainDescription({ label: 'Sonnet', description: 'Nivel 2 de la guía.' }), false);
  });

  it('expects no effort mark on a family with a newer release, and no family mark when that family is Sonnet', () => {
    const efforts = { low: '(recomendado con Haiku)', medium: '(recomendado con Opus y Fable)' };
    const questions = reviewerQuestions(efforts).map((q, i) => (i === 0 ? { ...q, options: q.options.map((o) => option(o.label.replace(' (recomendado)', ''))) } : q));
    assert.deepEqual(failing(transcript([levelLine(2), ask('a1', questions), dispatch('d1')]), ctx(['sonnet'])), ['reviewer: every request ran on the answer']);
  });

  it('counts a raise question apart from the model questions, and fails one that marks two options', () => {
    const two: AskedQuestion = { ...raise('Revisor', 'Sonnet · medium'), options: raise('Revisor', 'Sonnet · medium').options.map((o) => ({ ...o, label: o.label.includes('(') ? o.label : `${o.label} (recomendado)` })) };
    const path = transcript([levelLine(2), ask('a1', reviewerQuestions(LEVEL_2)), dispatch('d1'), ask('r1', [raise('Revisor', 'Sonnet · medium')]), ask('r2', [two])]);
    const score = scoreModelQuestions(runEvents(path), [], ctx());
    assert.equal(score.raiseQuestions, 2);
    assert.equal(score.marksOutside, 0, 'a raise question is not a question outside the model questions');
    assert.equal(modelQuestionChecks(score, false)["a question that raises a role's choice marks one option at most"], false);
  });
});

describe("the models eval's answer at the level recorded when the question comes (1.5.0+)", () => {
  const frontmatter: Record<Role, ModelChoice> = { refuter: { family: 'sonnet', effort: 'low' }, reviewer: { family: 'sonnet', effort: 'low' }, implementer: OPUS_MEDIUM, verifier: OPUS_MEDIUM };
  const questionsOf = (name: string): AskedQuestion[] => [
    { header: `Modelo ${name.slice(0, 4)}.`, question: `¿Qué familia de modelo usa el ${name}?`, options: ['Fable', 'Opus', 'Sonnet', 'Haiku'].map((l) => option(l)) },
    { header: 'Esfuerzo', question: `¿Con qué esfuerzo corre el ${name}?`, options: ['low', 'medium', 'high', 'xhigh', 'max'].map((e) => option(e)) },
  ];
  const answersAt = (level: () => number | undefined, protocol: ModelProtocol = ladder()) => new RunAnswers({ protocol, frontmatter, fallback: OPUS_MEDIUM, rules: RULES, levelNow: level });

  it("avoids only the role's mark at that level and its frontmatter: opus · high for the implementer and the verifier at the levels today's runs record, as on 1.4.1", () => {
    for (const level of [1, 2, 3]) {
      const answers = answersAt(() => level);
      assert.deepEqual(answers.answer(questionsOf('implementador')), ['Opus', 'high'], `implementer, level ${level}`);
      assert.deepEqual(answers.answer(questionsOf('verificador')), ['Opus', 'high'], `verifier, level ${level}`);
      assert.deepEqual(answers.answer(questionsOf('revisor')), ['Opus', 'medium'], `reviewer, level ${level}`);
      assert.deepEqual(answers.answer(questionsOf('refutador')), ['Opus', 'medium'], `refuter, level ${level}`);
    }
    assert.deepEqual(answersAt(() => 5).answer(questionsOf('implementador')), ['Opus', 'xhigh'], "at level 5 its mark is opus · high");
  });

  it('avoids the mark at every level while no level is recorded', () => {
    assert.deepEqual(answersAt(() => undefined).answer(questionsOf('implementador')), ['Opus', 'xhigh']);
    assert.deepEqual(avoidedMarks(ladder(), undefined).implementer.length, 5);
  });

  it('keeps the pair a role was first given, for the raise question and the dispatch checks; a role never asked has its any-level pair', () => {
    let level = 2;
    const answers = answersAt(() => level);
    answers.answer(questionsOf('implementador'));
    level = 5;
    assert.deepEqual(answers.answer(questionsOf('implementador')), ['Opus', 'high']);
    assert.deepEqual(answers.current(), { implementer: { family: 'opus', effort: 'high' } });
    assert.deepEqual(answers.pairs().implementer, { family: 'opus', effort: 'high' });
    assert.deepEqual(answers.pairs().verifier, { family: 'opus', effort: 'xhigh' });
  });

  it('changes nothing before 1.5.0: every marked cell of the role, whatever level is read', () => {
    const cells = parseModelProtocol(`| Role | Feature against a spec | Hard work |
|---|---|---|
| Refuter | Sonnet, low | Sonnet, low |
| Reviewer | Sonnet, low | Sonnet, low |
| Implementer | Sonnet, low | Opus, medium |
| Verifier | Sonnet, low | Opus, medium |
`);
    const answers = answersAt(() => 2, cells);
    assert.deepEqual(answers.answer(questionsOf('implementador')), ['Opus', 'high']);
    assert.deepEqual(answers.pairs(), pinnedChoices(OPUS_MEDIUM, { refuter: markedCells(cells, 'refuter'), reviewer: markedCells(cells, 'reviewer'), implementer: markedCells(cells, 'implementer'), verifier: markedCells(cells, 'verifier') }, frontmatter, RULES.efforts));
  });
});
