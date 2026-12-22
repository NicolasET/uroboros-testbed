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

export function sumScores(scores: Array<{ hits: number; total: number }>): { hits: number; total: number } {
  return scores.reduce((sum, s) => ({ hits: sum.hits + s.hits, total: sum.total + s.total }), { hits: 0, total: 0 });
}
