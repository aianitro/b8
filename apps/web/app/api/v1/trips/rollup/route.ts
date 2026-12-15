import type { NextRequest } from 'next/server';
import { rollup } from '@/lib/tripsStore';
import { TripRollupQuerySchema } from '@b8/contracts/trips';
import { callerOf, invalid, ok } from '../tripResponses';

/**
 * `GET /api/v1/trips/rollup?year=` (TR1a, SPEC.md S5 and S6) — the estimates of the trips that start
 * in `year`, beside the Travel category's CURRENT annual budget and the gap. Four digits, 2000 to
 * 2100; anything else (absent included) is 400. Estimates only, no actual, and the same for every
 * viewer: an estimate is the household's plan, not a ledger row. Reads the budget, never writes it.
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const query = TripRollupQuerySchema.safeParse({ year: req.nextUrl.searchParams.get('year') ?? undefined });
  if (!query.success) return invalid('year must be a four-digit year from 2000 to 2100.');
  return ok(await rollup(query.data.year));
}
