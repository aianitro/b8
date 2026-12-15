import type { NextRequest } from 'next/server';
import { deleteLine, patchLine } from '@/lib/tripsStore';
import { TripLinePatchRequestSchema } from '@b8/contracts/trips';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../../tripResponses';

type Ctx = { params: Promise<{ id: string; lineId: string }> };

/**
 * `PATCH /api/v1/trips/[id]/lines/[lineId]` (TR1a) — kind, label or estimate of a line of THIS trip.
 * A line id of another trip is the same 404 as an unknown one, and that other trip's line is not
 * touched. Answers the fresh trip detail.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const params = await ctx.params;
  const id = idFrom(params.id);
  const lineId = idFrom(params.lineId);
  if (id === null || lineId === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, TripLinePatchRequestSchema);
  if (!body.ok) return body.response;
  return answer(await patchLine(caller.userId, id, lineId, body.value));
}

/**
 * `DELETE /api/v1/trips/[id]/lines/[lineId]` — the line only. Its charges stay on the trip, unplaced;
 * they are not released. Answers the fresh trip detail.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const params = await ctx.params;
  const id = idFrom(params.id);
  const lineId = idFrom(params.lineId);
  if (id === null || lineId === null) return invalid('The id is not valid.');
  return answer(await deleteLine(caller.userId, id, lineId));
}
