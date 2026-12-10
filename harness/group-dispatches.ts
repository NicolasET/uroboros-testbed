// The implementer dispatches of a very large run's group-by-group round (uroboros 1.5.0+, implement protocol, "Group by
// group"): one dispatch per group of the plan's Work order, each prompt carrying a `GROUP:` line. Read from the Agent
// calls of a session's transcript.
import { existsSync, readFileSync } from 'node:fs';

const IMPLEMENTER = /uroboros-implementer/;
const GROUP_LINE = /^[\s>*-]*(?:\*\*)?GROUP(?::(?:\*\*)?|\*\*:)/m;

interface ToolUse {
  type?: string;
  name?: string;
  input?: { subagent_type?: string; prompt?: string };
}

function toolUses(line: string): ToolUse[] {
  const m = JSON.parse(line) as { type?: string; message?: { content?: unknown } };
  const content = m.type === 'assistant' ? m.message?.content : undefined;
  return Array.isArray(content) ? (content as ToolUse[]).filter((b) => b.type === 'tool_use') : [];
}

/** Whether an Agent call dispatches an implementer for one group. */
export function isGroupDispatch(call: ToolUse): boolean {
  return IMPLEMENTER.test(call.input?.subagent_type ?? '') && GROUP_LINE.test(call.input?.prompt ?? '');
}

/** How many implementer dispatches of a session's transcript carry a `GROUP:` line. */
export function readGroupDispatches(transcriptPath: string): number {
  if (!existsSync(transcriptPath)) return 0;
  return readFileSync(transcriptPath, 'utf8').split('\n').filter(Boolean).flatMap(toolUses).filter(isGroupDispatch).length;
}
