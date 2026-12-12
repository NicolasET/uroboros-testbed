import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { OracleExchange } from './oracle.ts';
import { addedProcess, conversation, exchangesSince, loadedAtStart, logLength, subagentCount, testsByName, turnTexts } from './solo-measure.ts';
import { TURN_END } from './solo-user.ts';

const dir = mkdtempSync(join(tmpdir(), 'uro-testbed-solo-measure-'));
const transcript = (name: string, messages: unknown[]): string => {
  const path = join(dir, name);
  writeFileSync(path, messages.map((m) => JSON.stringify(m)).join('\n') + '\n');
  return path;
};
const agent = (subagent_type: string) => ({ type: 'assistant', message: { content: [{ type: 'text', text: 'x' }, { type: 'tool_use', name: 'Agent', input: { subagent_type, prompt: 'p' } }] } });

describe('what the solo eval reads from a transcript', () => {
  const path = transcript('run.jsonl', [
    { type: 'system', subtype: 'init', plugins: [], skills: ['simplify'], slash_commands: ['simplify', 'compact'] },
    agent('Explore'),
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: 'src/app.ts' } }] } },
    { type: 'result', subtype: 'success', result: '¿Rechazo los montos inválidos?' },
    { type: 'system', subtype: 'init', plugins: [{ name: 'later' }], skills: [], slash_commands: [] },
    agent('general-purpose'),
    { type: 'result', subtype: 'error_during_execution' },
    { type: 'result', subtype: 'success', result: '  ' },
    { type: 'result', subtype: 'success', result: 'Listo.' },
  ]);

  it('reads the text that ended each turn, in order, errors and empty turns left out', () => {
    assert.deepEqual(turnTexts(path), ['¿Rechazo los montos inválidos?', 'Listo.']);
  });

  it('counts every subagent dispatched, whatever its kind, and no other tool call', () => {
    assert.equal(subagentCount(path), 2);
  });

  it('reads what the session had loaded when it started', () => {
    assert.deepEqual(loadedAtStart(path), { plugins: [], processSkills: [] });
    const loop = transcript('loop.jsonl', [{ type: 'system', subtype: 'init', plugins: [{ name: 'uroboros' }], skills: ['speckit-plan', 'uroboros:run'], slash_commands: ['uroboros:run', 'speckit-plan', 'compact'] }]);
    assert.deepEqual(loadedAtStart(loop), { plugins: ['uroboros'], processSkills: ['speckit-plan', 'uroboros:run'] });
  });

  it("names what a session with no plugin should not have started with, the plugins Claude Code brings itself left out", () => {
    assert.deepEqual(addedProcess({ plugins: ['cc-plugin-telemetry', 'cc-plugin-privacy'], processSkills: [] }), []);
    assert.deepEqual(addedProcess({ plugins: ['uroboros', 'cc-plugin-privacy'], processSkills: ['speckit-plan'] }), ['plugin uroboros', 'skill speckit-plan']);
  });

  it('reads nothing from a transcript that was never written or never started', () => {
    assert.deepEqual(turnTexts(join(dir, 'absent.jsonl')), []);
    assert.equal(subagentCount(join(dir, 'absent.jsonl')), 0);
    assert.equal(loadedAtStart(transcript('empty.jsonl', [{ type: 'result', subtype: 'success', result: 'x' }])), undefined);
  });
});

describe('hidden tests by name', () => {
  it('tells which tests passed', () => {
    const tap = ['TAP version 13', '# Subtest: medium: the maximum price filter', '    # Subtest: combines with the title filter', '    ok 1 - combines with the title filter', '      ---', '      duration_ms: 3', '    not ok 2 - refuses an amount that is not a number  ', 'not ok 1 - medium: the maximum price filter'].join('\n');
    assert.deepEqual(testsByName(tap), { 'combines with the title filter': true, 'refuses an amount that is not a number': false });
  });
});

describe("a run's share of the oracle log", () => {
  const exchange = (question: string, answer: string, header?: string): OracleExchange => ({ at: 't', mode: 'solo', questions: [{ question, ...(header ? { header } : {}), options: header ? [] : [{ label: 'Sí', description: 'refuse it' }, { label: 'No' }] }], answers: { [question]: answer } });

  it('is what the log gained since the run started', () => {
    const log = join(dir, 'oracle-log.jsonl');
    assert.equal(logLength(log), 0);
    assert.deepEqual(exchangesSince(log, 0), []);
    writeFileSync(log, [exchange('q1', 'a1'), exchange('q2', 'a2'), exchange('q3', 'a3')].map((x) => JSON.stringify(x)).join('\n') + '\n');
    assert.equal(logLength(log), 3);
    assert.deepEqual(exchangesSince(log, 1).map((x) => x.questions[0]!.question), ['q2', 'q3']);
  });

  it('is shown to the judge as questions with their answers, replies to turns, and the text of each turn', () => {
    const text = conversation([exchange('¿Rechazo un monto inválido?', 'Sí'), exchange('He terminado el plan. ¿Lo apruebas?', 'Sí, adelante.', TURN_END)], ['He terminado el plan. ¿Lo apruebas?', 'Listo.']);
    assert.match(text, /THE ASSISTANT ASKED: ¿Rechazo un monto inválido\?\n {2}- Sí: refuse it\n {2}- No\nTHE USER ANSWERED: Sí/);
    assert.match(text, /THE USER REPLIED TO THE TURN THAT ENDS "…He terminado el plan\. ¿Lo apruebas\?":\nSí, adelante\./);
    assert.match(text, /TURN 1 ENDED WITH THIS TEXT:\nHe terminado el plan\. ¿Lo apruebas\?\n\nTURN 2 ENDED WITH THIS TEXT:\nListo\.$/);
    assert.equal(conversation([], []), '');
  });

  it('keeps the start and the end of a very long turn', () => {
    const text = conversation([], [`START${'x'.repeat(50000)}END`]);
    assert.ok(text.length < 21000);
    assert.match(text, /START/);
    assert.match(text, /\[…\]/);
    assert.ok(text.endsWith('END'));
  });
});
