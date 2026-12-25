import type { NextRequest } from 'next/server';
import { loadTravelMap } from '@/lib/travelStore';
import { callerOf, ok } from '../../trips/tripResponses';

/**
 * `GET /api/v1/travel/map` (TV1a, plan/tasks/TV1-travel-unify/SPEC.md Q9) — for every household member, the places
 * they have visited and plan to visit, and their visited counts, derived from the travel items on the database's
 * today (`TravelMapResponseSchema` in `@b8/contracts/travel`).
 *
 * TAKES NO PARAMETER. A query string is not read at all, so `?who=` or anything else changes nothing: the page filters
 * by person itself (M4). The caller is resolved first by the trips routes' own `callerOf`, so the answers are theirs:
 * 401 with no valid credential; a read-scope token may call it, as every GET.
 *
 * READS NO LEDGER ROW and carries no item name, note or money (`lib/travelStore.ts`): classified `no-transaction-data`
 * in the gift-surface registry. The same answer for both people.
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadTravelMap());
}
