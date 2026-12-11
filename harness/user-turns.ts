import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';

/**
 * What the user sends a session: the prompt, then whatever is sent while the session runs, until it is closed. The SDK
 * pulls from `input()` when it is ready for the next message, which may be before or after one is sent, so what is
 * sent waits in order; a closed input makes every later permission request fail, so it closes only when asked to.
 */
export interface UserTurns {
  input(): AsyncGenerator<SDKUserMessage>;
  /** The user's next message, delivered once the session takes it. Nothing is delivered after `close`. */
  send(text: string): void;
  close(): void;
}

const userMessage = (text: string): SDKUserMessage => ({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null, session_id: '' });

export function userTurns(prompt: string): UserTurns {
  // `undefined` closes the input; messages sent before it are still delivered, in order.
  const waiting: Array<string | undefined> = [];
  let wake: (() => void) | undefined;
  let closed = false;
  const put = (next: string | undefined): void => {
    if (closed) return;
    closed = next === undefined;
    waiting.push(next);
    wake?.();
  };
  return {
    async *input() {
      yield userMessage(prompt);
      for (;;) {
        while (!waiting.length) await new Promise<void>((resolve) => (wake = resolve));
        const next = waiting.shift();
        if (next === undefined) return;
        yield userMessage(next);
      }
    },
    send: (text) => put(text),
    close: () => put(undefined),
  };
}
