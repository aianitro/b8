import type { NextRequest } from 'next/server';
import { deleteFareWatch, loadFareWatchDetail, putFareWatch } from '@/lib/fareWatchStore';
import { FareWatchRequestSchema } from '@b8/contracts/fares';
import { answer, callerOf, failure, idFrom, invalid, ok } from '../../tripResponses';

// Fare watching (FW1, re-keyed to the travel item by TV1c) — the fare watch of one travel item: its destinations,
// nights and optional target price (PUT creates or replaces), its history and open deals (GET), and turning it off
// (DELETE, which takes its checks, deals and notices with it by cascade). It replaces the planned visit's route
// `/places/plans/[id]/fare-watch`, which cannot work once the watch is keyed by the item (SPEC-TV1c.md Q10).
//
// The item's own JSON is untouched: no trip route changes and no trip answer gains a key. Fare data is reached only
// here and through the item page's own store read.
//
// ORDER, AS IN EVERY TRIP HANDLER: the caller first (401 with no credential, 403 for a read-scope token on PUT and
// DELETE; GET is allowed), then the path id (malformed is 400 with one sentence, through `TripIdSchema`), then the
// strict body, then the store's refusals (absent item 404 with the one body; an undated or year item, an item that is
// past, `went` or awaiting "Did you go?", and a destination that is a home airport, each 400 with its fixed sentence).
// A refused body answers FW1's fixed sentence and never the schema's issue, which can name an unexpected key. GET is
// allowed in every state of the item and DELETE too, idempotently, so a watch can always be read and ended.

type Ctx = { params: Promise<{ id: string }> };

const INVALID_ID = 'The trip id is not valid.';
const INVALID_BODY = 'The fare watch is not valid. Give one to six different airport codes, nights from 1 to 60 and an optional whole-dollar target.';

const tripIdFrom = async (ctx: Ctx): Promise<number | null> => idFrom((await ctx.params).id);

/** `GET /api/v1/trips/[id]/fare-watch` — `{ watch, current, checks, deals }`, all empty with no watch. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await tripIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  const detail = await loadFareWatchDetail(id);
  return detail === null ? failure({ ok: false, code: 'NOT_FOUND' }) : ok(detail);
}

/** `PUT /api/v1/trips/[id]/fare-watch` — create or replace; 200 `{ watch }`. */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await tripIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  const parsed = FareWatchRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid(INVALID_BODY);
  return answer(await putFareWatch(id, parsed.data));
}

/** `DELETE /api/v1/trips/[id]/fare-watch` — idempotent `{ removed }`; an absent item is `removed: false`. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await tripIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  return ok(await deleteFareWatch(id));
}
