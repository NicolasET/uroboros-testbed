import type { ExecResult } from './exec.ts';

export type Run = (command: string, args: string[], cwd: string) => Promise<ExecResult>;

/**
 * Why the uroboros checkout cannot be measured as `tag` right now — uncommitted changes, or a commit other than the tag's —
 * or undefined when it can. The harness loads the checkout live, so an edit during a run would invalidate it: the grid
 * checks before every cell.
 */
export async function pluginGuard(dir: string, tag: string, run: Run): Promise<string | undefined> {
  const status = await run('git', ['status', '--short'], dir);
  if (status.code !== 0) return `git status failed in ${dir}: ${status.output.trim()}`;
  if (status.output.trim()) return `${dir} has uncommitted changes:\n${status.output.trim()}`;
  const described = await run('git', ['describe', '--tags', '--exact-match'], dir);
  const at = described.output.trim();
  if (described.code !== 0 || at !== tag) return `${dir} is not at ${tag} (git describe --tags --exact-match: ${at || 'no tag'})`;
  return undefined;
}
