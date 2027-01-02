// Travel items (TV1a) — the pure half of a trip that may be undated, may carry places and members, and may carry the
// `went` and `needsConfirm` flags (plan/tasks/TV1-travel-unify/SPEC.md Q5, Q6, Q13, Q14 and amendment A0a). The store
// reads rows and calls these; nothing here touches a database, a clock or a money figure.
//
// UNDATED IS ONE STATE, NOT SIX NULLS THAT HAPPEN TO AGREE. The database stores precision, start and end all NULL or all
// set (`trips_period_all_or_none`), and the payload's six period fields are null together. `itemPeriodOf` is the one
// place that turns the stored triple into those six fields, and it refuses a half-null triple with a RangeError rather
// than guessing which half is right: the CHECK makes that row unstorable, so meeting one means the read is wrong, and a
// wrong read is an error, never an item quietly shown as "Date unknown".
//
// PAST OR UPCOMING is the contract's `tripIsPast` (travel.ts), never a second copy: a pending "Did you go?" is upcoming
// whatever its date; otherwise undated, ended before today, or `went` is past. `today` is always a parameter, and in
// production it is Postgres's `CURRENT_DATE::text`, exactly as `./trips.ts` says for the dated rule.
//
// ORDER INSIDE A TAB (Q6). Dated items keep `sortForTab` byte for byte, because every trip that existed before TV1a is
// dated and its place in the list must not move. Undated items follow EVERY dated one, newest id first ("Date unknown"
// sits at the bottom of Past), whatever their ids: an undated item created before a dated one is still below it. An
// upcoming item is never undated by the rule above, so the undated branch matters for Past only; it is applied to both
// tabs so a list can never put an undated item among dated ones, whichever tab it was filtered into.

import { TRIP_UNDATED_LABEL, compareTripItemPlaces, type TripItemPlace, type TripPrecision, type TripTab } from '@b8/contracts/trips';
import { tripIsPast } from '@b8/contracts/travel';
import { isPlaceInCatalog, type PlaceKind } from '@b8/contracts/places';
import { compareTripCities, compareTripCityVisits, type CityParentKind, type CitySource, type TripCity } from '@b8/contracts/travelCities';
import { periodEndOf, periodLabel, periodStartOf, sortForTab, spansTwoYears, type TripOrderKey } from './trips';

// ─── The period ─────────────────────────────────────────────────────────────────────────────────

/** The six period fields of a payload, plus the label. Null together exactly when the item is undated. */
export type ItemPeriod =
  | {
      precision: TripPrecision; start: string; end: string; periodStart: string; periodEnd: string;
      periodLabel: string; spansTwoYears: boolean;
    }
  | {
      precision: null; start: null; end: null; periodStart: null; periodEnd: null;
      periodLabel: typeof TRIP_UNDATED_LABEL; spansTwoYears: null;
    };

/**
 * The stored triple as payload fields: a dated triple through `./trips.ts`'s own helpers (so a dated item reads exactly
 * as it did before TV1a), an all-null triple as the undated state with `TRIP_UNDATED_LABEL`. A half-null triple throws.
 */
export function itemPeriodOf(precision: TripPrecision | null, start: string | null, end: string | null): ItemPeriod {
  if (precision === null && start === null && end === null) {
    return {
      precision: null, start: null, end: null, periodStart: null, periodEnd: null,
      periodLabel: TRIP_UNDATED_LABEL, spansTwoYears: null,
    };
  }
  if (precision === null || start === null || end === null) {
    throw new RangeError('travelItems: a stored period is half null');
  }
  return {
    precision, start, end,
    periodStart: periodStartOf(precision, start),
    periodEnd: periodEndOf(precision, end),
    periodLabel: periodLabel(precision, start, end),
    spansTwoYears: spansTwoYears(start, end),
  };
}

// ─── The tab ────────────────────────────────────────────────────────────────────────────────────

/** What the tab rule reads of an item: its last day (or null when undated) and its two flags. */
export interface ItemTabInput {
  periodEnd: string | null;
  went: boolean;
  needsConfirm: boolean;
}

/** `past` when the contract's `tripIsPast` says so on `today`, otherwise `upcoming`. */
export function itemTab(item: ItemTabInput, today: string): TripTab {
  return tripIsPast(item, today) ? 'past' : 'upcoming';
}

// ─── The order ──────────────────────────────────────────────────────────────────────────────────

/** What the ordering needs of an item: its id and its first and last day, null together when undated. */
export interface ItemOrderKey {
  id: number;
  periodStart: string | null;
  periodEnd: string | null;
}

const isDated = <T extends ItemOrderKey>(t: T): t is T & TripOrderKey => t.periodStart !== null && t.periodEnd !== null;

/**
 * A copy of `items` in the tab's order (Q6): the dated ones in `sortForTab(tab)` order, unchanged, then the undated ones
 * by id descending.
 */
export function sortItemsForTab<T extends ItemOrderKey>(tab: TripTab, items: readonly T[]): T[] {
  const dated = items.filter(isDated);
  const undated = items.filter((t) => !isDated(t)).sort((a, b) => b.id - a.id);
  return [...sortForTab(tab, dated), ...undated];
}

/**
 * The sheet picker's order: every Upcoming item in Upcoming order, then every Past one in Past order with the undated
 * ones last. The tab is the item's own (`itemTab`), so a `went` item is with Past and a pending one with Upcoming.
 */
export function itemPickerOrder<T extends ItemOrderKey & { tab: TripTab }>(items: readonly T[]): T[] {
  return [
    ...sortItemsForTab('upcoming', items.filter((t) => t.tab === 'upcoming')),
    ...sortItemsForTab('past', items.filter((t) => t.tab === 'past')),
  ];
}

// ─── Places and members as stored ───────────────────────────────────────────────────────────────

/** One `trip_places` row as read: `place_name` NULL means the catalog place itself, never an unknown name. */
export interface StoredItemPlace {
  kind: PlaceKind;
  code: string;
  name: string | null;
  /**
   * TR1u: the place's visit day as `visited_on::text` ('YYYY-MM-DD'), NULL for none. Optional so a reader that does not
   * select it (and the fixtures written before TR1u) still type-check; absent reads as no date, exactly like NULL.
   */
  visitedOn?: string | null;
  /**
   * TR1av: the end of the visit range as `visited_until::text`, NULL for a single day (or no date). Optional for the same
   * reason as `visitedOn`; absent reads as NULL.
   */
  visitedUntil?: string | null;
}

/**
 * The payload's `places` from the stored rows: an orphan (a code no catalog holds any more) is left out, because the
 * contract lists catalog-valid places only and the map ignores orphans too; a catalog place has no `name` key at all;
 * the result is in `compareTripItemPlaces` order, the contract's comparator itself, so the store's order and the
 * response schema's order cannot disagree.
 */
export function itemPlacesOf(rows: readonly StoredItemPlace[]): TripItemPlace[] {
  return rows
    .filter((r) => isPlaceInCatalog(r.kind, r.code))
    // TR1u: every entry carries `visitedOn`, the stored text or null (R3); the date takes no part in the order.
    // TR1av: and `visitedUntil` beside it, by the same rule; the end takes no part in the order either.
    .map((r): TripItemPlace => (r.name === null
      ? { kind: r.kind, code: r.code, visitedOn: r.visitedOn ?? null, visitedUntil: r.visitedUntil ?? null }
      : { kind: r.kind, code: r.code, name: r.name, visitedOn: r.visitedOn ?? null, visitedUntil: r.visitedUntil ?? null }))
    .sort(compareTripItemPlaces);
}

/** The payload's `memberIds`: ascending and distinct, whatever order the rows arrived in. */
export function itemMemberIdsOf(ids: readonly number[]): number[] {
  return [...new Set(ids.map(Number))].sort((a, b) => a - b);
}

// ─── Cities as stored (PL4) ─────────────────────────────────────────────────────────────────────

/**
 * One city row of `trip_places` as read (`place_kind = 'city'`): its name, its parent (the code is the parent's), its
 * coordinates (both NULL for an unresolved city, never 0) and where they came from.
 */
export interface StoredItemCity {
  name: string;
  parentKind: CityParentKind;
  code: string;
  lat: number | null;
  lon: number | null;
  source: CitySource;
  /** TR1u: the city's visit day as `visited_on::text`, NULL for none; optional as on `StoredItemPlace`. */
  visitedOn?: string | null;
  /** TR1av: the end of the city's visit range as `visited_until::text`, NULL for a single day; optional as `visitedOn`. */
  visitedUntil?: string | null;
  /**
   * TR1am: `on_list`, whether the /travel list names the city. The column is NOT NULL DEFAULT true, so every item read carries
   * it; optional here only because the map's read (`travelStore.ts`) does not select it and must not learn it (SPEC.md D2).
   */
  onList?: boolean;
}

/** Whether a parent can hold a city today: in its catalog, and never the United States as a country (a US city needs a state). */
function cityParentInCatalog(c: { parentKind: CityParentKind; code: string }): boolean {
  return !(c.parentKind === 'country' && c.code === 'US') && isPlaceInCatalog(c.parentKind, c.code);
}

/**
 * The payload's `cities` from the stored rows: an orphan parent is left out (as `itemPlacesOf` leaves out an orphan place),
 * the coordinates are dropped (an item response never carries them, SPEC.md R15), and the result is in
 * `compareTripCities` order, the contract's comparator itself, which equals the database's `COLLATE "C"` order. TR1ay: one
 * entry per stored copy; the copies of a repeated city follow one another by start day (`compareTripCityVisits`, which is
 * `compareTripCities` for a city held once).
 */
export function itemCitiesOf(rows: readonly StoredItemCity[]): TripCity[] {
  return rows
    .filter(cityParentInCatalog)
    // TR1am: `onList` is always present in the payload. A row read without the column (none of the item reads) means a
    // city nobody has hidden, which is the column's own default, so it reads true; a stored false is kept as false.
    .map((r): TripCity => ({ name: r.name, parentKind: r.parentKind, code: r.code, source: r.source, visitedOn: r.visitedOn ?? null, visitedUntil: r.visitedUntil ?? null, onList: r.onList !== false }))
    .sort(compareTripCityVisits);
}

/**
 * The map's view of the stored rows: parent, name and coordinates (null together when unresolved), orphans left out. TR1u:
 * and the city's visit day (text or null), which `deriveTravelMap` reads for the fact's tooltip label and nothing else.
 * TR1av: and the end of its visit range (text or null), read for the same label only.
 */
export function itemMapCitiesOf(rows: readonly StoredItemCity[]): { parentKind: CityParentKind; code: string; name: string; lat: number | null; lon: number | null; visitedOn: string | null; visitedUntil: string | null }[] {
  return rows
    .filter(cityParentInCatalog)
    .map((r) => {
      const resolved = r.lat !== null && r.lon !== null;
      return {
        parentKind: r.parentKind, code: r.code, name: r.name, lat: resolved ? Number(r.lat) : null, lon: resolved ? Number(r.lon) : null,
        visitedOn: r.visitedOn ?? null,
        visitedUntil: r.visitedUntil ?? null,
      };
    })
    .sort(compareTripCities);
}
