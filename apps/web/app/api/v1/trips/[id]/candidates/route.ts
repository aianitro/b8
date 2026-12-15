import type { NextRequest } from 'next/server';
import { candidates } from '@/lib/tripsStore';
import { answer, callerOf, idFrom, invalid } from '../../tripResponses';

/**
 * `GET /api/v1/trips/[id]/candidates` (TR1a) — Travel-category charges this viewer can see, eligible
 * and on no trip, newest first, at most 100. Not ordered or filtered by the trip's dates (that is
 * TR1b). Text-bearing: each carries its ledger label, through `visibleTransactions`.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  return answer(await candidates(caller.userId, id));
}
