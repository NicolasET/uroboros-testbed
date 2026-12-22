import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { heldBackTexts } from './held-back.ts';

const says = (text: string, parent: string | null = null) => ({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'text', text }] } });
const feedback = { type: 'user', parent_tool_use_id: null, isSynthetic: true, message: { content: [{ type: 'text', text: 'Stop hook feedback:\nUroboros run "x" is marked "complete", but its closing record does not check out' }] } };

describe('what a Stop hook sent back', () => {
  it("is the main session's last message before the feedback", () => {
    const held = heldBackTexts();
    const out = [says('working'), says('The report: .uroboros/x/loop-state.md'), says('a subagent', 'toolu_1'), feedback, says('fixed'), feedback].map(held.read);
    assert.deepEqual(out, [undefined, undefined, undefined, 'The report: .uroboros/x/loop-state.md', undefined, 'fixed']);
  });

  it('is nothing when the user or a tool speaks', () => {
    const held = heldBackTexts();
    held.read(says('a message'));
    assert.equal(held.read({ type: 'user', parent_tool_use_id: null, message: { content: 'go on' } }), undefined);
    assert.equal(held.read({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result' }] } }), undefined);
    assert.equal(held.read({ type: 'system', subtype: 'init' }), undefined);
  });
});
