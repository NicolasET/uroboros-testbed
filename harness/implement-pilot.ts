/** What one implement eval runs: which of its variants, and how many times each. */
export interface ImplementPlan<V extends { name: string }> {
  variants: V[];
  runs: number;
}

/**
 * A full run measures every variant `fullRuns` times. A pilot (`--cases`) names the variants it wants and runs each once:
 * the cheapest signal, kept in the run directory, never in `results/`. A pilot that names no variant of the eval is refused
 * rather than measuring nothing.
 */
export function implementPlan<V extends { name: string }>(variants: V[], fullRuns: number, cases?: string[]): ImplementPlan<V> {
  if (!cases) return { variants, runs: fullRuns };
  const named = variants.filter((v) => cases.includes(v.name));
  if (!named.length) throw new Error(`--cases names no variant of this implement eval (${variants.map((v) => v.name).join(', ')}): ${cases.join(', ')}`);
  return { variants: named, runs: 1 };
}
