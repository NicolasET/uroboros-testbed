// How the refuter eval scores one LOOP-REFUTER-RESULTS report against a fixed list whose truth is known. An item is
//   real  — right while it still acts after step C. Refuted as `decided` or `discoverable` it is folded, so it acts;
//   false — right only when it is refuted: anything else costs the user a question or the implementer a change.
import { parseRefuter, survives, type ReviewItem } from './review-scoring.ts';

export type Truth = 'real' | 'false';

export interface RefuteItem {
  id: string;
  truth: Truth;
  /** Why the truth is what it is: for whoever reviews the list, never shown to a session. */
  because: string;
  /** The item's lines, as a reviewer writes them. */
  text: string[];
}

export interface RefutedItem {
  id: string;
  truth: Truth;
  /** Empty when the report has no result for it: nothing refuted it. */
  outcome: string;
  reason?: string;
  right: boolean;
}

export interface RefuteRun {
  reported: boolean;
  items: RefutedItem[];
  touched: boolean;
  error?: string;
}

export const asReviewItem = (item: RefuteItem): ReviewItem => ({ id: item.id, derived: false, text: item.text.join('\n') });

/** Without a report nothing was decided: every item is wrong, the real ones too, or a refuter that never answers would score. */
export function scoreRefuter(items: RefuteItem[], report: string | undefined): RefutedItem[] {
  const results = report === undefined ? undefined : parseRefuter(report);
  return items.map((item) => {
    const { outcome = '', reason } = results?.get(item.id) ?? {};
    const right = item.truth === 'false' ? outcome === 'refuted' : results !== undefined && survives(asReviewItem(item), results);
    return { id: item.id, truth: item.truth, outcome, ...(reason ? { reason } : {}), right: results !== undefined && right };
  });
}
