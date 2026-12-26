// Runs a plan's units several at a time, each in a container of its own. A finished unit is stored at once, so a pool that
// is cut loses only what was running. The account's limit stops new starts, not what runs; then one unit at a time is
// tried until one gets through. A limit on one model family holds back only the units that use it. A failure of the
// machinery is tried again; one that says every later unit would fail stops it.
import { unitId, type MatrixUnit, type UnitResult } from './matrix-unit.ts';

export type Attempt =
  | { kind: 'done'; result: UnitResult }
  /** The account's limit, or one family's when it names one: the unit measured nothing and is asked again later. */
  | { kind: 'limit'; note: string; family?: string }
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
  /** The model families a unit needs: the one it measures and the support model's. */
  uses?(unit: MatrixUnit): string[];
  /** How often a family under its own limit is asked again while other families run. */
  probeEveryMs?: number;
  /** List dollars after which nothing new starts, counting what the running units are expected to cost. */
  budget?: { usd: number; expected(unit: MatrixUnit): number };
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
  /** What it cost, when the budget ended it: not a failure. */
  budgetSpent?: number;
}

/** As many failures of the machinery in a row as this mean the machinery is broken, not the units. */
const FAILURES_IN_A_ROW = 6;

export async function runPool(deps: PoolDeps): Promise<PoolReport> {
  const tries = deps.tries ?? 3;
  const probeEveryMs = deps.probeEveryMs ?? 0;
  const queue = [...deps.units];
  const total = queue.length;
  const failures = new Map<MatrixUnit, number>();
  const running = new Map<MatrixUnit, Promise<void>>();
  const report: PoolReport = { done: 0, failed: [] };
  /** The whole account is under its limit. */
  let limited = false;
  /** Families under a limit of their own, and when each was last asked. */
  const held = new Map<string, number>();
  let inARow = 0;
  let spent = 0;

  const usesOf = (unit: MatrixUnit): string[] => deps.uses?.(unit) ?? [unit.family];
  const heldBack = (unit: MatrixUnit): boolean => usesOf(unit).some((f) => held.has(f));

  const settle = (unit: MatrixUnit, attempt: Attempt): void => {
    if (attempt.kind === 'done') {
      inARow = 0;
      limited = false;
      for (const family of usesOf(unit)) if (held.delete(family)) deps.log(`the ${family} limit has passed`);
      deps.store(unit, attempt.result);
      report.done += 1;
      const { score, costUsd, harnessCostUsd, durationMs, refused } = attempt.result;
      spent += costUsd + harnessCostUsd;
      deps.log(`${report.done}/${total} ${unitId(unit)} ${score ? `${score.hits}/${score.total}` : ''} ${score?.falsePositives ? 'false positive ' : ''}$${costUsd.toFixed(2)} ${Math.round(durationMs / 60_000)} min${refused?.length ? ` · the fence refused ${refused.join(', ').slice(0, 200)}` : ''}`);
      return;
    }
    if (attempt.kind === 'limit') {
      // A limit on a family the unit does not name (the judge's) would let the same unit fail at once again: it counts as everyone's.
      const family = attempt.family !== undefined && usesOf(unit).includes(attempt.family) ? attempt.family : undefined;
      if (family === undefined) {
        if (!limited) deps.log(`the account's limit: nothing new starts until it passes (${attempt.note})`);
        limited = true;
      } else {
        if (!held.has(family)) deps.log(`the ${family} limit: the runs that use it wait, the others go on (${attempt.note})`);
        held.set(family, Date.now());
      }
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
    queue.splice(queue.indexOf(unit), 1);
    const task = deps
      .run(unit)
      .catch((e: unknown): Attempt => ({ kind: 'infra', note: String(e).slice(0, 300) }))
      .then((attempt) => {
        running.delete(unit);
        settle(unit, attempt);
      });
    running.set(unit, task);
  };

  /** The next unit no limit holds back; or one that asks whether a family's limit has passed, when it is time to ask. */
  const next = (): MatrixUnit | undefined => {
    const free = queue.find((u) => !heldBack(u));
    if (!held.size) return free;
    const due = queue.find((u) => heldBack(u) && usesOf(u).every((f) => !held.has(f) || (Date.now() - held.get(f)! >= probeEveryMs && ![...running.keys()].some((r) => usesOf(r).includes(f)))));
    return due ?? free;
  };

  const overBudget = (): boolean => {
    if (!deps.budget) return false;
    const committed = [...running.keys()].reduce((sum, u) => sum + deps.budget!.expected(u), spent);
    return committed >= deps.budget.usd;
  };

  for (;;) {
    if (deps.stopping?.()) report.stopped ??= 'asked to stop';
    const ended = (): boolean => report.stopped !== undefined || deps.stopping?.() === true;
    // Under the account's limit one unit at a time asks whether it has passed.
    const room = limited ? 1 : deps.parallel;
    if (!ended() && limited && running.size === 0 && queue.length) await deps.wait();
    while (!ended() && queue.length && running.size < room && !overBudget()) {
      const unit = next();
      if (!unit) break;
      start(unit);
    }
    if (running.size === 0) {
      if (ended() || !queue.length) return report;
      if (overBudget()) return { ...report, budgetSpent: spent };
      // Only units of families under their limit are left: wait, then ask.
      await deps.wait();
      const asking = queue[0]!;
      if (!ended()) start(asking);
      else continue;
    }
    await Promise.race(running.values());
  }
}
