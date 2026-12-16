import type { NextRequest } from 'next/server';
import { deleteDismissal, putDismissal } from '@/lib/tripsStore';
import { answer, callerOf, idFrom, invalid } from '../../../tripResponses';

type Ctx = { params: Promise<{ id: string; transactionId: string }> };

/**
 * The pair's ids, or the 400 for a malformed one. Read only after `callerOf`, so a refused credential
 * never gets as far as a parameter.
 */
async function idsOf(ctx: Ctx): Promise<{ tripId: number; transactionId: number } | Response> {
  const params = await ctx.params;
  const tripId = idFrom(params.id);
  const transactionId = idFrom(params.transactionId);
  if (tripId === null || transactionId === null) return invalid('The id is not valid.');
  return { tripId, transactionId };
}

/**
 * `PUT /api/v1/trips/[id]/dismissals/[transactionId]` (TR1b) — "Not this trip": the charge stops being
 * suggested for this trip only. No body. Idempotent (always 200, one stored row). An unknown trip and an
 * unknown or gift-masked row are the same 404; a visible hidden, transfer or untracked row is 400.
 * Writes `trip_dismissals` alone, never a `transactions` column: numeric-only for the gift surface.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const ids = await idsOf(ctx);
  if (ids instanceof Response) return ids;
  return answer(await putDismissal(caller.userId, ids.tripId, ids.transactionId));
}

/**
 * `DELETE /api/v1/trips/[id]/dismissals/[transactionId]` (TR1b) — "Suggest again": removes this one
 * dismissal, 200 also when there was none. The same 404 rules as PUT, and no eligibility rule.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const ids = await idsOf(ctx);
  if (ids instanceof Response) return ids;
  return answer(await deleteDismissal(caller.userId, ids.tripId, ids.transactionId));
}
