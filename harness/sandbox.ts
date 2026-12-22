import { isAbsolute, relative, resolve } from 'node:path';

/** The arguments through which each file tool names a path. */
const PATH_ARGS: Record<string, string[]> = {
  Read: ['file_path'],
  Write: ['file_path'],
  Edit: ['file_path'],
  MultiEdit: ['file_path'],
  NotebookEdit: ['notebook_path'],
  Glob: ['path', 'pattern'],
  Grep: ['path', 'glob'],
};
const SHELLS = new Set(['Bash', 'PowerShell']);

const inside = (path: string, root: string): boolean => {
  const rel = relative(resolve(root), resolve(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

/** Absolute paths a shell command names: POSIX paths and, on Windows alone, drive paths (`C:\…`, `C:/…`) and Git Bash's (`/c/…`). Elsewhere the `p:/` of `http://` is no drive. */
export function shellPaths(command: string, windows = process.platform === 'win32'): string[] {
  const stop = `[^\\s'"\`;|&<>()]*`;
  const drive = (windows && command.match(new RegExp(`[A-Za-z]:[\\\\/]${stop}`, 'g'))) || [];
  const posix = (command.match(new RegExp(`(?<![\\w.:~-])/${stop}`, 'g')) ?? []).map((p) => (windows && /^\/[a-z]\//i.test(p) ? `${p[1]}:${p.slice(2)}` : p));
  return [...drive, ...posix];
}

export interface Fence {
  /** Where the session may read and write: its workspace, the plugin, its own temporary directory. */
  allowed: string[];
  /** What a shell command must never name outside `allowed`: the testbed, the other workspaces, the user's home. */
  sensitive: string[];
  /** Relative paths of file tools resolve against it. */
  cwd: string;
  /** Whether commands name paths as Windows does; the machine's own by default. */
  windows?: boolean;
}

/**
 * The first path a tool call reaches outside the fence, or undefined. File tools may touch nothing outside `allowed`;
 * a shell command may not name a path under `sensitive` outside `allowed` (relative escapes in a command are not seen).
 */
export function outsidePath(toolName: string, input: Record<string, unknown>, fence: Fence, blockedPath?: string): string | undefined {
  const permitted = (p: string) => fence.allowed.some((root) => inside(p, root));
  if (SHELLS.has(toolName)) {
    const named = [...shellPaths(String(input.command ?? ''), fence.windows), ...(blockedPath ? [blockedPath] : [])];
    return named.find((p) => !permitted(p) && fence.sensitive.some((root) => inside(p, root)));
  }
  const paths = (PATH_ARGS[toolName] ?? []).map((key) => input[key]).filter((v): v is string => typeof v === 'string' && v.length > 0);
  return [...paths.map((p) => resolve(fence.cwd, p)), ...(blockedPath ? [blockedPath] : [])].find((p) => !permitted(p));
}

/** A process name the harness runs under (Node, npm, npx, tsx), alone, with `.exe` or behind a wildcard (`node*`, WQL's `node%`). */
const NAME = String.raw`(?:node|npm|npx|tsx)\b`;
const pattern = (source: string): RegExp => new RegExp(source, 'i');

/** Kills by a process name the harness runs under: they take the harness down with the session. */
const KILL_BY_NAME = [
  // taskkill /IM node.exe, and its filter form taskkill /FI "IMAGENAME eq node.exe"
  pattern(String.raw`\btaskkill\b[^;|&]*?[/-]im\s+["']?${NAME}`),
  pattern(String.raw`\btaskkill\b[^;|&]*?[/-]fi\s+["']?\s*imagename\s+eq\s+["']?${NAME}`),
  // Stop-Process -Name node
  pattern(String.raw`\b(?:stop-process|spps|kill)\b[^;|&]*?-name\s+["']?${NAME}`),
  // pkill node, killall node
  pattern(String.raw`\b(?:pkill|killall)\b(?:\s+-\S+)*\s+["']?${NAME}`),
  // Get-Process node | Stop-Process (or its aliases gps, ps, spps, kill, or a .Kill() on each)
  pattern(String.raw`\b(?:get-process|gps|ps)\b[^;&]*?${NAME}[^;&]*?\|\s*(?:(?:stop-process|spps|kill)\b|[^;&]*?\.kill\s*\()`),
  // (Get-Process node).Kill()
  pattern(String.raw`\(\s*(?:get-process|gps|ps)\b[^)]*?${NAME}[^)]*\)\s*\.kill\s*\(`),
  // wmic process where name='node.exe' delete / call terminate
  pattern(String.raw`\bwmic\b[^;|&]*?\bname\s*(?:=|\s+like\s+)\s*\\?["']?${NAME}[^;|&]*?\b(?:delete|call\s+terminate)\b`),
  // Get-CimInstance Win32_Process … node … | Invoke-CimMethod -MethodName Terminate, Remove-CimInstance, or .Terminate()
  pattern(String.raw`\b(?:get-ciminstance|gcim|get-wmiobject|gwmi)\b[^;&]*?\bwin32_process\b[^;&]*?${NAME}[^;&]*?\|[^;&]*?(?:\binvoke-cimmethod\b[^;&]*?\bterminate\b|\bremove-ciminstance\b|\bremove-wmiobject\b|\.terminate\s*\()`),
  // Invoke-CimMethod -Query "… Win32_Process … Name='node.exe'" -MethodName Terminate
  pattern(String.raw`\binvoke-cimmethod\b[^;&]*?\bwin32_process\b[^;&]*?${NAME}[^;&]*?\bterminate\b`),
];

/**
 * Whether a shell command kills processes by a name the harness runs under (`taskkill /IM node.exe`, `pkill node`,
 * `Stop-Process -Name node`, `Get-Process node | Stop-Process`, `wmic … where name='node.exe' delete`, a CIM or WMI
 * `Terminate` on Win32_Process). 0.30.1's verifier ran `taskkill //F //IM node.exe` to restart its server and killed
 * the testbed run mid-eval; on 1.3.0 (2026-12-06) a `verify-hard` verifier on Sonnet high ran
 * `taskkill //F //FI "IMAGENAME eq node.exe"`, the filter form, and killed the grid with it. A session must stop what
 * it started by its PID, port or job instead.
 */
export function killsHarness(toolName: string, input: Record<string, unknown>): boolean {
  if (!SHELLS.has(toolName)) return false;
  const command = String(input.command ?? '');
  return KILL_BY_NAME.some((pattern) => pattern.test(command));
}
