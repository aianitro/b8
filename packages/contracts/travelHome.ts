// The household's home city (TR1aw, plan/tasks/TR1aw-trip-mode/). ONE city, set once on /travel, is where every CAR trip's Route
// starts and ends. The endpoints, stated once (all under /api/v1; the envelope is `apiResponseSchema(...)` from envelope.ts, and
// every schema named "...ResponseSchema" below is the schema of its `data`):
//
//   GET  /travel/home    —                           → TravelHomeResponseSchema   { home: CitySearchResult | null }
//   PUT  /travel/home    TravelHomePutRequestSchema  → TravelHomeResponseSchema   (200; the same shape as the GET)
//
// A read-scope bearer token may call the GET; the PUT refuses it (`INSUFFICIENT_SCOPE`, 403) before the body is read. Both b8 users
// are peers: the home city is household data, identical for both, and derives from no ledger table.
//
// THE HOME IS A BUNDLED-LIST CITY ONLY. The request names a city by its list key (`cityListKey`, travelCities.ts), the same key
// `GET /travel/cities/search` hands out. A town that is not in the bundled list cannot be the home (no typed town, no geocoder
// call, no network). The server stores the KEY and nothing else: the name, label and point are derived from the bundled list on
// every read, so the home point is exactly the point a city created on an item with the same `listKey` stores.
//
// NULL MEANS NOT SET. `{ home: null }` is "no home city": nothing stored, a NULL key, or a stored key the bundled list no longer
// holds. It is never a point at (0, 0). `PUT { key: null }` clears it, and the same PUT twice is idempotent.
//
// COORDINATES NEVER TRAVEL. `home` is a `CitySearchResult` (`key`, `name`, `parentKind`, `code`, `label`): no latitude, no
// longitude, no population. The Route is drawn on the server from the bundled point.
//
// ONE FIXED REFUSAL. A body that is not exactly `{ key: <list key> | null }`, or whose well-formed key the bundled list does not
// hold, is `400 INVALID_INPUT` with `TRAVEL_HOME_INVALID_MESSAGE`, which echoes nothing of the input. Whether the list holds the
// key is the server's check (a schema cannot see the list).
//
// STRICT OBJECTS throughout, the PL4 precedent: an extra key is exactly the key that must be refused.
//
// Layering: `zod` and `./travelCities` only (the list-key schema and the search-result shape are shared, not copied). No `next/*`,
// no `pg`, no `lib/**`, no clock.

import { z } from 'zod';
import { CityListKeySchema, CitySearchResultSchema } from './travelCities';

/** The one sentence a refused `PUT /travel/home` answers with. It never echoes the key or any other input. */
export const TRAVEL_HOME_INVALID_MESSAGE = 'Pick a city from the list.';

/** `GET` and `PUT /travel/home`: the home city as a search result, or `null` when not set. */
export const TravelHomeResponseSchema = z.strictObject({
  home: CitySearchResultSchema.nullable(),
});
export type TravelHomeResponse = z.infer<typeof TravelHomeResponseSchema>;

/** `PUT /travel/home`: exactly `{ key }`, a bundled-city key or `null` to clear. `key` is required: an empty body is refused. */
export const TravelHomePutRequestSchema = z.strictObject({
  key: CityListKeySchema.nullable(),
});
export type TravelHomePutRequest = z.infer<typeof TravelHomePutRequestSchema>;
