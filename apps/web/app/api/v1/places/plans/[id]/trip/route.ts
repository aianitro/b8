import type { NextRequest } from 'next/server';
import { setPlanTrip } from '@/lib/placePlansStore';
import { PlanIdSchema, PlanTripWriteRequestSchema } from '@b8/contracts/placePlans';
import { answer, bodyOf, callerOf, invalid } from '../../../placesResponses';

type Ctx = { params: Promise<{ id: string }> };

/**
 * `PUT /api/v1/places/plans/[id]/trip` (PL2b, SPEC.md Q5) — link a plan to a trip, move it to another, or
 * unlink it with `{ tripId: null }`; 200 with the stored plan. It changes the link and nothing else.
 *
 * It exists beside `PUT /places/plans/[id]` for two reasons. That PUT refuses a past date (PL2 P5), so a
 * plan in "Did you go?" could never be unlinked through it; and the trip page attaches and unlinks a plan
 * without resending the whole plan. Unlinking is allowed for any existing plan, a past one or an orphan
 * included. Linking refuses a past plan, an orphan, a trip that does not exist and a trip that has ended
 * (each 400 with its own fixed sentence, from the store). The caller check comes first, as in every PL2
 * handler, so a read-scope token changes nothing; then the path id (malformed is 400) and the strict body
 * (an extra key, a missing `tripId` or a wrong type is 400); an absent plan is 404 with PL1's one body.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const parsed = PlanIdSchema.safeParse((await ctx.params).id);
  if (!parsed.success) return invalid('The plan id is not valid.');
  const body = await bodyOf(req, PlanTripWriteRequestSchema);
  if (!body.ok) return body.response;
  return answer(await setPlanTrip(parsed.data, body.value.tripId));
}
