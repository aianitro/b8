import type { NextRequest } from 'next/server';
import { setCityOnList } from '@/lib/tripsStore';
import { TripCityOnListRequestSchema, type TripCityOnListResponse } from '@b8/contracts/travelCities';
import { bodyOf, callerOf, failure, idFrom, ok } from '../../tripResponses';

// Whether one city of a travel item is named on the /travel list (TR1am, plan/tasks/TR1am-city-list-toggle/SPEC.md R4).
// The eye on a city line of /travel/[id] calls this once per tap.
//
// A SMALL WRITE, NOT THE CITIES LIST. The only other path that can change a city is the whole `cities` list of
// `PATCH /api/v1/trips/[id]`, which resolves every city first (an unresolved one goes to the geocoder) and then deletes and
// re-inserts them all. A tap on an eye must make no network call and must not race a date save on another city, so this
// route changes one cell, `trip_places.on_list` of the one row, and nothing else (`setCityOnList`).
//
// NOT A LEDGER READ. Nothing here touches a transactions row, so the gift lock and gift masking do not apply and the
// registry classes the route `no-transaction-data`. WHO may ask is the boundary's: `callerOf` runs first, as in every trip
// handler, so a handler reached directly refuses exactly what the proxy would (401, and 403 for a read-scope token, since
// this is a write), before the id, the body or a row is read.
//
// EVERY REFUSAL ABOUT THE ITEM IS ONE 404, as on the cover route: a malformed id (`abc`, `0`, `-1`, `1.5`, twenty digits),
// an item that does not exist, an item with no city of that identity, and an identity only a typed place has all answer the
// trips' one NOT_FOUND body, byte for byte. A body that is not exactly `{ parentKind, code, name, onList }` is 400
// INVALID_INPUT with the schema's rule, never the value.

type Ctx = { params: Promise<{ id: string }> };

/**
 * `PATCH /api/v1/trips/[id]/city-list` — body `{ parentKind, code, name, onList }`; sets that city's flag and answers
 * `{ city }` as the item responses carry it, read back from the row (`RETURNING`), never an echo of the body. Setting the
 * value already stored is 200 and changes nothing.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return failure({ ok: false, code: 'NOT_FOUND' });
  const body = await bodyOf(req, TripCityOnListRequestSchema);
  if (!body.ok) return body.response;
  const { parentKind, code, name, onList } = body.value;
  const result = await setCityOnList(id, { parentKind, code, name }, onList);
  if (!result.ok) return failure(result);
  return ok({ city: result.value } satisfies TripCityOnListResponse);
}
