import type { NextRequest } from 'next/server';
import { deleteTrip, patchTrip, tripDetail } from '@/lib/tripsStore';
import { TripPatchRequestSchema } from '@b8/contracts/trips';
import { answer, bodyOf, callerOf, failure, idFrom, invalid, ok } from '../tripResponses';

type Ctx = { params: Promise<{ id: string }> };

/**
 * `GET /api/v1/trips/[id]` (TR1a) — the trip, its lines with their totals, the unplaced figure and its
 * charges. Text-bearing: a charge carries its ledger label, read through `visibleTransactions` for
 * this viewer, and a charge masked from the viewer is neither listed nor counted (SPEC.md S10).
 */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const detail = await tripDetail(caller.userId, id);
  return detail ? ok(detail) : failure({ ok: false, code: 'NOT_FOUND' });
}

/**
 * `PATCH /api/v1/trips/[id]` — name, note, period or budget. The store validates the MERGED period (a
 * request with only `end` cannot know the stored precision), so an end moved before the start is 400
 * with the stored trip unchanged. `budget` (TR1c): absent keeps the stored one, `null` clears it, a
 * text sets it; `{ budget: null }` alone is a real change and answers 200.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, TripPatchRequestSchema);
  if (!body.ok) return body.response;
  return answer(await patchTrip(caller.userId, id, body.value));
}

/**
 * `DELETE /api/v1/trips/[id]` — the trip with its lines and its charge links; every linked ledger row
 * stays exactly as it was. Answers `{ id }`; an unknown id (a second delete included) is 404.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  return answer(await deleteTrip(id));
}
