import type { NextRequest } from 'next/server';
import { createTrip, listTrips } from '@/lib/tripsStore';
import { TripCreateRequestSchema, TripListQuerySchema } from '@b8/contracts/trips';
import { answer, bodyOf, callerOf, invalid, ok } from './tripResponses';

/**
 * `GET /api/v1/trips?tab=upcoming|past` (TR1a) — the tab's trips in its order (SPEC.md S4), each with
 * its period, estimate, actual, difference and counts, and no charge rows. The tab is required here
 * (a missing or unknown one is 400); the page falls back to Upcoming on its own. The figures are the
 * viewer's: a charge masked from this viewer is not in them (SPEC.md S10).
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const query = TripListQuerySchema.safeParse({ tab: req.nextUrl.searchParams.get('tab') ?? undefined });
  if (!query.success) return invalid('tab must be upcoming or past.');
  return ok(await listTrips(caller.userId, query.data.tab));
}

/**
 * `POST /api/v1/trips` — a new trip with no lines and no charges; answers 201 with its detail. An
 * optional `budget` (TR1c) is stored as typed; absent and `null` both mean no budget, never zero. A
 * read-scope token is refused by `callerOf` before the body is read.
 */
export async function POST(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const body = await bodyOf(req, TripCreateRequestSchema);
  if (!body.ok) return body.response;
  return answer(await createTrip(caller.userId, body.value), 201);
}
