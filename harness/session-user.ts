// Inside a matrix container the harness runs as root and every measured session as an unprivileged user, which cannot open
// the testbed's own directories: in a container `find /` is quick and would otherwise reach the hidden tests (invariant 3).
// `UROBOROS_SESSION_USER=<uid>:<gid>:<home>` names that user; without it (a run on the maintainer's machine) nothing changes.
import { spawn } from 'node:child_process';
import type { Options } from '@anthropic-ai/claude-agent-sdk';
import { execOrThrow } from './exec.ts';

export interface SessionUser {
  uid: number;
  gid: number;
  home: string;
}

export function sessionUser(env: NodeJS.ProcessEnv = process.env): SessionUser | undefined {
  const value = env.UROBOROS_SESSION_USER;
  if (!value) return undefined;
  const m = /^(\d+):(\d+):(\/.+)$/.exec(value);
  if (!m) throw new Error(`UROBOROS_SESSION_USER is <uid>:<gid>:<home>, not "${value}"`);
  return { uid: Number(m[1]), gid: Number(m[2]), home: m[3]! };
}

/** The session options that run Claude Code as that user; none without one. */
export function asSessionUser(user: SessionUser | undefined): Pick<Options, 'spawnClaudeCodeProcess'> {
  if (!user) return {};
  return {
    spawnClaudeCodeProcess: ({ command, args, cwd, env, signal }) =>
      spawn(command, args, { cwd, env: { ...env, HOME: user.home, USER: 'node', LOGNAME: 'node' }, uid: user.uid, gid: user.gid, signal, stdio: ['pipe', 'pipe', 'inherit'] }),
  };
}

/** Hands the session's directories to its user: the harness prepared them as root. */
export async function giveTo(user: SessionUser | undefined, dirs: string[]): Promise<void> {
  if (user) await execOrThrow('chown', ['-R', `${user.uid}:${user.gid}`, ...dirs], '/');
}
