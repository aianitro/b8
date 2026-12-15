import type { NextRequest } from 'next/server';
import { addLine } from '@/lib/tripsStore';
import { TripLineCreateRequestSchema } from '@b8/contracts/trips';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../tripResponses';

/**
 * `POST /api/v1/trips/[id]/lines` (TR1a) — a planned line: kind, label, estimate as decimal text.
 * Answers 201 with the whole fresh trip detail, so the caller has the new totals at once. The 51st
 * line is 400 with nothing stored.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, TripLineCreateRequestSchema);
  if (!body.ok) return body.response;
  return answer(await addLine(caller.userId, id, body.value), 201);
}
