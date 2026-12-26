// The intervals the matrix reports. Five runs of a case tell little by themselves; an interval says how little.
const Z = 1.959964;

export interface Interval {
  low: number;
  high: number;
}

/** Wilson's 95% interval of a rate: usable with few runs and at 0% and 100%, where the usual one collapses. */
export function wilson(hits: number, total: number): Interval {
  if (!total) return { low: 0, high: 1 };
  const p = hits / total;
  const z2 = Z * Z;
  const centre = (p + z2 / (2 * total)) / (1 + z2 / total);
  const half = (Z / (1 + z2 / total)) * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total));
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/** Newcombe's 95% interval of the difference between two rates (first minus second). */
export function difference(a: { hits: number; total: number }, b: { hits: number; total: number }): Interval {
  if (!a.total || !b.total) return { low: -1, high: 1 };
  const [pa, pb] = [a.hits / a.total, b.hits / b.total];
  const [wa, wb] = [wilson(a.hits, a.total), wilson(b.hits, b.total)];
  return {
    low: pa - pb - Math.sqrt((pa - wa.low) ** 2 + (wb.high - pb) ** 2),
    high: pa - pb + Math.sqrt((wa.high - pa) ** 2 + (pb - wb.low) ** 2),
  };
}

/** Whether two rates can be told apart at 95%. */
export function distinct(a: { hits: number; total: number }, b: { hits: number; total: number }): boolean {
  const { low, high } = difference(a, b);
  return low > 0 || high < 0;
}

export interface Count {
  hits: number;
  total: number;
}

/**
 * How alike the answers within one cluster are, from 0 (as independent as answers of different clusters) to 1 (one answer
 * said many times): the analysis-of-variance estimate, pooled over the configurations. Five runs of one defect are not five
 * defects. When nothing varies — every answer right — it cannot be known, and 1 is the careful reading.
 */
export function intraclass(configs: Count[][]): number {
  let [between, within, dfBetween, dfWithin, sizes] = [0, 0, 0, 0, 0];
  for (const clusters of configs) {
    const used = clusters.filter((c) => c.total > 0);
    const n = used.reduce((sum, c) => sum + c.total, 0);
    if (used.length < 2) continue;
    const p = used.reduce((sum, c) => sum + c.hits, 0) / n;
    for (const c of used) {
      const q = c.hits / c.total;
      between += c.total * (q - p) ** 2;
      within += c.total * q * (1 - q);
    }
    dfBetween += used.length - 1;
    dfWithin += n - used.length;
    sizes += n - used.reduce((sum, c) => sum + c.total ** 2, 0) / n;
  }
  if (!dfBetween || !dfWithin) return 1;
  const [msb, msw, size] = [between / dfBetween, within / dfWithin, sizes / dfBetween];
  const spread = msb + (size - 1) * msw;
  return spread > 0 ? Math.min(1, Math.max(0, (msb - msw) / spread)) : 1;
}

/** The independent answers a configuration's clusters are worth, at its own rate: what the intervals are worked out on. */
export function effective(clusters: Count[], icc: number): Count {
  const { hits, total } = sumScores(clusters);
  if (!total) return { hits: 0, total: 0 };
  const worth = clusters.reduce((sum, c) => sum + (c.total ? c.total / (1 + (c.total - 1) * icc) : 0), 0);
  return { hits: (hits / total) * worth, total: worth };
}

export function sumScores(scores: Array<{ hits: number; total: number }>): { hits: number; total: number } {
  return scores.reduce((sum, s) => ({ hits: sum.hits + s.hits, total: sum.total + s.total }), { hits: 0, total: 0 });
}
