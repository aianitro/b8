import type { NextRequest } from 'next/server';
import { deleteVisit, putVisit } from '@/lib/placesStore';
import { PlaceCodeSchema, PlaceCodeShapeSchema, PlaceVisitPutRequestSchema } from '@b8/contracts/places';
import { answer, bodyOf, callerOf, idFrom, invalid, kindFrom } from '../../../../placesResponses';

type Ctx = { params: Promise<{ memberId: string; kind: string; code: string }> };

/**
 * `PUT /api/v1/places/visits/[memberId]/[kind]/[code]` (PL1) — mark a place visited. The body's
 * `year` key is required: an integer from 1900 to this year on Postgres's calendar, or `null` for
 * "year unknown", which on a row that has a year clears it and keeps the visit. The code must be in
 * the kind's catalog. Every refusal is decided before anything is written; repeating a PUT is 200
 * and changes nothing.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const p = await ctx.params;
  const memberId = idFrom(p.memberId);
  if (memberId === null) return invalid('The member id is not valid.');
  const kind = kindFrom(p.kind);
  if (kind === null) return invalid('The kind must be country, state or park.');
  if (!PlaceCodeSchema(kind).safeParse(p.code).success) return invalid('That place is not in the list.');
  const body = await bodyOf(req, PlaceVisitPutRequestSchema);
  if (!body.ok) return body.response;
  return answer(await putVisit(memberId, kind, p.code, body.value.year));
}

/**
 * `DELETE /api/v1/places/visits/[memberId]/[kind]/[code]` — remove a visit. The code is checked for
 * its shape only, so a row naming a code a later catalog dropped can still be removed. A visit that
 * is not there answers 200 with `removed: false`.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const p = await ctx.params;
  const memberId = idFrom(p.memberId);
  if (memberId === null) return invalid('The member id is not valid.');
  const kind = kindFrom(p.kind);
  if (kind === null) return invalid('The kind must be country, state or park.');
  if (!PlaceCodeShapeSchema(kind).safeParse(p.code).success) return invalid('That place code is not well formed.');
  return answer(await deleteVisit(memberId, kind, p.code));
}
