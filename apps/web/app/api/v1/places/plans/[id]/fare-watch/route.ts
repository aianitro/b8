import type { NextRequest } from 'next/server';
import { deleteFareWatch, loadFareWatchDetail, putFareWatch } from '@/lib/fareWatchStore';
import { PlanIdSchema } from '@b8/contracts/placePlans';
import { FareWatchRequestSchema } from '@b8/contracts/fares';
import { answer, callerOf, failure, invalid, ok } from '../../../placesResponses';

// Fare watching (FW1) — the fare watch of one planned visit: its destinations, nights and optional
// target price (PUT creates or replaces), its history and open deals (GET), and turning it off (DELETE,
// which takes its checks, deals and notices with it by cascade).
//
// The plan's own JSON is untouched: no plan route changes and no plan answer gains a key. Fare data is
// reached only here and through the /places page's own store read.
//
// ORDER, AS IN EVERY PL2 HANDLER: the caller first (401 with no credential, 403 for a read-scope token
// on PUT and DELETE; GET is allowed), then the path id (malformed is 400), then the strict body, then the
// store's refusals (absent plan 404 with PL1's one body; past plan, orphan and a destination that is a
// home airport, each 400 with its fixed sentence). A refused body answers a fixed sentence and never
// the schema's issue, which can name an unexpected key.

type Ctx = { params: Promise<{ id: string }> };

const INVALID_ID = 'The plan id is not valid.';
const INVALID_BODY = 'The fare watch is not valid. Give one to six different airport codes, nights from 1 to 60 and an optional whole-dollar target.';

const planIdFrom = async (ctx: Ctx): Promise<number | null> => {
  const parsed = PlanIdSchema.safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
};

/** `GET /api/v1/places/plans/[id]/fare-watch` — `{ watch, current, checks, deals }`, all empty with no watch. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await planIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  const detail = await loadFareWatchDetail(id);
  return detail === null ? failure({ ok: false, code: 'NOT_FOUND' }) : ok(detail);
}

/** `PUT /api/v1/places/plans/[id]/fare-watch` — create or replace; 200 `{ watch }`. */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await planIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  const parsed = FareWatchRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid(INVALID_BODY);
  return answer(await putFareWatch(id, parsed.data));
}

/** `DELETE /api/v1/places/plans/[id]/fare-watch` — idempotent `{ removed }`; an absent plan is `removed: false`. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = await planIdFrom(ctx);
  if (id === null) return invalid(INVALID_ID);
  return ok(await deleteFareWatch(id));
}
