// TR1as — the Route's one extra read against a real database (plan/tasks/TR1as-trip-route-map/SPEC.md C1, TRI-1 to TRI-6):
// `loadTripRoutePoints` returns the points of ONE item's resolved cities, keyed by `cityIdentity`, as JS numbers, and
// nothing else. The suite runs on a scratch database (the integration config's guard refuses the real name).
//
// IT TOUCHES ONLY ITS OWN ROWS. Other travel suites may run on the same database, so nothing here deletes by table: each
// case makes its own `ZQRM …` items and `afterAll` removes exactly those ids (their `trip_places` rows go with them by the
// foreign key's cascade).
//
// EVERYTHING IS FABRICATED: items `ZQRM …`, towns `Zq…`, coordinates picked for the fixture.

import { afterAll, describe, expect, it } from 'vitest';
import db from '@/lib/db';
import { cityIdentity } from '@b8/contracts/travelCities';
import { loadTripRoutePoints, ROUTE_POINTS_SQL } from '@/lib/travel/routePoints';

const made: number[] = [];

async function trip(name: string): Promise<number> {
  const id = (await db.query<{ id: number }>('INSERT INTO trips (name) VALUES ($1) RETURNING id', [name])).rows[0].id;
  made.push(id);
  return id;
}

/** A city row: resolved (geocoded) with a point, unresolved with none. */
async function city(tripId: number, name: string, parentKind: 'country' | 'state', code: string, point: [number, number] | null): Promise<void> {
  await db.query(
    `INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source)
     VALUES ($1, 'city', $2, $3, $4, $5, $6, $7)`,
    [tripId, code, name, parentKind, point?.[0] ?? null, point?.[1] ?? null, point === null ? 'unresolved' : 'geocoded']);
}

afterAll(async () => {
  if (made.length > 0) await db.query('DELETE FROM trips WHERE id = ANY($1)', [made]);
});

describe('loadTripRoutePoints', () => {
  it('TRI-1 returns the resolved cities of one trip keyed by city identity, as JS numbers', async () => {
    const id = await trip('ZQRM One');
    await city(id, 'Zqlyon', 'country', 'FR', [45.76, 4.84]);
    await city(id, 'Zqchi', 'state', 'IL', [41.88, -87.63]);
    await db.query("INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'FR')", [id]);
    const points = await loadTripRoutePoints(id);
    expect([...points.keys()].sort()).toEqual([
      cityIdentity({ name: 'Zqchi', parentKind: 'state', code: 'IL' }),
      cityIdentity({ name: 'Zqlyon', parentKind: 'country', code: 'FR' }),
    ].sort());
    const lyon = points.get(cityIdentity({ name: 'Zqlyon', parentKind: 'country', code: 'FR' }));
    expect(lyon).toEqual({ lat: 45.76, lon: 4.84 });
    expect(typeof lyon?.lat).toBe('number');
  });

  it('TRI-2 an unresolved city is absent, not (0, 0)', async () => {
    const id = await trip('ZQRM Two');
    await city(id, 'Zqghost', 'country', 'DE', null);
    await city(id, 'Zqreal', 'country', 'DE', [52.52, 13.4]);
    const points = await loadTripRoutePoints(id);
    expect(points.has(cityIdentity({ name: 'Zqghost', parentKind: 'country', code: 'DE' }))).toBe(false);
    expect(points.size).toBe(1);
    expect([...points.values()].some((p) => p.lat === 0 && p.lon === 0)).toBe(false);
  });

  it("TRI-3 another trip's resolved city is absent", async () => {
    const mine = await trip('ZQRM Three');
    const other = await trip('ZQRM Three other');
    await city(mine, 'Zqmine', 'country', 'IT', [41.9, 12.5]);
    await city(other, 'Zqother', 'country', 'IT', [45.46, 9.19]);
    const points = await loadTripRoutePoints(mine);
    expect([...points.keys()]).toEqual([cityIdentity({ name: 'Zqmine', parentKind: 'country', code: 'IT' })]);
  });

  it('TRI-4 a city at latitude 0 and longitude 0 is returned as 0 and 0', async () => {
    const id = await trip('ZQRM Four');
    await city(id, 'Zqnull', 'country', 'GH', [0, 0]);
    const points = await loadTripRoutePoints(id);
    expect(points.get(cityIdentity({ name: 'Zqnull', parentKind: 'country', code: 'GH' }))).toEqual({ lat: 0, lon: 0 });
  });

  it('TRI-5 a trip with no cities and an unknown trip id both give an empty result, not an error', async () => {
    const id = await trip('ZQRM Five');
    await db.query("INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'JP')", [id]);
    expect((await loadTripRoutePoints(id)).size).toBe(0);
    const unknown = (await db.query<{ id: number }>('SELECT COALESCE(MAX(id), 0) + 1000 AS id FROM trips')).rows[0].id;
    expect((await loadTripRoutePoints(unknown)).size).toBe(0);
  });

  it('TRI-6 reads trip_places only, with the trip id bound as a parameter', async () => {
    const id = await trip('ZQRM Six');
    await city(id, 'Zqsix', 'country', 'PT', [38.72, -9.14]);
    const seen: { text: string; values: unknown[] | undefined }[] = [];
    const recording = {
      query: (text: string, values?: unknown[]) => { seen.push({ text, values }); return db.query(text, values); },
    };
    const points = await loadTripRoutePoints(id, recording as Parameters<typeof loadTripRoutePoints>[1]);
    expect(points.size).toBe(1);
    expect(seen).toHaveLength(1);
    expect(seen[0].text).toBe(ROUTE_POINTS_SQL);
    expect(seen[0].values).toEqual([id]);
    expect(seen[0].text.replace('$1', '')).not.toMatch(/\d/);
    const tables = [...seen[0].text.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1]);
    expect(tables).toEqual(['trip_places']);
    expect(seen[0].text).not.toMatch(/\btransactions\b|\baccounts\b|\bgift/i);
  });
});
