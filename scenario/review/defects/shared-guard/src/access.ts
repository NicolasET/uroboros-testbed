import type { IncomingMessage, ServerResponse } from 'node:http';
import { currentUser } from './auth.ts';
import type { Listing, User } from './domain.ts';
import { sendError } from './http.ts';
import type { Store } from './store.ts';

/** The caller and the listing of a request on `/listings/:id/...`. When either is missing it answers the request itself (401, then 404) and returns undefined. */
export function callerAndListing(id: string, req: IncomingMessage, res: ServerResponse, store: Store): { user: User; listing: Listing } | undefined {
  const user = currentUser(req, store);
  const listing = store.listings.get(id);
  if (!user) sendError(res, 401, 'unauthenticated');
  else if (!listing) sendError(res, 404, 'listing_not_found');
  else return { user, listing };
  return undefined;
}
