// The user of the solo eval's plugin-free session, at the end of a turn. A session with no plugin may ask in its text and
// stop, where the loop asks through `AskUserQuestion`: no tool call carries that question to the oracle, so this user reads
// the turn's last message and, when it waits on them, types a reply from what they know — the same facts, on the same
// pinned model, as the oracle. Each reply is logged beside the oracle's exchanges.
import { appendFileSync } from 'node:fs';
import { ORACLE_MODEL, SOLO_USER_REPLIES, type Mode } from './config.ts';
import { userView, type OracleExchange } from './oracle.ts';
import { askStructured } from './structured.ts';

const RULES = `You are role-playing the user of a software project who asked a coding assistant for a change. You know ONLY the facts under WHAT YOU KNOW below.
The assistant has just ended its turn with the MESSAGE below. First decide whether it waits on you: it does when it asks you a question, asks you to choose, or asks you to confirm or approve something before it goes on or before it finishes.
It does not wait on you when it reports work as done, when it only says what it did or decided, or when it only offers more work nobody asked for (e.g. "I can also add …, just say so").
- If it does not wait on you, return "waits" false and an empty "reply".
- If it does, return "waits" true and in "reply" what that user would type back, in the language of the message:
  - Answer every question in the message, each from what you know. If what you know settles it, state it in one short sentence.
  - If what you know leaves the decision to the implementer's judgement, say you leave it to them.
  - If what you know does not settle it, say "No sé" (or "I don't know" if the message is in English). Never invent a fact, and never agree to something just to be helpful.
  - Asked to approve a plan or a summary: check every statement in it against what you know. If it contradicts what you know, or leaves open something you know, say what to correct. Otherwise approve it in a few words.
  - Asked whether you want more than you asked for: you want only what you know.
  - Speak as the user, in the first person. Never mention WHAT YOU KNOW, a document, a file, a score or a test, or that you are role-playing.`;

const SCHEMA = {
  type: 'object',
  properties: { waits: { type: 'boolean' }, reply: { type: 'string' } },
  required: ['waits', 'reply'],
};

/** The header a reply to a turn's end carries in the oracle log, where the turn's last message stands as the question. */
export const TURN_END = 'turn end';

export interface SoloUserVerdict {
  waits: boolean;
  reply: string;
}

/** One call to the pinned model; replaced in the harness's own tests, which call no model. */
export type AskSoloUser = (prompt: string) => Promise<{ value: SoloUserVerdict; costUsd: number }>;

const askPinned: AskSoloUser = (prompt) => askStructured<SoloUserVerdict>(ORACLE_MODEL, prompt, SCHEMA);

/** Answers the turns of solo sessions that end waiting on the user, at most `SOLO_USER_REPLIES` per session. */
export class SoloUser {
  costUsd = 0;
  /** Replies typed in the session under way. */
  replies = 0;
  private readonly known: string;

  constructor(
    truth: string,
    private readonly logPath: string,
    private readonly mode: Mode = 'solo',
    private readonly ask: AskSoloUser = askPinned,
  ) {
    this.known = userView(truth);
  }

  /** A new session: its replies are counted from zero. */
  startSession(): void {
    this.replies = 0;
  }

  /** The user's reply to a turn's last message, or undefined when the turn does not wait on them or they have answered enough. */
  async reply(finalText: string): Promise<string | undefined> {
    if (this.replies >= SOLO_USER_REPLIES || !finalText.trim()) return undefined;
    const { value, costUsd } = await this.ask(`${RULES}\n\nWHAT YOU KNOW:\n${this.known}\n\nMESSAGE:\n${finalText}`);
    this.costUsd += costUsd;
    const reply = value.reply.trim();
    if (!value.waits || !reply) return undefined;
    this.replies++;
    // Logged in the oracle's shape, the turn's message standing as the question, so one log holds all the user said.
    const exchange: OracleExchange = { at: new Date().toISOString(), mode: this.mode, questions: [{ question: finalText, header: TURN_END, options: [] }], answers: { [finalText]: reply } };
    appendFileSync(this.logPath, JSON.stringify(exchange) + '\n');
    return reply;
  }
}
