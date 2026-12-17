import type { NextRequest } from 'next/server';
import { deletePlan, replacePlan } from '@/lib/placePlansStore';
import { PlanIdSchema, PlanWriteRequestSchema } from '@b8/contracts/placePlans';
import { answer, bodyOf, callerOf, invalid } from '../../placesResponses';

type Ctx = { params: Promise<{ id: string }> };

/** A path id as a positive int4 (`PlanIdSchema`), or null for `abc`, `0`, `-1`, `01`, `1.5`. */
const planIdFrom = (raw: string): number | null => {
  const parsed = PlanIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/**
 * `PUT /api/v1/places/plans/[id]` (PL2) — replace a plan with the full body (place, date, members).
 * The date must not be past on every PUT (SPEC.md P5), so a plan whose date has since passed cannot be
 * edited; the page offers Yes and Remove for it instead. An absent id is 404 with PL1's one 404 body.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = planIdFrom((await ctx.params).id);
  if (id === null) return invalid('The plan id is not valid.');
  const body = await bodyOf(req, PlanWriteRequestSchema);
  if (!body.ok) return body.response;
  return answer(await replacePlan(id, body.value));
}

/**
 * `DELETE /api/v1/places/plans/[id]` — remove a plan and its member rows, an orphan included (P13).
 * A plan that is not there is 200 with `removed: false`. No visit is touched.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = planIdFrom((await ctx.params).id);
  if (id === null) return invalid('The plan id is not valid.');
  return answer(await deletePlan(id));
}
