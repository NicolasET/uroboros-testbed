// Whether a session changed a workspace: a fingerprint taken before and compared after.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exec, execOrThrow } from './exec.ts';

/** A fingerprint of the working tree: status, tracked diff and the content of every untracked file. */
export async function treeState(workspace: string): Promise<string> {
  const status = await execOrThrow('git', ['status', '--porcelain', '--untracked-files=all'], workspace);
  const hash = createHash('sha256').update(status).update((await exec('git', ['diff'], workspace)).output);
  for (const line of status.split(/\r?\n/).filter((l) => l.startsWith('?? '))) hash.update(readFileSync(join(workspace, line.slice(3))));
  return hash.digest('hex');
}
