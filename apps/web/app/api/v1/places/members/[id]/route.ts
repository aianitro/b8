import type { NextRequest } from 'next/server';
import { setPinColor } from '@/lib/placesStore';
import { PlaceMemberPatchRequestSchema } from '@b8/contracts/places';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../placesResponses';

type Ctx = { params: Promise<{ id: string }> };

/**
 * `PATCH /api/v1/places/members/[id]` (PL1) — a member's pin colour, one of the palette keys. A key
 * another member holds is 400; the key the member already has is 200. Either person may change any
 * member's colour, a member with no login included (SPEC.md S6). Nothing but the colour changes.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The member id is not valid.');
  const body = await bodyOf(req, PlaceMemberPatchRequestSchema);
  if (!body.ok) return body.response;
  return answer(await setPinColor(id, body.value.pinColor));
}
