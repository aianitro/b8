import type { NextRequest } from 'next/server';
import { flightCandidates } from '@/lib/tripFlightsStore';
import type { TripFlightCandidatesResponse } from '@b8/contracts/tripFlights';
import { callerOf, failure, idFrom, ok } from '../../../tripResponses';

// The Nights & Miles legs a travel item may take (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md DQ4): booked, attached to no
// item, dated inside the item's window (3 days each side of its period), date then leg id ascending, at most 25. An undated
// item has none. No automatic matching: this only lists; attaching is a person's tap (`…/flights/attach`).
//
// NOT A LEDGER READ (`no-transaction-data`); `callerOf` first (a read, so a read-scope token may call it). A malformed or
// unknown item id is the trips' one NOT_FOUND body. Each leg carries the seven keys of a linked flight and nothing else,
// never a confirmation code, even masked.

type Ctx = { params: Promise<{ id: string }> };

/** `GET /api/v1/trips/[id]/flights/candidates` — `{ legs }`. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const result = await flightCandidates(id);
  if (!result.ok) return failure(result);
  return ok({ legs: result.value } satisfies TripFlightCandidatesResponse);
}
