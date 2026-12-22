import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AskedQuestion } from './oracle.ts';
import { parseQuestionHook } from './question-hook.ts';
import { raiseAnswers, roleChoicesFromFlags } from './raise-question.ts';

// The definitions uroboros 1.20.0's hook holds, shortened to one language.
const rules = parseQuestionHook(`
const WORDS =
  'recommended|suggested|' +
  'recomendad[ao]';
const MARK = new RegExp(\`[(\\\\[]\\\\s*(?:\${WORDS})\\\\s*[)\\\\]]\`, 'i');
const FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const PAIRS = FAMILIES.flatMap((family) => EFFORTS.map((effort) => \`\${family} · \${effort}\`));
`);
const choices = roleChoicesFromFlags('/uroboros:run --reviewer=opus:medium --implementer=sonnet:low --refuter=opus:medium --verifier=opus:medium');
const question = (text: string, ...labels: string[]): AskedQuestion => ({ question: text, options: labels.map((label) => ({ label })) });

describe('the question that offers to raise a role’s choice', () => {
  it('is answered with the pair the run is measured on, whatever carries the mark', () => {
    const q = question('El implementador corre en Sonnet · low y la misma prueba volvió a fallar. ¿Lo subo?', 'Sonnet · low', 'Sonnet · medium (recomendado)', 'Opus · low');
    assert.deepEqual(raiseAnswers([q], choices, rules), ['Sonnet · low']);
  });

  it('leaves every other question to the oracle', () => {
    assert.deepEqual(raiseAnswers([question('Who pauses?', 'The seller', 'An admin'), question('Which model?', 'Opus', 'Sonnet')], choices, rules), [undefined, undefined]);
  });

  it('is never asked by a hook that defines no pairs', () => {
    assert.deepEqual(parseQuestionHook("const WORDS = 'recommended';\nconst FAMILIES = ['opus'];\nconst EFFORTS = ['low'];\n").pairs, []);
  });
});
