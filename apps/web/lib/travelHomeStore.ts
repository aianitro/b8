// Travel (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R5, R6, DQ2, DQ9) — the household's ONE home city, where every CAR trip's
// Route starts and ends. The only reader and writer of `travel_settings`.
//
// THE KEY IS ALL THAT IS STORED (DQ2). `home_city_key` is a bundled-list key, the same text `GET /travel/cities/search` hands
// out and a `{ listKey }` city on an item names. The name, the label and the point are derived from the bundled list on EVERY
// read (`cityByKey`), so the home point is, by construction, the point a listed city on an item stores, and the two collapse
// on the Route. A stored key the list no longer holds (a regenerated list) reads as "not set", never as a throw and never as a
// point at (0, 0).
//
// THE BUNDLED LIST ONLY (DQ9). No typed town, no place-name lookup service, no network: a key is accepted only when the list holds it, which is
// the one check a schema cannot make (`TravelHomePutRequestSchema` judges the shape). A refusal is the route's fixed sentence.
//
// HOUSEHOLD DATA. One singleton row, no user column: both people read the same home. It derives from no ledger table, so no
// gift masking applies, and it never touches `fare_settings` (the fare-watch home airports are a different thing, and writing
// one must never move the other).

import db from './db';
import { cityByKey, type BundledCity } from './places/cityList';
import { cityLabel, type CitySearchResult } from '@b8/contracts/travelCities';
import type { TravelHomeResponse } from '@b8/contracts/travelHome';

/** Anything that runs a query: the pool, or a test's client. */
type Queryable = { query: typeof db.query };

/** The stored key, or null when no row exists or the key is NULL ("not set" both ways). */
async function storedKey(q: Queryable): Promise<string | null> {
  const r = await q.query<{ home_city_key: string | null }>('SELECT home_city_key FROM travel_settings WHERE singleton');
  return r.rows[0]?.home_city_key ?? null;
}

/** A bundled city as the search result shape: no coordinates, no population. Null when the list cannot label it. */
function resultOf(c: BundledCity): CitySearchResult | null {
  const label = cityLabel(c);
  return label === null ? null : { key: c.key, name: c.name, parentKind: c.parentKind, code: c.code, label };
}

/**
 * The home city as the page's Route needs it: the bundled record WITH its point, or null when not set or stale. Server only;
 * the point never leaves the server (the route answers `loadTravelHome`, which has none).
 */
export async function loadHomeCity(q: Queryable = db): Promise<BundledCity | null> {
  const key = await storedKey(q);
  if (key === null) return null;
  return cityByKey(key) ?? null;
}

/** `GET /travel/home`: `{ home }`, the search-result shape of the stored city, or `null` when not set or stale. */
export async function loadTravelHome(q: Queryable = db): Promise<TravelHomeResponse> {
  const city = await loadHomeCity(q);
  return { home: city === null ? null : resultOf(city) };
}

/**
 * `PUT /travel/home`: stores the key (or clears it with `null`) and answers the same body as the GET. `false` when the
 * bundled list does not hold the key: nothing is written. The same PUT twice leaves the same row (an upsert of one value).
 */
export async function saveTravelHome(key: string | null, q: Queryable = db): Promise<TravelHomeResponse | false> {
  if (key !== null && cityByKey(key) === undefined) return false;
  await q.query(
    `INSERT INTO travel_settings (singleton, home_city_key) VALUES (TRUE, $1)
     ON CONFLICT (singleton) DO UPDATE SET home_city_key = EXCLUDED.home_city_key`, [key]);
  return loadTravelHome(q);
}
