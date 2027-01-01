import type { NextRequest } from 'next/server';
import { addTypedFlight, tripFlights } from '@/lib/tripFlightsStore';
import { TripFlightCreateRequestSchema, type TripFlightListResponse, type TripFlightResponse } from '@b8/contracts/tripFlights';
import { callerOf, failure, idFrom, ok } from '../../tripResponses';
import { flightBodyOf } from './flightResponses';

// The flights of one travel item (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md): the list, and a typed flight added to it.
// The store (`lib/tripFlightsStore.ts`) owns every rule; this file checks who asks, the id and the body, in that order.
//
// NOT A LEDGER READ. A flight is a date, two airports and an optional airline and number, typed here or read live from a
// Nights & Miles leg; no transactions row is read, so the gift lock and masking do not apply and the registry classes the
// route `no-transaction-data`. `callerOf` runs first, as in every trip handler: 401 with no credential, and for the POST 403
// with a read-scope token, before the id, the body or a row is read.
//
// ONE 404. A malformed id (`abc`, `0`, `-1`, `1.5`, twenty digits) and an item that does not exist answer the trips' one
// NOT_FOUND body, byte for byte. A refused body is 400 INVALID_INPUT with the contract's fixed sentence, never the value.

type Ctx = { params: Promise<{ id: string }> };

/** `GET /api/v1/trips/[id]/flights` — `{ flights }`, date then id ascending; a cancelled leg is not listed. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const result = await tripFlights(id);
  if (!result.ok) return failure(result);
  return ok({ flights: result.value } satisfies TripFlightListResponse);
}

/** `POST /api/v1/trips/[id]/flights` — a typed flight; 201 `{ flight }` as stored (normalised), never an echo of the body. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const body = await flightBodyOf(req, TripFlightCreateRequestSchema);
  if (!body.ok) return body.response;
  const result = await addTypedFlight(id, body.value);
  if (!result.ok) return failure(result);
  return ok({ flight: result.value } satisfies TripFlightResponse, 201);
}
