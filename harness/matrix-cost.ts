// What a plan would cost, before it runs: the mean of what the same role, family and effort cost in the store, else of the
// role, else of uroboros 1.3.0's stored rows (3 runs per case on the 5.5 models). List prices; an estimate, never a cap.
import type { StoredConfig } from './matrix-store.ts';
import type { MatrixUnit } from './matrix-unit.ts';
import type { VariantRole } from './role-variant.ts';

const FALLBACK: Record<VariantRole, { usd: number; minutes: number }> = {
  reviewer: { usd: 0.5, minutes: 3.5 },
  refuter: { usd: 0.3, minutes: 2 },
  verifier: { usd: 0.6, minutes: 5 },
  implementer: { usd: 4.7, minutes: 20 },
  orchestrator: { usd: 3.2, minutes: 30 },
};

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

export function estimate(units: MatrixUnit[], stored: StoredConfig[]): { usd: number; hours: number } {
  const runs = stored.flatMap((s) => s.runs.map((r) => ({ role: s.role, family: s.family, effort: s.effort, usd: r.costUsd + r.harnessCostUsd, minutes: r.durationMs / 60_000 })));
  let usd = 0;
  let minutes = 0;
  for (const u of units) {
    const ofRole = runs.filter((r) => r.role === u.role);
    const alike = ofRole.filter((r) => r.family === u.family && r.effort === u.effort);
    const known = alike.length ? alike : ofRole;
    usd += known.length ? mean(known.map((r) => r.usd)) : FALLBACK[u.role].usd;
    minutes += known.length ? mean(known.map((r) => r.minutes)) : FALLBACK[u.role].minutes;
  }
  return { usd, hours: minutes / 60 };
}
