// What a Stop hook sent back. When a run closes with a record that does not check out, uroboros's hook keeps the session
// going: the message the turn ended on — the Loop Report — is then followed by a short one about the fix.

interface Block {
  type: string;
  text?: string;
}

interface Message {
  type: string;
  parent_tool_use_id?: string | null;
  message?: { content: string | Block[] };
}

const textOf = (content: string | Block[]): string =>
  typeof content === 'string' ? content : content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');

/** Reads a session's messages in order; `read` returns the text a Stop hook sent back when `message` is its feedback. */
export function heldBackTexts(): { read: (message: unknown) => string | undefined } {
  let last = '';
  return {
    read: (message) => {
      const m = message as Message;
      if (m.parent_tool_use_id || !m.message) return undefined;
      const text = textOf(m.message.content);
      if (m.type === 'assistant' && text) last = text;
      return m.type === 'user' && text.startsWith('Stop hook feedback:') ? last : undefined;
    },
  };
}
