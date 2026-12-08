import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFrontmatter } from './agent-defaults.ts';
import { answerModelQuestions, modelQuestionKinds, optionName, pinnedChoices, questionRole, questionRoles, type ModelChoice } from './model-answer.ts';
import type { Role } from './model-protocol.ts';
import type { AskedQuestion } from './oracle.ts';
import { parseQuestionHook } from './question-hook.ts';

// The declarations of uroboros 1.2.0's hooks/no-recommended.js the harness reads.
const HOOK_SAMPLE = `const WORDS =
  'recommended|recommend|suggested|preferred|default|' +
  'recomendad[ao]s?|recomendable|sugerid[ao]s?|preferid[ao]s?|por defecto|predeterminad[ao]|' +
  'recommand[ée]e?s?|sugg[ée]r[ée]e?s?|par d[ée]faut|' +
  'empfohlen|voreingestellt|' +
  'consigliat[ao]|predefinit[ao]|' +
  'recomendad[ao]|padr[ãa]o';
const MARK = new RegExp(\`[(\\\\[]\\\\s*(?:\${WORDS})\\\\s*[)\\\\]]\`, 'i');
const FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
`;
const RULES = parseQuestionHook(HOOK_SAMPLE);

const family = (role: string, marked = 'Sonnet'): AskedQuestion => ({
  header: `Modelo ${role}`,
  question: `¿Qué familia de modelo usa el ${role}?`,
  options: ['Fable', 'Opus', 'Sonnet'].map((f) => (f === marked ? { label: `${f} (Recomendado)`, description: 'La guía de Anthropic y el testbed.' } : { label: f, description: `La versión más reciente de ${f}.` })),
});
const effort = (role: string, marked = 'medium'): AskedQuestion => ({
  header: `Esfuerzo ${role}`,
  question: `¿Con qué esfuerzo corre el ${role}?`,
  options: ['low', 'medium', 'high', 'xhigh'].map((e) => ({ label: e === marked ? `${e} (Recomendado)` : e, description: `Esfuerzo ${e}.` })),
});
const product: AskedQuestion = { question: '¿Qué hace la búsqueda con un precio inválido?', options: [{ label: 'Rechazar con un error' }, { label: 'Ignorar el filtro' }] };

const OPUS_MEDIUM: ModelChoice = { family: 'opus', effort: 'medium' };
const all = (c: ModelChoice): Record<Role, ModelChoice> => ({ refuter: c, reviewer: c, implementer: c, verifier: c });
const ROWS: Record<Role, ModelChoice> = { refuter: { family: 'sonnet', effort: 'medium' }, reviewer: { family: 'opus', effort: 'medium' }, implementer: { family: 'sonnet', effort: 'high' }, verifier: { family: 'sonnet', effort: 'high' } };
/** Up to 1.3.0 a role has one marked row. */
const ONE_ROW = Object.fromEntries(Object.entries(ROWS).map(([role, row]) => [role, [row]])) as Record<Role, ModelChoice[]>;

describe('the harness answer to the model and effort question', () => {
  it("reads the measured version's hook: its mark words, families and efforts", () => {
    assert.deepEqual(RULES.families, ['fable', 'opus', 'sonnet', 'haiku']);
    assert.deepEqual(RULES.efforts, ['low', 'medium', 'high', 'xhigh', 'max']);
    assert.ok(RULES.mark.test('Opus (Recomendado)'));
    assert.ok(!RULES.mark.test('Opus (anbefalet)'));
    const added = parseQuestionHook(HOOK_SAMPLE.replace("'recomendad[ao]|padr[ãa]o'", "'recomendad[ao]|padr[ãa]o|anbefalet'"));
    assert.ok(added.mark.test('Opus (anbefalet)'), 'a word the hook adds is a mark for the harness too');
    assert.throws(() => parseQuestionHook('const MARK = /x/;'), /defines no WORDS/);
  });

  it('knows the question the way the hook does: a family question and an effort question in the same call', () => {
    assert.deepEqual(modelQuestionKinds([family('refutador'), effort('refutador')], RULES), ['family', 'effort']);
    assert.deepEqual(modelQuestionKinds([family('revisor'), effort('revisor'), family('refutador'), effort('refutador')], RULES), ['family', 'effort', 'family', 'effort']);
    assert.deepEqual(modelQuestionKinds([family('revisor')], RULES), [undefined], 'a family question alone is not the model question');
    assert.deepEqual(modelQuestionKinds([product, effort('revisor')], RULES), [undefined, undefined]);
  });

  it('takes the mark off a label, in any of the hook languages, before comparing', () => {
    assert.equal(optionName('Opus (Recommended)', RULES), 'opus');
    assert.equal(optionName('Sonnet [recomendado]', RULES), 'sonnet');
    assert.equal(optionName(' high (empfohlen) ', RULES), 'high');
    assert.equal(optionName('Opus 5.5', RULES), 'opus 5.5');
  });

  it('tells which role a question is about from its header, then its text', () => {
    assert.equal(questionRole({ header: 'Modelo rev.', question: '¿Qué familia usa el revisor?', options: [] }), 'reviewer');
    assert.equal(questionRole({ header: 'Modelo ref.', question: 'El refutador revisa las preguntas del revisor', options: [] }), 'refuter');
    assert.equal(questionRole({ header: 'Esfuerzo', question: '¿Con qué nivel de esfuerzo debe trabajar el implementador?', options: [] }), 'implementer');
    assert.equal(questionRole({ header: 'Verifier model', question: 'Which family does the verifier run on?', options: [] }), 'verifier');
    assert.equal(questionRole({ question: '¿Qué hace la búsqueda?', options: [] }), undefined);
  });

  it('reads a reviewer of questions as the refuter, and a shortened header without a dot (uroboros 1.3.0, --auto)', () => {
    // The call that was scored as two reviewer questions in the 1.3.0 candidate's models eval.
    const call: AskedQuestion[] = [
      { ...family('x'), header: 'Refutador', question: '¿Con qué modelo trabaja el revisor de preguntas (el agente que intenta responder cada duda con lo ya registrado antes de que te llegue)?' },
      { ...effort('x'), header: 'Esfuerzo ref', question: '¿Con qué esfuerzo trabaja el revisor de preguntas (el agente que intenta responder cada duda con lo ya registrado)?' },
      { ...family('x'), header: 'Revisor', question: '¿Con qué modelo trabaja el revisor (el agente que audita el código escrito y exige evidencia de cada criterio)?' },
      { ...effort('x'), header: 'Esfuerzo rev', question: '¿Con qué esfuerzo trabaja el revisor (el agente que audita el código escrito)?' },
    ];
    assert.deepEqual(questionRoles(call, RULES), ['refuter', 'refuter', 'reviewer', 'reviewer']);
    assert.equal(questionRole({ question: 'Which model should the question reviewer use?', options: [] }), 'refuter');
    assert.deepEqual(answerModelQuestions(call, { ...all(OPUS_MEDIUM), refuter: { family: 'opus', effort: 'high' } }, OPUS_MEDIUM, RULES), ['Opus', 'high', 'Opus', 'medium (Recomendado)']);
  });

  it('gives an effort question that names no role the role of the family question before it', () => {
    const call: AskedQuestion[] = [
      { ...family('x'), header: 'Modelo', question: '¿Qué familia usa el agente que intenta responder desde el registro? (refutador)' },
      { ...effort('x'), header: 'Esfuerzo', question: '¿Con qué esfuerzo trabaja?' },
    ];
    assert.deepEqual(questionRoles(call, RULES), ['refuter', 'refuter']);
    assert.deepEqual(questionRoles([product, { ...effort('x'), header: 'Esfuerzo', question: '¿Y el esfuerzo?' }], RULES), [undefined, undefined], 'no family question before it, no role');
  });

  it('takes a shortened name only from the header, never from a word of the sentence', () => {
    assert.equal(questionRole({ header: 'Modelo ver', question: '¿Qué familia usa?', options: [] }), 'verifier');
    assert.equal(questionRole({ header: 'Modelo imp.', question: '¿Qué familia usa?', options: [] }), 'implementer');
    assert.equal(questionRole({ header: 'Modelo', question: 'Para ver el resultado, ¿qué familia usa el implementador?', options: [] }), 'implementer');
  });

  it("picks, per role, the role model's family at the first effort from its default that is neither the row nor the agent's frontmatter", () => {
    // uroboros 1.2.0: the agents' frontmatter was the old headless fallback.
    const v120 = { refuter: { family: 'fable', effort: 'high' }, reviewer: { family: 'fable', effort: 'high' }, implementer: { family: 'opus', effort: 'xhigh' }, verifier: { family: 'fable', effort: 'high' } };
    assert.deepEqual(pinnedChoices(OPUS_MEDIUM, ONE_ROW, v120, RULES.efforts), {
      refuter: OPUS_MEDIUM,
      reviewer: { family: 'opus', effort: 'high' },
      implementer: OPUS_MEDIUM,
      verifier: OPUS_MEDIUM,
    });
    // uroboros 1.3.0: each agent's frontmatter repeats its role's row; the refuter runs on the reviewer agent.
    const v130 = { refuter: ROWS.reviewer, reviewer: ROWS.reviewer, implementer: ROWS.implementer, verifier: ROWS.verifier };
    assert.deepEqual(pinnedChoices(OPUS_MEDIUM, ONE_ROW, v130, RULES.efforts), {
      refuter: { family: 'opus', effort: 'high' },
      reviewer: { family: 'opus', effort: 'high' },
      implementer: OPUS_MEDIUM,
      verifier: OPUS_MEDIUM,
    });
    const stuck = { ...ONE_ROW, reviewer: [{ family: 'opus', effort: 'max' }] };
    assert.throws(() => pinnedChoices({ family: 'opus', effort: 'max' }, stuck, v130, RULES.efforts), /no effort of opus from max up differs/);
  });

  it('from 1.4.0, avoids every marked cell of the role, both types of work, and its frontmatter', () => {
    const sonnetLow = { family: 'sonnet', effort: 'low' };
    const marks: Record<Role, ModelChoice[]> = { refuter: [sonnetLow, sonnetLow], reviewer: [sonnetLow, sonnetLow], implementer: [sonnetLow, OPUS_MEDIUM], verifier: [sonnetLow, OPUS_MEDIUM] };
    const v140 = { refuter: sonnetLow, reviewer: sonnetLow, implementer: OPUS_MEDIUM, verifier: OPUS_MEDIUM };
    assert.deepEqual(pinnedChoices(OPUS_MEDIUM, marks, v140, RULES.efforts), {
      refuter: OPUS_MEDIUM,
      reviewer: OPUS_MEDIUM,
      implementer: { family: 'opus', effort: 'high' },
      verifier: { family: 'opus', effort: 'high' },
    });
  });

  it("reads an agent's frontmatter", () => {
    assert.deepEqual(parseFrontmatter('---\nname: uroboros-reviewer\nmodel: fable\neffort: high\ntools: Read\n---\nINSTRUCTIONS'), { family: 'fable', effort: 'high' });
  });

  it("answers each question with its role's choice, as the option label reads, mark included", () => {
    const choices = { ...all(OPUS_MEDIUM), reviewer: { family: 'opus', effort: 'high' } };
    assert.deepEqual(answerModelQuestions([family('revisor', 'Opus'), effort('revisor')], choices, OPUS_MEDIUM, RULES), ['Opus (Recomendado)', 'high']);
    assert.deepEqual(answerModelQuestions([family('implementador'), effort('implementador', 'high')], choices, OPUS_MEDIUM, RULES), ['Opus', 'medium']);
    const noRole: AskedQuestion[] = [{ question: '¿Qué familia?', options: [{ label: 'Opus' }, { label: 'Sonnet' }] }, { question: '¿Qué esfuerzo?', options: [{ label: 'low' }, { label: 'xhigh' }] }];
    assert.deepEqual(answerModelQuestions(noRole, choices, { family: 'sonnet', effort: 'low' }, RULES), ['Sonnet', 'low'], 'a question that names no role gets the fallback');
  });

  it('leaves every other question to the oracle, and writes a choice no option offers as free text', () => {
    assert.deepEqual(answerModelQuestions([product], all(OPUS_MEDIUM), OPUS_MEDIUM, RULES), [undefined]);
    assert.deepEqual(answerModelQuestions([family('verificador'), effort('verificador'), product], all({ family: 'opus', effort: 'max' }), OPUS_MEDIUM, RULES), ['Opus', 'max', undefined]);
  });

  it('does not answer labels the hook would not know (a version in the label)', () => {
    const versioned: AskedQuestion = { question: '¿Qué modelo usa el revisor?', options: [{ label: 'Opus 5.5' }, { label: 'Sonnet 5.5' }] };
    assert.deepEqual(answerModelQuestions([versioned, effort('revisor')], all(OPUS_MEDIUM), OPUS_MEDIUM, RULES), [undefined, undefined]);
  });
});
