// The container one unit of the matrix runs in, and how what it left is read. The credential is passed by its name: neither
// the command line nor the harness's own output ever holds it.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Attempt } from './matrix-pool.ts';
import { unitId, type MatrixUnit, type UnitRequest, type UnitResult } from './matrix-unit.ts';
import { readModels, type ModelsFile } from './models-file.ts';
import { redact } from './redact.ts';
import { limitedFamily, refusedPaths, sessionErrors, troubleIn } from './unit-trouble.ts';

export const IMAGE = 'uroboros-testbed:matrix';
export const LABEL = 'uroboros-testbed.matrix';
export const TOKEN = 'CLAUDE_CODE_OAUTH_TOKEN';

/** What each container may take: the matrix runs several, and one must not starve or kill the rest. */
const LIMITS = ['--memory', '3g', '--cpus', '2', '--pids-limit', '1024'];

export interface ContainerSpec {
  /** The exported plugin, mounted read-only. */
  pluginDir: string;
  /** Where the unit's transcripts and result land. */
  outDir: string;
  /** The exact model each alias stands for in this unit. */
  pins: Record<string, string>;
}

/** The exact model of every alias while a unit runs: today's release of each family, the support model's for its own, and the unit's own for the one it measures. */
export function pinsFor(unit: MatrixUnit, models: ModelsFile, today: Record<string, string>): Record<string, string> {
  const ids = { ...today, [models.support.family]: models.support.modelId, [unit.family]: unit.modelId };
  return Object.fromEntries(Object.entries(ids).flatMap(([family, id]) => (models.families[family] ? [[models.families[family].pin, id]] : [])));
}

export const containerName = (unit: MatrixUnit): string => `uroboros-${unitId(unit).replace(/[^\w.-]/g, '_')}`;

export function dockerArgs(unit: MatrixUnit, spec: ContainerSpec): string[] {
  const pins = Object.entries(spec.pins).flatMap(([name, id]) => ['-e', `${name}=${id}`]);
  return ['run', '--rm', '--init', '--name', containerName(unit), '--label', LABEL, ...LIMITS, '-e', TOKEN, ...pins, '-v', `${spec.pluginDir}:/plugin:ro`, '-v', `${spec.outDir}:/testbed/out`, IMAGE];
}

const sameModel = (a: string, b: string): boolean => a.replace(/\[.*\]$/, '') === b.replace(/\[.*\]$/, '');
const AGENT: Partial<Record<MatrixUnit['role'], string>> = { reviewer: 'uroboros-reviewer', refuter: 'uroboros-reviewer', verifier: 'uroboros-verifier', implementer: 'uroboros-implementer' };

/** Why a result does not measure its unit: the role ran on another model or effort than the one asked for. */
export function wrongModel(unit: MatrixUnit, result: UnitResult): string | undefined {
  const agent = AGENT[unit.role];
  if (!agent) return result.models.some((m) => sameModel(m, unit.modelId)) ? undefined : `${unitId(unit)} ran on ${result.models.join(', ')}`;
  const other = result.ranOn.find((r) => r.agent.endsWith(agent) && ((r.model && !sameModel(r.model, unit.modelId)) || (r.effort && r.effort !== unit.effort)));
  return other && `${unitId(unit)}: its ${unit.role} ran on ${other.model} at ${other.effort ?? 'an unknown effort'}`;
}

const transcripts = (outDir: string): string[] => readdirSync(outDir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('transcript.jsonl'));

/** What a finished container amounts to. */
export function readAttempt(unit: MatrixUnit, outDir: string, code: number, log: string): Attempt {
  const file = join(outDir, 'result.json');
  const texts = existsSync(outDir) ? transcripts(outDir).map((f) => readFileSync(join(outDir, f), 'utf8')) : [];
  const said = texts.flatMap(sessionErrors);
  const result = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as UnitResult) : undefined;
  const wrong = [result?.aborted, ...said, ...(result?.failures ?? []), ...(result ? [] : [log.slice(-1500)])];
  for (const text of wrong) {
    const trouble = troubleIn(text);
    const note = (text ?? '').trim().slice(-300);
    if (trouble === 'limit') return { kind: 'limit', note, family: limitedFamily(texts, note, Object.keys(readModels().families)) };
    if (trouble === 'credential') return { kind: 'fatal', note: `the credential was rejected: ${note}` };
    if (trouble === 'infra') return { kind: 'infra', note };
  }
  if (!result) return { kind: 'infra', note: `the container ended with ${code} and no result: ${log.trim().slice(-300)}` };
  if (!result.score) return { kind: 'infra', note: `not scored: ${result.failures.join(' | ') || 'no reason given'}` };
  const other = wrongModel(unit, result);
  return other ? { kind: 'fatal', note: other } : { kind: 'done', result: { ...result, refused: [...new Set(texts.flatMap(refusedPaths))] } };
}

/** Proves the image can measure at all, before any session is paid for (container-check.ts). */
export async function checkImage(): Promise<void> {
  const { code, log } = await docker(['run', '--rm', '--init', '--network', 'none', '--label', LABEL, ...LIMITS, '--entrypoint', 'node', IMAGE, '--import', 'tsx', 'harness/container-check.ts']);
  if (code !== 0) throw new Error(`the image cannot measure anything:\n${log.slice(-3000)}`);
}

/** Runs one unit in a fresh container and reads what it left. */
export async function runInContainer(request: UnitRequest, spec: ContainerSpec): Promise<Attempt> {
  // An earlier attempt's files would be read as this one's.
  rmSync(spec.outDir, { recursive: true, force: true });
  mkdirSync(spec.outDir, { recursive: true });
  writeFileSync(join(spec.outDir, 'request.json'), JSON.stringify(request, null, 1));
  const { code, log } = await docker(dockerArgs(request.unit, spec));
  writeFileSync(join(spec.outDir, 'container.log'), log);
  return readAttempt(request.unit, spec.outDir, code, log);
}

/** Runs Docker without a shell, its output redacted. */
export function docker(args: string[], onOutput?: (text: string) => void, cwd?: string): Promise<{ code: number; log: string }> {
  return new Promise((done, fail) => {
    const child = spawn('docker', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    const take = (chunk: Buffer) => {
      log += chunk;
      onOutput?.(redact(String(chunk)));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', fail);
    child.on('close', (code) => done({ code: code ?? 1, log: redact(log) }));
  });
}
