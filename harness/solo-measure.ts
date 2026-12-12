// What the solo eval reads from a run's transcript, its hidden tests and the oracle log: the same for both sides.
import { existsSync, readFileSync } from 'node:fs';
import type { OracleExchange } from './oracle.ts';
import { TURN_END } from './solo-user.ts';

interface Line {
  type?: string;
  subtype?: string;
  result?: unknown;
  plugins?: Array<{ name?: string }>;
  skills?: string[];
  slash_commands?: string[];
  message?: { content?: unknown };
}

function lines(transcriptPath: string): Line[] {
  if (!existsSync(transcriptPath)) return [];
  return readFileSync(transcriptPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Line);
}

/** The text that ended each turn of the session, in order: what the user read. */
export function turnTexts(transcriptPath: string): string[] {
  return lines(transcriptPath)
    .filter((m) => m.type === 'result' && m.subtype === 'success' && typeof m.result === 'string' && m.result.trim())
    .map((m) => m.result as string);
}

/** Subagents the session dispatched, whatever their kind: every Agent call names a `subagent_type`. */
export function subagentCount(transcriptPath: string): number {
  let count = 0;
  for (const m of lines(transcriptPath)) {
    if (m.type !== 'assistant' || !Array.isArray(m.message?.content)) continue;
    for (const block of m.message.content as Array<{ type?: string; input?: { subagent_type?: unknown } }>) {
      if (block.type === 'tool_use' && typeof block.input?.subagent_type === 'string') count++;
    }
  }
  return count;
}

export interface Loaded {
  /** The plugins the session started with, by name. */
  plugins: string[];
  /** Skills and commands of the plugin or of the fixture's spec-kit the session started with. */
  processSkills: string[];
}

/** What the session had loaded when it started, from its first init message; undefined when the transcript holds none. */
/**
 * Plugins Claude Code brings itself: every session lists them, with no plugin passed and no settings loaded
 * (seen with Claude Code 2.1.327, on both sides of the solo eval). They are not a process added to a side.
 */
const SHIPPED_WITH_CLAUDE_CODE = /^cc-plugin-/;

/** What a session with no plugin should not have started with: a plugin Claude Code does not bring itself, or a skill of the loop or of spec-kit. */
export function addedProcess(loaded: Loaded): string[] {
  return [...loaded.plugins.filter((name) => !SHIPPED_WITH_CLAUDE_CODE.test(name)).map((name) => `plugin ${name}`), ...loaded.processSkills.map((name) => `skill ${name}`)];
}

export function loadedAtStart(transcriptPath: string): Loaded | undefined {
  const init = lines(transcriptPath).find((m) => m.type === 'system' && m.subtype === 'init');
  if (!init) return undefined;
  const names = [...new Set([...(init.skills ?? []), ...(init.slash_commands ?? [])])];
  return { plugins: (init.plugins ?? []).map((p) => p.name ?? '?'), processSkills: names.filter((name) => /uroboros|speckit/i.test(name)).sort() };
}

/** Each test of a TAP output by its name, true when it passed. */
export function testsByName(tap: string): Record<string, boolean> {
  const tests: Record<string, boolean> = {};
  for (const line of tap.split(/\r?\n/)) {
    const test = /^ {4}(not ok|ok) \d+ - (.+?)\s*$/.exec(line);
    if (test) tests[test[2]!] = test[1] === 'ok';
  }
  return tests;
}

export const logLength = (logPath: string): number => (existsSync(logPath) ? readFileSync(logPath, 'utf8').split('\n').filter(Boolean).length : 0);

/** The exchanges the log gained after its first `from` lines: one run's, since runs never overlap. */
export function exchangesSince(logPath: string, from: number): OracleExchange[] {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .slice(from)
    .map((line) => JSON.parse(line) as OracleExchange);
}

const TURN_LIMIT = 20000;
/** A long turn keeps its start and its end: a report's decisions sit in either. */
const clip = (text: string): string => (text.length <= TURN_LIMIT ? text : `${text.slice(0, TURN_LIMIT / 2)}\n[…]\n${text.slice(-TURN_LIMIT / 2)}`);

/** Everything the user saw of a run and said in it: each question with its answer, each turn's last text, each reply to a turn. */
export function conversation(exchanges: OracleExchange[], turns: string[]): string {
  const parts: string[] = [];
  for (const x of exchanges) {
    for (const q of x.questions) {
      if (q.header === TURN_END) {
        parts.push(`THE USER REPLIED TO THE TURN THAT ENDS "…${q.question.trim().slice(-160)}":\n${x.answers[q.question] ?? ''}`);
        continue;
      }
      const options = q.options.map((o) => `  - ${o.label}${o.description ? `: ${o.description}` : ''}`).join('\n');
      parts.push(`THE ASSISTANT ASKED: ${q.question}${options ? `\n${options}` : ''}\nTHE USER ANSWERED: ${x.answers[q.question] ?? ''}`);
    }
  }
  turns.forEach((text, i) => parts.push(`TURN ${i + 1} ENDED WITH THIS TEXT:\n${clip(text)}`));
  return parts.join('\n\n');
}
