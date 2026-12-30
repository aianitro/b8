// Travel cities (PL4) — the geocode cache: every read and write of `geocode_cache` (plan/tasks/PL4-travel-cities/SPEC.md
// R9). One DEFINITIVE answer per (parent kind, parent code, lower-cased normalised name): `found` with coordinates, or
// `no_match`. A transient failure never reaches this file, so it is never cached.
//
// THE KEY IS THE DATABASE'S `lower()`. `name_key` is computed in SQL from the normalised name (`lower($3)`), never in
// JavaScript, so it is the same lower-casing the `trip_places` unique index uses and "Zqtown" and "ZQTOWN" are one key.
//
// NO HOUSEHOLD DATA. The table holds a town name and a parent, never an item id, a member, an item name, a note or money,
// and it has no foreign key: a cached town outlives every item that used it (R9, PL4-I16, I21).
//
// Read and written on the pool, OUTSIDE any item transaction: the lookup runs before the item's write transaction begins
// (R7), so no row lock is held while a request is in flight. Two saves racing to write one key both succeed: the second
// insert does nothing (`ON CONFLICT DO NOTHING`), and both carry the same answer anyway.

import db from './db';
import type { CachedGeocode, CityParent, GeocodeCache } from './places/geocode';

interface CacheRow {
  outcome: 'found' | 'no_match';
  lat: number | null;
  lon: number | null;
}

/** The cached answer for (parent, name), or null when the town was never answered definitively. */
export async function readGeocodeCache(parent: CityParent, name: string): Promise<CachedGeocode | null> {
  const r = await db.query<CacheRow>(
    `SELECT outcome, lat, lon FROM geocode_cache
      WHERE parent_kind = $1 AND parent_code = $2 AND name_key = lower($3)`,
    [parent.parentKind, parent.code, name]);
  const row = r.rows[0];
  if (row === undefined) return null;
  if (row.outcome === 'found' && row.lat !== null && row.lon !== null) return { outcome: 'found', lat: Number(row.lat), lon: Number(row.lon) };
  return { outcome: 'no_match' };
}

/**
 * Stores a definitive answer. A key the table's CHECK refuses (a name whose lower-case form outgrows 60 characters, which
 * the contract's name rule cannot fully exclude) is simply not cached: the city still saves, and a later save asks again.
 */
export async function writeGeocodeCache(parent: CityParent, name: string, answer: CachedGeocode): Promise<void> {
  try {
    await db.query(
      `INSERT INTO geocode_cache (parent_kind, parent_code, name_key, outcome, lat, lon)
       VALUES ($1, $2, lower($3), $4, $5, $6)
       ON CONFLICT (parent_kind, parent_code, name_key) DO NOTHING`,
      [parent.parentKind, parent.code, name, answer.outcome,
        answer.outcome === 'found' ? answer.lat : null, answer.outcome === 'found' ? answer.lon : null]);
  } catch (err) {
    if ((err as { code?: string })?.code === '23514') return;
    throw err;
  }
}

/** The cache as `lookupUnlistedCities` takes it. */
export const geocodeCache: GeocodeCache = { read: readGeocodeCache, write: writeGeocodeCache };
