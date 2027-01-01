import type { NextRequest } from 'next/server';
import { attachLeg } from '@/lib/tripFlightsStore';
import { TripFlightAttachRequestSchema, type TripFlightResponse } from '@b8/contracts/tripFlights';
import { callerOf, failure, idFrom, ok } from '../../../tripResponses';
import { flightBodyOf } from '../flightResponses';

// A Nights & Miles flight leg attached to a travel item (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md DQ1, DQ4): one tap on a
// candidate the item page listed. The route accepts exactly the legs `GET …/flights/candidates` would list (booked, on no
// item, inside the item's window); the store decides, under the item's row lock, and the database's UNIQUE key on the leg
// settles two attaches of one leg racing to two items (exactly one wins).
//
// NOT A LEDGER READ (`no-transaction-data`), and `callerOf` first: a write, so a read-scope token is 403. A malformed or
// unknown item id, and an unknown leg id, are the trips' one NOT_FOUND body. The answer is the linked flight with its seven
// keys only: never the leg's confirmation code, membership or program.

type Ctx = { params: Promise<{ id: string }> };

/** `POST /api/v1/trips/[id]/flights/attach` — body `{ segmentId }`; 201 `{ flight }`. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const body = await flightBodyOf(req, TripFlightAttachRequestSchema);
  if (!body.ok) return body.response;
  const result = await attachLeg(id, body.value.segmentId);
  if (!result.ok) return failure(result);
  return ok({ flight: result.value } satisfies TripFlightResponse, 201);
}
