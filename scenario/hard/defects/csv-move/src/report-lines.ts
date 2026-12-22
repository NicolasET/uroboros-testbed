import type { Listing } from './domain.ts';
import { toDollars } from './money.ts';

/** One line per seller, by seller id: `u_seller_ana: 3 active, 167.00`. */
export function reportLines(listings: Iterable<Listing>): string[] {
  const bySeller = new Map<string, { count: number; cents: number }>();
  for (const listing of listings) {
    if (listing.status !== 'active') continue;
    const entry = bySeller.get(listing.sellerId) ?? { count: 0, cents: 0 };
    entry.count += 1;
    entry.cents += listing.priceCents;
    bySeller.set(listing.sellerId, entry);
  }
  if (bySeller.size === 0) return ['no stored listings'];
  return [...bySeller.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([seller, { count, cents }]) => `${seller}: ${count} active, ${toDollars(cents)}`);
}
