import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { SOLO_USER_REPLIES } from './config.ts';
import type { OracleExchange } from './oracle.ts';
import { MEDIUM_DIR } from './small-eval.ts';
import { SoloUser, TURN_END, type AskSoloUser } from './solo-user.ts';

const truth = readFileSync(join(MEDIUM_DIR, 'truth.md'), 'utf8');
const newLog = () => join(mkdtempSync(join(tmpdir(), 'uro-testbed-solo-user-')), 'oracle-log.jsonl');
const answering = (waits: boolean, reply: string, prompts: string[] = []): AskSoloUser => async (prompt) => {
  prompts.push(prompt);
  return { value: { waits, reply }, costUsd: 0.01 };
};

describe('the user at the end of a solo turn', () => {
  it('says nothing to a turn that does not wait on them, and logs nothing', async () => {
    const log = newLog();
    const user = new SoloUser(truth, log, 'solo', answering(false, ''));
    assert.equal(await user.reply('Done: the filter is in place and the tests pass.'), undefined);
    assert.equal(user.replies, 0);
    assert.equal(user.costUsd, 0.01);
    assert.equal(existsSync(log), false);
  });

  it('answers a turn that waits on them from what the user knows, and logs it as the oracle logs', async () => {
    const log = newLog();
    const prompts: string[] = [];
    const user = new SoloUser(truth, log, 'solo', answering(true, ' Recházalo con un 4xx. ', prompts));
    const message = '¿Qué hago con un maxPrice que no es un número?';
    assert.equal(await user.reply(message), 'Recházalo con un 4xx.');
    assert.equal(user.replies, 1);
    // The user's view of the truth: what they know, without the file's title, notes or name.
    assert.match(prompts[0]!, /WHAT YOU KNOW:\n## What I want\n/);
    assert.doesNotMatch(prompts[0]!, /MEDIUM_EVAL_VERSION|Read by the oracle/);
    assert.ok(prompts[0]!.endsWith(`MESSAGE:\n${message}`));
    const logged = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as OracleExchange);
    assert.equal(logged.length, 1);
    assert.equal(logged[0]!.mode, 'solo');
    assert.deepEqual(logged[0]!.questions, [{ question: message, header: TURN_END, options: [] }]);
    assert.deepEqual(logged[0]!.answers, { [message]: 'Recházalo con un 4xx.' });
  });

  it('takes a turn said to wait, with no reply, as one that does not', async () => {
    const user = new SoloUser(truth, newLog(), 'solo', answering(true, '  '));
    assert.equal(await user.reply('¿Sigo?'), undefined);
    assert.equal(user.replies, 0);
  });

  it('asks no model about an empty turn', async () => {
    const prompts: string[] = [];
    const user = new SoloUser(truth, newLog(), 'solo', answering(true, 'sí', prompts));
    assert.equal(await user.reply('  \n'), undefined);
    assert.equal(prompts.length, 0);
  });

  it('stops answering a session that keeps asking, and starts over with the next one', async () => {
    const prompts: string[] = [];
    const user = new SoloUser(truth, newLog(), 'solo', answering(true, 'No sé', prompts));
    for (let i = 0; i < SOLO_USER_REPLIES; i++) assert.equal(await user.reply(`¿pregunta ${i}?`), 'No sé');
    assert.equal(await user.reply('¿otra más?'), undefined);
    assert.equal(prompts.length, SOLO_USER_REPLIES);
    user.startSession();
    assert.equal(user.replies, 0);
    assert.equal(await user.reply('¿y en esta sesión?'), 'No sé');
  });
});
