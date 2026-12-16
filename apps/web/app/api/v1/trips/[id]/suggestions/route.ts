import type { NextRequest } from 'next/server';
import { suggestions } from '@/lib/tripsStore';
import { answer, callerOf, idFrom, invalid } from '../../tripResponses';

/**
 * `GET /api/v1/trips/[id]/suggestions` (TR1b) — the Travel charges this viewer can see, eligible, on
 * no trip, dated from twelve calendar months before the trip's first day through seven days after its
 * last, split into `suggestions` and the ones dismissed for this trip (`dismissed`), each newest first
 * and at most 25, with `total` counting the undismissed ones before the cap. Text-bearing: each item
 * carries its ledger label, read through `visibleTransactions`, so a gift-masked row is in neither list
 * nor in `total`.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  return answer(await suggestions(caller.userId, id));
}
