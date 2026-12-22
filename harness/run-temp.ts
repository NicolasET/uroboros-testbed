// The run's temporary folder (uroboros 1.19.0+, loop protocol): the plugin's own script creates it, says what a step left
// there and empties it. The harness runs it where the orchestrator would — around the gate and before the verifier — with
// the temporary directory of the session that follows, so both name the same folder.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execOrThrow } from './exec.ts';

/** What the fixed projects' own checks leave before any change: the caches of Node and tsx, as the script names them (`node-compile-*`). */
const TOOL_CACHES = /^(node-compile-(cache|\*)|tsx-.+)$/;

export interface TempSweep {
  /** `TEMP DIR:`, the run's folder. */
  dir: string;
  /** The `TEMP LEFT:` line's value. */
  left: string;
  /** What was left and is not what the project's checks leave before the change: the `TEMP NEW SINCE BASELINE:` value. */
  added: string;
}

export const tempEnv = (dir: string): Record<string, string> => ({ TMP: dir, TEMP: dir, TMPDIR: dir });

/** The session's temporary directory for a workspace (session.ts), beside it. */
export const sessionTmp = (workspace: string): string => `${workspace}-tmp`;

export function parseSweep(output: string): TempSweep {
  const value = (key: string): string => new RegExp(`^${key}: (.+)$`, 'm').exec(output)?.[1]?.trim() ?? '';
  const dir = value('TEMP DIR');
  const left = value('TEMP LEFT');
  if (!dir || dir.startsWith('unavailable') || !left) throw new Error(`the run's temporary folder: ${output.trim()}`);
  const names = left === 'none' ? [] : left.slice(left.indexOf(' — ') + 3).split(', ');
  return { dir, left, added: names.filter((n) => !TOOL_CACHES.test(n.replace(/ ×\d+$/, ''))).join(', ') || 'none' };
}

/** Sweeps the run's temporary folder of a workspace with the measured plugin's script. */
export async function sweepTemp(pluginDir: string, workspace: string): Promise<TempSweep> {
  const tmp = sessionTmp(workspace);
  mkdirSync(tmp, { recursive: true });
  return parseSweep(await execOrThrow('node', [join(pluginDir, 'scripts', 'run-temp.js')], workspace, tempEnv(tmp)));
}
