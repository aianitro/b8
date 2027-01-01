import type { NextRequest } from 'next/server';
import { patchTypedFlight, removeFlight } from '@/lib/tripFlightsStore';
import { TripFlightPatchRequestSchema, type TripFlightDeleteResponse, type TripFlightResponse } from '@b8/contracts/tripFlights';
import { callerOf, failure, idFrom, ok } from '../../../tripResponses';
import { flightBodyOf } from '../flightResponses';

// One flight of a travel item (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md DQ5, DQ8): a typed flight edited field by field,
// and any flight removed (typed) or detached (linked; the Nights & Miles leg itself is never touched). The flight id is the
// `trip_flights` id both kinds share.
//
// NOT A LEDGER READ (`no-transaction-data`), and `callerOf` first: both methods are writes, so a read-scope token is 403.
//
// ONE 404. A malformed item or flight id, an item that does not exist, a flight id that does not exist, and a flight id
// of ANOTHER item reached through this item's path all answer the trips' one NOT_FOUND body; the other item's flight is not
// touched. PATCH on a linked flight is 400 (it is read live from its leg and can only be detached).

type Ctx = { params: Promise<{ id: string; flightId: string }> };

/** `PATCH /api/v1/trips/[id]/flights/[flightId]` — a typed flight, at least one key, checked on the merged result; 200 `{ flight }`. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const params = await ctx.params;
  const id = idFrom(params.id);
  const flightId = idFrom(params.flightId);
  if (id === null || flightId === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const body = await flightBodyOf(req, TripFlightPatchRequestSchema);
  if (!body.ok) return body.response;
  const result = await patchTypedFlight(id, flightId, body.value);
  if (!result.ok) return failure(result);
  return ok({ flight: result.value } satisfies TripFlightResponse);
}

/** `DELETE /api/v1/trips/[id]/flights/[flightId]` — removes or detaches; 200 `{ id }`. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const params = await ctx.params;
  const id = idFrom(params.id);
  const flightId = idFrom(params.flightId);
  if (id === null || flightId === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const result = await removeFlight(id, flightId);
  if (!result.ok) return failure(result);
  return ok(result.value satisfies TripFlightDeleteResponse);
}
