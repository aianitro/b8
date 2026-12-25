import type { NextRequest } from 'next/server';
import { loadFareSettings, saveHomeAirports } from '@/lib/fareWatchStore';
import { fareServerFacts } from '@/lib/fareWatch';
import { FareSettingsRequestSchema } from '@b8/contracts/fares';
import { callerOf, invalid, ok } from '../../places/placesResponses';

// Fare watching (FW1) — the household's home airports, and what the page needs to know about the
// server's side of the feature: whether a source key is set (`configured`, a boolean; the key itself is
// never in any answer), this database month, the searches already counted for it and the honoured cap.
//
// THE PLACES RESPONSES, REUSED. The caller check, the envelope and the one 404 body are the places
// routes' (`placesResponses.ts`): the home airports are household data like the plans they serve, and
// both people are peers. The caller is resolved first, so a read-scope token may GET and is refused
// (403) on the PUT before the body is read.
//
// A REFUSED BODY ECHOES NOTHING. The request schema's own messages can name an unexpected key, which is
// input, so every refusal answers the one fixed sentence below instead of the schema's issue.

const INVALID_BODY = 'The home airports are not valid. Give one to six different three-letter airport codes.';

/** `GET /api/v1/fares/settings` — the stored home airports (empty when none), `configured`, month, used and cap. */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadFareSettings(fareServerFacts()));
}

/** `PUT /api/v1/fares/settings` — replaces the home airports (one to six, trimmed, upper-cased, distinct). */
export async function PUT(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const parsed = FareSettingsRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid(INVALID_BODY);
  return ok(await saveHomeAirports(parsed.data.homeAirports, fareServerFacts()));
}
