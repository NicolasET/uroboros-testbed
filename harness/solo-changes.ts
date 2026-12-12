// How much a run changed, read from its workspace against the fixture's commit: the files and lines of the change itself,
// the process files the loop keeps under `.uroboros/` counted apart, and every changed file outside `src/` and `test/`.
// Read before the gate and the hidden tests run, which add files of their own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execOrThrow } from './exec.ts';

export interface ChangeSize {
  /** Files added, changed or deleted, the process files left out. */
  files: number;
  added: number;
  removed: number;
  /** Files under `.uroboros/`: the loop's own record of the run, not part of the change. */
  processFiles: number;
  /** Changed files outside `src/` and `test/`, the process files left out. */
  elsewhere: string[];
}

export interface FileChange {
  path: string;
  added: number;
  removed: number;
}

/** `git diff --numstat` lines: added, removed and the path, tab-separated; a binary file shows `-` for both and counts no line. */
export function parseNumstat(numstat: string): FileChange[] {
  return numstat
    .split(/\r?\n/)
    .map((line) => /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ path: m[3]!, added: Number(m[1]) || 0, removed: Number(m[2]) || 0 }));
}

const isProcess = (path: string): boolean => path.startsWith('.uroboros/');
const inSrcOrTest = (path: string): boolean => path.startsWith('src/') || path.startsWith('test/');

export function summarizeChanges(changes: FileChange[]): ChangeSize {
  const own = changes.filter((c) => !isProcess(c.path));
  return {
    files: own.length,
    added: own.reduce((n, c) => n + c.added, 0),
    removed: own.reduce((n, c) => n + c.removed, 0),
    processFiles: changes.length - own.length,
    elsewhere: own.map((c) => c.path).filter((path) => !inSrcOrTest(path)).sort(),
  };
}

const lineCount = (text: string): number => (text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0);

/** Everything the run changed since the fixture's commit, committed or not: tracked files by `git diff`, new files by their lines. */
export async function measureChanges(workspace: string): Promise<ChangeSize> {
  // The fixture's commit is the repository's first, whatever branch the run ended on.
  const root = (await execOrThrow('git', ['rev-list', '--max-parents=0', 'HEAD'], workspace)).split(/\s+/)[0]!;
  const tracked = parseNumstat(await execOrThrow('git', ['-c', 'core.quotepath=false', 'diff', '--numstat', root], workspace));
  const untracked = (await execOrThrow('git', ['-c', 'core.quotepath=false', 'ls-files', '--others', '--exclude-standard'], workspace))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((path) => ({ path, added: lineCount(readFileSync(join(workspace, path), 'utf8')), removed: 0 }));
  return summarizeChanges([...tracked, ...untracked]);
}
