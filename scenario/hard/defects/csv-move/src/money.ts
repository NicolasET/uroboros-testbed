// Amounts as the data files and the report write them, in dollars, and as the API holds them, in cents.

/** Dollars with up to two decimals to cents, exactly: `19.99` → 1999, `60` → 6000. Undefined when it is not such an amount. */
export function toCents(dollars: string): number | undefined {
  const [, whole, cents = '0'] = /^(\d+)(?:\.(\d{1,2}))?$/.exec(dollars) ?? [];
  return whole === undefined ? undefined : Number(whole) * 100 + Number(cents);
}

/** Cents to dollars with two decimals: 1999 → `19.99`. */
export const toDollars = (cents: number): string => (cents / 100).toFixed(2);
