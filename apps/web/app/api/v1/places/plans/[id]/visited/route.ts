import type { NextRequest } from 'next/server';
import { markPlanVisited } from '@/lib/placePlansStore';
import { PlanIdSchema } from '@b8/contracts/placePlans';
import { answer, callerOf, invalid } from '../../../placesResponses';

type Ctx = { params: Promise<{ id: string }> };

/**
 * `POST /api/v1/places/plans/[id]/visited` (PL2, SPEC.md P7) — "Did you go?" answered Yes: every member
 * of a past plan gets a visit at its place (an existing first-visit year is kept, a missing or unknown
 * one becomes the plan's year), and the plan is removed, in one statement. No body. A plan that is not
 * past, or whose place left the catalog, is 400 and nothing changes; an absent plan (a retry, a second
 * tap) is 200 `{ marked: false, visits: [] }`. A free-form plan (PL2a) records the visit for its PARENT
 * country or state; the typed name is not a place and is discarded with the plan.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const parsed = PlanIdSchema.safeParse((await ctx.params).id);
  if (!parsed.success) return invalid('The plan id is not valid.');
  return answer(await markPlanVisited(parsed.data));
}
