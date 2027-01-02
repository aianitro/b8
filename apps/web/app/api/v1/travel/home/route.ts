import type { NextRequest } from 'next/server';
import { loadTravelHome, saveTravelHome } from '@/lib/travelHomeStore';
import { TRAVEL_HOME_INVALID_MESSAGE, TravelHomePutRequestSchema } from '@b8/contracts/travelHome';
import { callerOf, invalid, ok } from '../../trips/tripResponses';

// Travel (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R5) — the household's one home city, the start and end of every car trip's
// Route: `GET` answers `{ home: CitySearchResult | null }`, `PUT { key: <list key> | null }` stores or clears it and answers
// the same body.
//
// THE CALLER FIRST, as `fares/settings`: `callerOf` runs before a body is read, so no credential is 401 and a read-scope token
// may GET and is refused 403 on the PUT with nothing read or written.
//
// A REFUSED BODY ECHOES NOTHING. A schema issue can name an unexpected key, which is input, and a well-formed key the bundled
// list does not hold is the store's refusal; both answer the one fixed sentence of the contract.
//
// NO TRANSACTION DATA. The answer is a bundled-list city (a key, a name, a parent, a label; never a coordinate) derived from one
// `travel_settings` row. No ledger table is read, so it is registered `no-transaction-data` in the gift-surface registry and
// both people get the identical body.

/** `GET /api/v1/travel/home` — the home city, or `{ home: null }` when none is set (or the stored key went stale). */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadTravelHome());
}

/** `PUT /api/v1/travel/home` — sets the home city to a bundled-list key, or clears it with `null`. */
export async function PUT(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const parsed = TravelHomePutRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid(TRAVEL_HOME_INVALID_MESSAGE);
  const saved = await saveTravelHome(parsed.data.key);
  if (saved === false) return invalid(TRAVEL_HOME_INVALID_MESSAGE);
  return ok(saved);
}
