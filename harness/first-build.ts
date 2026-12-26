// What the implementer built before anybody corrected it. The final code of a run says little of its implementer: the
// reviewer and the verifier make it fix its errors before the hidden tests see them, and in the first matrix nearly every
// configuration ended right. So the matrix copies the working tree when the first implementer that builds returns — not the
// one that writes the acceptance tests before it — and scores that copy with the same hidden tests, once the session is over.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { HookCallback, HookCallbackMatcher, HookEvent } from '@anthropic-ai/claude-agent-sdk';
import { WORKSPACES_ROOT } from './config.ts';
import { runGate, runHiddenTestFile, type HiddenTestsResult } from './verify.ts';

export interface FirstBuild {
  hidden: HiddenTestsResult;
  gateGreen: boolean;
}

/** Left out of the copy: installed dependencies (linked back to score it) and git's own data. */
const NOT_COPIED = new Set(['node_modules', '.git']);

const IMPLEMENTER = /(?:^|:)uroboros-implementer(?:-\w+)?$/;
/** Named by the first line of the dispatch that asks for the acceptance tests (uroboros 1.12.0+), and by no other one. */
const ACCEPTANCE = 'acceptance-instructions.md';

/** The prompt a subagent was dispatched with: its own transcript's first user message. */
export function dispatchedWith(transcript: string): string {
  for (const line of transcript.split('\n')) {
    if (!line.includes('"user"')) continue;
    const m = JSON.parse(line) as { type?: string; message?: { content?: unknown } };
    if (m.type !== 'user') continue;
    const content = m.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map((b: { text?: string }) => b.text ?? '').join('\n');
  }
  return '';
}

/** Whether a subagent that returned is an implementer that built, not one that wrote the acceptance tests. */
export const builds = (agentType: string, prompt: string): boolean => IMPLEMENTER.test(agentType) && !prompt.slice(0, 400).includes(ACCEPTANCE);

/** Copies the working tree to `dir` when the first implementer that builds returns. The subagent waits for it, so nothing writes meanwhile. */
export function keepFirstBuild(workspace: string, dir: string): Partial<Record<HookEvent, HookCallbackMatcher[]>> {
  const onStop: HookCallback = async (input) => {
    if (input.hook_event_name !== 'SubagentStop' || existsSync(dir)) return {};
    const prompt = existsSync(input.agent_transcript_path) ? dispatchedWith(readFileSync(input.agent_transcript_path, 'utf8')) : '';
    if (builds(input.agent_type, prompt)) copyTree(workspace, dir);
    return {};
  };
  return { SubagentStop: [{ hooks: [onStop] }] };
}

/** The working tree at `dir`, whole or not at all: half a copy would be scored as a bad build. */
export function copyTree(workspace: string, dir: string): void {
  const partial = `${dir}.partial`;
  rmSync(partial, { recursive: true, force: true });
  cpSync(workspace, partial, { recursive: true, verbatimSymlinks: true, filter: (path) => path === workspace || !NOT_COPIED.has(basename(path)) });
  renameSync(partial, dir);
}

/** Scores the copy as the final code is scored, in a workspace of its own that borrows the run's installed dependencies; undefined when no implementer returned a build. */
export async function scoreFirstBuild(dir: string, workspace: string, hiddenTests: string): Promise<FirstBuild | undefined> {
  if (!existsSync(dir)) return undefined;
  mkdirSync(WORKSPACES_ROOT, { recursive: true });
  const copy = mkdtempSync(join(WORKSPACES_ROOT, 'first-build-'));
  cpSync(dir, copy, { recursive: true, verbatimSymlinks: true });
  symlinkSync(join(workspace, 'node_modules'), join(copy, 'node_modules'), 'junction');
  // The gate first: the hidden tests are laid inside `test/`.
  const gate = await runGate(copy);
  return { gateGreen: gate.test && gate.typecheck && gate.lint, hidden: await runHiddenTestFile(copy, hiddenTests) };
}
