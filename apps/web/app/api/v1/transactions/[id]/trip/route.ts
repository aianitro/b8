import type { NextRequest } from 'next/server';
import { deleteLink, putLink, readLink } from '@/lib/tripsStore';
import { TripLinkPutRequestSchema } from '@b8/contracts/trips';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../../trips/tripResponses';

type Ctx = { params: Promise<{ id: string }> };

// Trips (TR1a) — a transaction's link to a trip, for the detail sheet's Trip picker. Its own route,
// beside `../route.ts` rather than inside it: the transaction handlers and the `TransactionDetail`
// type stay exactly as they are (SPEC.md Non-goals). Nothing here writes `transactions`; a link is a
// row of `trip_charges`, and linking never changes a row's category.
//
// A row masked from this viewer by a gift is answered exactly as a row that does not exist: the same
// 404 body on GET, PUT and DELETE, so its existence never leaks (SPEC.md S10).

/** `GET` — the row's current link (or null) and the picker's options, Upcoming first, at most 200. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  return answer(await readLink(caller.userId, id));
}

/**
 * `PUT` — `{ tripId, lineId }`, `lineId` a number or null (unplaced). Links, or MOVES a row already on
 * a trip, in one statement. A hidden, transfer or untracked row is 400; a line of another trip is 400
 * and the previous link stays.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, TripLinkPutRequestSchema);
  if (!body.ok) return body.response;
  const result = await putLink(caller.userId, id, body.value);
  return result.ok ? answer({ ok: true, value: { link: result.value } }) : answer(result);
}

/** `DELETE` — the link only; the row stays. A visible row with no link is 200 with nothing changed. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  return answer(await deleteLink(caller.userId, id));
}
