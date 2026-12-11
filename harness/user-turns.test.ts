import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { userTurns } from './user-turns.ts';

const text = (m: { message: { content: unknown } }) => m.message.content;

describe('the turns a session is fed', () => {
  it('starts with the prompt, then gives each message sent, and ends when closed', async () => {
    const turns = userTurns('the idea');
    const input = turns.input();
    assert.equal(text((await input.next()).value), 'the idea');
    turns.send('an answer');
    assert.equal(text((await input.next()).value), 'an answer');
    const pending = input.next();
    turns.close();
    assert.equal((await pending).done, true);
  });

  it('keeps what was sent before the session asked for it, in order', async () => {
    const turns = userTurns('p');
    turns.send('one');
    turns.send('two');
    turns.close();
    const seen: unknown[] = [];
    for await (const m of turns.input()) seen.push(text(m));
    assert.deepEqual(seen, ['p', 'one', 'two']);
  });

  it('takes nothing once closed', async () => {
    const turns = userTurns('p');
    turns.close();
    turns.send('late');
    turns.close();
    const seen: unknown[] = [];
    for await (const m of turns.input()) seen.push(text(m));
    assert.deepEqual(seen, ['p']);
  });
});
