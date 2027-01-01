// Travel (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md C1, C2) — the points of ONE item's resolved cities, for its Route.
//
// WHY A READ OF ITS OWN. The item detail carries no city coordinates: `TripCitySchema` is a strict object with none, on
// purpose (a client never sees where a typed town was geocoded except through the map response). Widening it would be a
// contract change, so the Route's page reads the points here instead, once per render, and hands them to `routeStops`
// keyed by `cityIdentity`, the identity the detail's cities already have. `tripDetail` and every existing store query are
// untouched.
//
// WHAT IT READS. `trip_places` only: the rows of this trip (a bound parameter), kind `city`, with both coordinates stored.
// No ledger table, so no gift masking applies, and member visibility is already settled by `tripDetail` having returned the
// item at all (the page calls this only after it did). An unresolved city has NULL coordinates and is simply absent; a
// NULL is never turned into 0, and a real 0 is kept (the SQL tests `IS NOT NULL`, the code never tests truthiness).
//
// A FAILED READ IS NOT "NO CITIES". It throws like any query; the page catches it, logs one fixed line and draws no Route,
// because a route drawn from the catalog places alone would silently leave the towns out.

import type { QueryResult, QueryResultRow } from 'pg';
import db from '@/lib/db';
import { cityIdentity, type CityParentKind } from '@b8/contracts/travelCities';
import type { RoutePoint } from './routeStops';

/** Anything that runs a query: the pool, or a test's recording wrapper. */
type Queryable = { query<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<R>> };

export const ROUTE_POINTS_SQL = `SELECT place_name AS name, parent_kind AS "parentKind", place_code AS code, lat, lon
  FROM trip_places
 WHERE trip_id = $1 AND place_kind = 'city' AND lat IS NOT NULL AND lon IS NOT NULL`;

/** The resolved cities' points of item `tripId`, keyed by `cityIdentity`; empty for an item with none or an unknown id. */
export async function loadTripRoutePoints(tripId: number, client: Queryable = db): Promise<Map<string, RoutePoint>> {
  const { rows } = await client.query<{ name: string; parentKind: CityParentKind; code: string; lat: number | string; lon: number | string }>(
    ROUTE_POINTS_SQL, [tripId]);
  const out = new Map<string, RoutePoint>();
  // DOUBLE PRECISION arrives as a JS number from pg; `Number` only guards a driver configured to send text.
  for (const r of rows) out.set(cityIdentity(r), { lat: Number(r.lat), lon: Number(r.lon) });
  return out;
}
