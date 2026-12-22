// Where Claude Code keeps a session's own record on disk, and what the harness reads from it: the main thread's `.jsonl`
// (every request the orchestrator made, with its final usage) and one `.meta.json` per subagent (the model and effort
// it ran on). The SDK's message stream carries neither the final output tokens of a request nor a subagent's effort.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { sessionUser } from './session-user.ts';

export interface SessionFiles {
  /** The main thread: one line per entry, a request's usage on its assistant entries. */
  transcript: string;
  /** `agent-<id>.jsonl` and `agent-<id>.meta.json` for every subagent the session dispatched. */
  subagentsDir: string;
}

/** What Claude Code records about a subagent: from its `.meta.json`, what the dispatch asked for; from its `.jsonl`, what each of its requests ran on. */
export interface SubagentMeta {
  agentType: string;
  /** The Agent call's id in the main thread. */
  toolUseId: string;
  /** The model the call passed: a family alias. */
  model?: string;
  effort?: string;
  /** The exact model the alias resolved to. */
  pickedEffortModel?: string;
  /** Each request the subagent made, once per `message.id`: the model that served it and the effort it ran at. */
  requests: { model: string; effort?: string }[];
}

/** The requests of a subagent's `.jsonl`, once per `message.id`. */
export function subagentRequests(jsonl: string): SubagentMeta['requests'] {
  const byId = new Map<string, SubagentMeta['requests'][number]>();
  for (const line of jsonl.split('\n')) {
    if (!line.includes('"assistant"')) continue;
    const entry = JSON.parse(line) as { type?: string; effort?: string; message?: { id?: string; model?: string } };
    const { id, model } = entry.message ?? {};
    if (entry.type !== 'assistant' || !id || !model || model === '<synthetic>') continue;
    byId.set(id, { model, ...(entry.effort ? { effort: entry.effort } : {}) });
  }
  return [...byId.values()];
}

export const claudeProjectsDir = (): string => join(process.env.CLAUDE_CONFIG_DIR ?? join(sessionUser()?.home ?? homedir(), '.claude'), 'projects');

/** Claude Code names a project's folder after its working directory, every character but a letter or a digit as `-`. */
export const projectSlug = (cwd: string): string => cwd.replace(/[^a-zA-Z0-9]/g, '-');

/** The session's files, found by its working directory or, failing that, by its id in any project's folder. */
export function sessionFiles(cwd: string, sessionId: string, projectsDir = claudeProjectsDir()): SessionFiles | undefined {
  const at = (dir: string): SessionFiles => ({ transcript: join(dir, `${sessionId}.jsonl`), subagentsDir: join(dir, sessionId, 'subagents') });
  const direct = at(join(projectsDir, projectSlug(cwd)));
  if (existsSync(direct.transcript)) return direct;
  if (!existsSync(projectsDir)) return undefined;
  const found = readdirSync(projectsDir).map((name) => at(join(projectsDir, name))).find((f) => existsSync(f.transcript));
  return found;
}

export function readSubagentMetas(subagentsDir: string): SubagentMeta[] {
  if (!existsSync(subagentsDir)) return [];
  return readdirSync(subagentsDir)
    .filter((name) => name.endsWith('.meta.json'))
    .map((name) => {
      const meta = JSON.parse(readFileSync(join(subagentsDir, name), 'utf8')) as Omit<SubagentMeta, 'requests'>;
      const transcript = join(subagentsDir, name.replace(/\.meta\.json$/, '.jsonl'));
      return { ...meta, requests: existsSync(transcript) ? subagentRequests(readFileSync(transcript, 'utf8')) : [] };
    });
}
