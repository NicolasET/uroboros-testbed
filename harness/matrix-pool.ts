// Runs a plan's units several at a time, each in a container of its own. A finished unit is stored at once, so a pool that
// is cut loses only what was running. The account's limit stops new starts, not what runs; then one unit at a time is
// tried until one gets through. A failure of the machinery is tried again; one that says every later unit would fail stops it.
import { unitId, type MatrixUnit, type UnitResult } from './matrix-unit.ts';

export type Attempt =
  | { kind: 'done'; result: UnitResult }
  /** The account's limit: the unit measured nothing and is asked again later. */
  | { kind: 'limit'; note: string }
  /** The container, the network or the API failed it: tried again. */
  | { kind: 'infra'; note: string }
  /** Nothing would get through: a rejected credential, a model other than the one asked for. */
  | { kind: 'fatal'; note: string };

export interface PoolDeps {
  units: MatrixUnit[];
  parallel: number;
  run(unit: MatrixUnit): Promise<Attempt>;
  store(unit: MatrixUnit, result: UnitResult): void;
  /** Waits before asking whether the limit has passed. */
  wait(): Promise<void>;
  log(line: string): void;
  /** Tries per unit when the machinery fails. */
  tries?: number;
  /** Set to stop starting units (Ctrl-C). */
  stopping?: () => boolean;
}

export interface PoolReport {
  done: number;
  /** Units given up on, with the last failure. */
  failed: Array<{ unit: MatrixUnit; note: string }>;
  /** Why it stopped before the end. */
  stopped?: string;
}

/** As many failures of the machinery in a row as this mean the machinery is broken, not the units. */
const FAILURES_IN_A_ROW = 6;

export async function runPool(deps: PoolDeps): Promise<PoolReport> {
  const tries = deps.tries ?? 3;
  const queue = [...deps.units];
  const total = queue.length;
  const failures = new Map<MatrixUnit, number>();
  const running = new Set<Promise<void>>();
  const report: PoolReport = { done: 0, failed: [] };
  let limited = false;
  let inARow = 0;

  const settle = (unit: MatrixUnit, attempt: Attempt): void => {
    if (attempt.kind === 'done') {
      inARow = 0;
      limited = false;
      deps.store(unit, attempt.result);
      report.done += 1;
      const { score, costUsd, durationMs, refused } = attempt.result;
      deps.log(`${report.done}/${total} ${unitId(unit)} ${score ? `${score.hits}/${score.total}` : ''} ${score?.falsePositives ? 'false positive ' : ''}$${costUsd.toFixed(2)} ${Math.round(durationMs / 60_000)} min${refused?.length ? ` · the fence refused ${refused.join(', ').slice(0, 200)}` : ''}`);
      return;
    }
    if (attempt.kind === 'limit') {
      if (!limited) deps.log(`the account's limit: nothing new starts until it passes (${attempt.note})`);
      limited = true;
      queue.unshift(unit);
      return;
    }
    if (attempt.kind === 'fatal') {
      report.stopped ??= attempt.note;
      queue.unshift(unit);
      return;
    }
    inARow += 1;
    const failed = (failures.get(unit) ?? 0) + 1;
    failures.set(unit, failed);
    deps.log(`${unitId(unit)} failed (${failed} of ${tries}): ${attempt.note}`);
    if (failed < tries) queue.push(unit);
    else report.failed.push({ unit, note: attempt.note });
    if (inARow >= FAILURES_IN_A_ROW) report.stopped ??= `${inARow} failures in a row, the last: ${attempt.note}`;
  };

  const start = (unit: MatrixUnit): void => {
    const task: Promise<void> = deps
      .run(unit)
      .catch((e: unknown): Attempt => ({ kind: 'infra', note: String(e).slice(0, 300) }))
      .then((attempt) => settle(unit, attempt))
      .finally(() => running.delete(task));
    running.add(task);
  };

  for (;;) {
    const ended = report.stopped !== undefined || deps.stopping?.() === true;
    if (ended && deps.stopping?.()) report.stopped ??= 'asked to stop';
    // Under the limit one unit at a time asks whether it has passed.
    const room = limited ? 1 : deps.parallel;
    if (!ended && limited && running.size === 0 && queue.length) await deps.wait();
    while (!ended && !deps.stopping?.() && queue.length && running.size < room) start(queue.shift()!);
    if (running.size === 0) {
      if (ended || !queue.length) return report;
      continue;
    }
    await Promise.race(running);
  }
}
