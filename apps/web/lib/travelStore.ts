// Travel (TV1a) — the store behind `GET /api/v1/travel/map`: who has visited, and who plans to visit, which place,
// derived from the travel items (plan/tasks/TV1-travel-unify/SPEC.md Q9, owner decision D8). Read only.
//
// WHAT IS READ, AND ONLY THAT. Five things: `household_members` (id and pin colour key), and of `trips` the period
// columns and the two flags, with `trip_places` and `trip_members`. No name, note, line, budget, estimate or amount of an
// item is selected, and no ledger table is named in this file (acceptance #23 greps for them), so the answer cannot carry
// a gift or a figure whatever a future edit does to the derivation: it is never handed one. The answer is the same for
// both people, as places and members are household data.
//
// PLACE DATES (TR1u). Each place and city row's `visited_on` is read as text (`visited_on::text`, never through a node-pg
// Date, which a time zone can move by a day) and handed to the derivation, which uses it for a fact's tooltip `label` only:
// which item a fact comes from, the counts and the fill never read it. The map answer gains no key.
// TR1av: the end of a visit range, `visited_until`, is read the same way (`visited_until::text`) and used for that label only.
//
// CITIES (PL4). A city row is read with its coordinates (the map draws its own pin there) and handed to the derivation
// beside the places; a city row is never in `places`. The map answer is the only place coordinates leave the server.
//
// DERIVED ON EVERY READ, NEVER STORED. Past or upcoming depends on the calendar day, so the map is recomputed from the
// items by the contract's own `deriveTravelMap`, the pure rule both the server and any later page share. "Today" is the
// database's `CURRENT_DATE`, read in the SAME snapshot as the rows (one REPEATABLE READ, READ ONLY transaction), so an
// item edited between two reads cannot be judged against a day it was not read on, and no JS clock is consulted.
//
// AN ERROR IS AN ERROR. A failed read throws and the route answers 500; it never degrades to an empty map or to zero
// counts, which would read as "nobody has been anywhere" (SPEC.md "Null semantics").

import type { PoolClient } from 'pg';
import db from './db';
import { deriveTravelMap, type TravelMapItem, type TravelMapResponse } from '@b8/contracts/travel';
import type { PinColor } from '@b8/contracts/places';
import type { TripPrecision } from '@b8/contracts/trips';
import { itemMapCitiesOf, itemMemberIdsOf, itemPeriodOf, itemPlacesOf, type StoredItemCity, type StoredItemPlace } from './domain/travelItems';

/** Anything that runs a query: the pool's client inside the snapshot, or a test's own client. */
type Queryable = { query: PoolClient['query'] };

interface ItemRow {
  id: number;
  precision: TripPrecision | null;
  start_text: string | null;
  end_text: string | null;
  went: boolean;
  needs_confirm: boolean;
  places: StoredItemPlace[];
  cities: StoredItemCity[];
  member_ids: number[];
}

/**
 * The map from the rows `q` can see, on `q`'s own `CURRENT_DATE`. The caller decides the snapshot (`loadTravelMap` opens
 * one); a test may pass a client inside a transaction it rolls back. Places and members are aggregated per item in
 * scalar subqueries, so an item with several of each is still one row and nothing is counted twice.
 */
export async function travelMapFrom(q: Queryable): Promise<TravelMapResponse> {
  const today = (await q.query<{ d: string }>('SELECT CURRENT_DATE::text AS d')).rows[0].d;
  const members = await q.query<{ id: number; pin_color: PinColor }>(
    'SELECT id, pin_color FROM household_members ORDER BY id');
  const items = await q.query<ItemRow>(`
    SELECT tr.id, tr.precision, tr.start_text, tr.end_text, tr.went, tr.needs_confirm,
           (SELECT COALESCE(json_agg(json_build_object('kind', p.place_kind, 'code', p.place_code, 'name', p.place_name,
                                                       'visitedOn', p.visited_on::text, 'visitedUntil', p.visited_until::text)), '[]'::json)
              FROM trip_places p WHERE p.trip_id = tr.id AND p.place_kind <> 'city') AS places,
           (SELECT COALESCE(json_agg(json_build_object('name', p.place_name, 'parentKind', p.parent_kind, 'code', p.place_code,
                                                       'lat', p.lat, 'lon', p.lon, 'source', p.geo_source,
                                                       'visitedOn', p.visited_on::text, 'visitedUntil', p.visited_until::text)), '[]'::json)
              FROM trip_places p WHERE p.trip_id = tr.id AND p.place_kind = 'city') AS cities,
           (SELECT COALESCE(array_agg(m.member_id), '{}'::int[]) FROM trip_members m WHERE m.trip_id = tr.id) AS member_ids
      FROM trips tr
     WHERE EXISTS (SELECT 1 FROM trip_places p WHERE p.trip_id = tr.id)
       AND EXISTS (SELECT 1 FROM trip_members m WHERE m.trip_id = tr.id)
     ORDER BY tr.id`);
  // An item with no place or no member yields no fact (Q7), so it is not read at all; `deriveTravelMap` would drop it.
  const mapItems: TravelMapItem[] = items.rows.map((r) => {
    const period = itemPeriodOf(r.precision, r.start_text, r.end_text);
    return {
      id: r.id,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      periodLabel: period.periodLabel,
      went: r.went,
      needsConfirm: r.needs_confirm,
      places: itemPlacesOf(r.places),
      cities: itemMapCitiesOf(r.cities),
      memberIds: itemMemberIdsOf(r.member_ids),
    };
  });
  return deriveTravelMap({
    today,
    members: members.rows.map((m) => ({ id: m.id, pinColor: m.pin_color })),
    items: mapItems,
  });
}

/** `GET /travel/map`: the map in one consistent snapshot. */
export async function loadTravelMap(): Promise<TravelMapResponse> {
  const client = await db.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const map = await travelMapFrom(client);
    await client.query('COMMIT');
    return map;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ─── TV1b: the Travel page's map read (added; nothing above changes) ─────────────────────────────────────────────────

/** A household member as the Travel page names them: the id, the display name and the pin colour key. */
export interface TravelMemberName {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

/** The map and the household members' names, read in ONE snapshot so a member can never be on one and not the other. */
export interface TravelPageMap {
  map: TravelMapResponse;
  names: TravelMemberName[];
}

/**
 * The Travel page's read (TV1b SPEC-TV1b.md Q8, Q17): the derived map exactly as `GET /travel/map` answers it, through the
 * same `travelMapFrom`, and beside it the members' display names, which the map answer deliberately does not carry
 * (CONTRACT.md deviation 7). Both in one REPEATABLE READ, READ ONLY snapshot. The names are household data, the same for both
 * people; no ledger table is named here either. A failed read throws: the page says so in a sentence, never zeros.
 */
export async function loadTravelPageMap(): Promise<TravelPageMap> {
  const client = await db.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const map = await travelMapFrom(client);
    const names = await client.query<{ id: number; display_name: string; pin_color: PinColor }>(
      'SELECT id, display_name, pin_color FROM household_members ORDER BY id');
    await client.query('COMMIT');
    return { map, names: names.rows.map((r) => ({ id: r.id, displayName: r.display_name, pinColor: r.pin_color })) };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** The household members' names and pin colours alone, id ascending, for `/travel/[id]` (which draws no map). */
export async function loadTravelMemberNames(): Promise<TravelMemberName[]> {
  const r = await db.query<{ id: number; display_name: string; pin_color: PinColor }>(
    'SELECT id, display_name, pin_color FROM household_members ORDER BY id');
  return r.rows.map((m) => ({ id: m.id, displayName: m.display_name, pinColor: m.pin_color }));
}
