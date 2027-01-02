// Travel cities (PL4) — a travel item may hold CITIES, each pinned at its own coordinates on the /travel map. This file is the
// contract of the city half of an item: the request and response shapes, the stable key of a bundled city, and the pure
// identity, order and label rules that the server, the page and the map all share. Written to plan/tasks/PL4-travel-cities/
// (SPEC.md R1 to R18, CONTRACT.md). The endpoints, stated once (all under /api/v1; the envelope is `apiResponseSchema(...)`
// from envelope.ts, and every schema named "...ResponseSchema" below is the schema of its `data`):
//
//   GET   /travel/cities/search?q=     CitySearchQuerySchema → CitySearchResponseSchema
//         400 INVALID_INPUT when `q` is not 2 to 60 characters after trimming; 401 without a session or token; a read-scope
//         token is allowed (a GET). Searches the BUNDLED list only and never calls a geocoder.
//   POST  /trips and PATCH /trips/[id]  — paths, envelopes, statuses and error codes are unchanged; the bodies gain an optional
//         `cities` (TripCitiesRequestSchema, see trips.ts) and every item response gains a sibling `cities`
//         (TripCitiesResponseSchema). A geocoder failure is NEVER an error status: the city is saved as `unresolved`.
//
// A CITY IS NOT A CATALOG PLACE. `PlaceKind`, `PLACE_KINDS` and `isPlaceInCatalog` do not know cities and must not: a city lives
// in its own array beside `places`, so every kind-keyed map, pin and fill in the code stays valid. A city is a name INSIDE a
// parent: a catalog country (any country but the United States), a US state or (PL5) a catalog territory. `parentKind` says
// which, because the code spaces collide (Illinois and Israel are both IL, Montserrat and Mississippi are both MS). A US city needs a state; `{ parentKind: 'country', code: 'US' }` is refused.
// Antarctica (PL6) is a territory but NOT a city parent: the bundled data has no town there and the geocoder has no country code for it.
//
// THE SERVER DECIDES COORDINATES. A request carries either `{ listKey }` (a bundled city) or `{ parentKind, code, name }` (a
// typed town); it can never carry `lat`, `lon`, `source` or `cityKey` (strict objects refuse them), so a client cannot put a pin
// anywhere. Coordinates come from the bundled list or from a geocoder answer the server validated, and they never travel in an
// item response (`TripCitySchema` has no coordinate and no key); only `GET /travel/map` carries them (travel.ts).
//
// THE LIST KEY (R3). `c:<ISO2>:<lat x 100>:<lon x 100>` for a city in a country, `s:<STATE>:<lat x 100>:<lon x 100>` for a US
// city, `t:<CODE>:<lat x 100>:<lon x 100>` for a city in a territory (PL5). The two numbers are the latitude and longitude times 100 rounded half away from zero to an integer, sign kept, no
// padding, and negative zero written 0. The key never contains the name. The rounding is done on the decimal text of the number
// (not on a float product), so 1.005 gives 101 and -1.005 gives -101.
//
// NULL MEANS UNKNOWN. An UNRESOLVED city has no coordinates anywhere; none of these shapes ever holds 0 for "unknown".
//
// VISIT DATE (TR1u, plan/tasks/TR1u-place-visit-date/). A city may carry one optional exact day, `visitedOn` (`YYYY-MM-DD`),
// stored beside it. In a request the key is three-state: ABSENT keeps the date the same city already has on the item (and means
// no date for a city that is new on it), `null` clears it, a text sets it. `visitedOn` is NOT a form selector (the union below is
// still exactly one of `{ listKey }` and the typed form) and is NOT part of a city's identity (since TR1ay it does address ONE
// VISIT of a repeated city and is judged by the repeat rule below; the paragraph REPEATED VISITS is the authority where it
// differs from this one). The
// shape rule here is only "a real calendar day, 1900 to 2100"; whether the day lies inside the item's period is trips.ts's
// `tripPlaceDateProblem` and the store's. In a response `visitedOn` is the text or `null` ("no date given"), never "".
//
// VISIT RANGE (TR1av, plan/tasks/TR1av-place-visit-range/). A city may also carry an optional END day, `visitedUntil`
// (`YYYY-MM-DD`), stored beside `visitedOn`; NULL means the visit is a single day. In a request the key is three-state like
// `visitedOn`: ABSENT keeps the stored end of the same city ONLY while the resulting start is unchanged (a stated start that
// differs, or `visitedOn: null`, drops the end), `null` clears it, a text sets it. It shares `PlaceVisitedOnSchema`'s shape rule
// and is NOT part of the identity, order or duplicate rule. The range rules (both ends inside the period, end after the start,
// whole-range clearing on a period edit) are trips.ts's `tripPlaceRangeProblem` and the store's. In a response it is the text
// or `null`, never "".
//
// ON THE LIST (TR1am, plan/tasks/TR1am-city-list-toggle/). A city carries one stored boolean, `onList` (default true): false
// leaves it out of the places text of the item's row on the /travel list and nothing else (map, tooltips, counts, first-time
// detection and the trip page's Places list all ignore it). It is a presentation flag, stored because the owner typed it. In a
// request the key is optional on both city forms: ABSENT keeps the flag the same city (same `cityIdentity`) already has on the
// item and means true for a city new on it; it is NOT part of the identity or the duplicate rule. In a response it is REQUIRED
// and boolean, never null. Only a city can be false (the database refuses it on any other row). The toggle itself is one
// small write, not a list replace:
//   PATCH /trips/[id]/city-list   TripCityOnListRequestSchema → TripCityOnListResponseSchema
//         Body `{ parentKind, code, name, onList }`, all four required. Changes that one row's flag and nothing else. 404 when the
//         item or the city does not exist or the identity names a non-city row; 400 INVALID_INPUT for any other body shape.
//         Never inserts, deletes or calls a geocoder. A read-scope token is refused (a write).
//
// REPEATED VISITS (TR1ay, plan/tasks/TR1ay-repeat-city-visits/, owner decisions D1 to D5). ONE item may hold the SAME city (same
// `cityIdentity`) more than once, each copy being one visit with its own `visitedOn` and optional `visitedUntil`. Cities only:
// `places` keep "once per item". THE REPEAT RULE: a city named more than once needs EVERY copy to state `visitedOn` as text (an
// absent or `null` start is undated, and an undated copy may only be the city's sole copy) and no two copies may share a day.
// A copy's days are `visitedOn` through `visitedUntil`, or the single day `visitedOn` when the end is absent or null; both ends
// are INCLUSIVE, so 14 to 18 Mar and 18 to 20 Mar overlap on the 18th and are refused, while 14 to 18 and 19 to 20 are accepted.
// The pure rule is `cityRepeatProblem`, shared by this file's two array schemas, the store (which also judges cross-form
// repeats after resolving a list key) and the page. In a REQUEST a copy whose `visitedUntil` is absent is judged as a single day
// (the stored end is never looked up by the pure rule). In a RESPONSE the copies of one identity are ADJACENT, ascending by
// `visitedOn`, and agree on `name`, `source` and `onList` (the store writes one name per identity, and the flag is the city's,
// not the visit's); across identities the order is still `compareTripCities`; the cap counts every visit.
// A VISIT IS ADDRESSED by `cityVisitAddress`: the identity plus its start day (unique on an item by the rule); an undated sole
// copy is addressed by the identity alone. Counts, map pins, tooltips and first-time marks treat the repeats as ONE city whose
// EARLIEST visit decides its label (`earliestTripCity`). The city-list toggle below is unchanged: it writes the city's flag on
// every copy and answers the earliest copy.
//
// Layering: `zod`, `./places` and `./placePlans` only (the catalog lookups and the typed-name rule are shared, not copied).
// trips.ts and travel.ts import this file, so it must not import either of them. No `next/*`, no `pg`, no `lib/**`, no clock,
// no locale-aware comparison: every order below is by code point.

import { z } from 'zod';
import { isPlaceInCatalog } from './places';
import { PLACE_PLAN_NAME_MAX, normalizePlanName, parsePlanDate, planPlaceLabel } from './placePlans';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** An item holds at most this many cities; the 51st is `400 INVALID_INPUT`. */
export const TRIP_MAX_CITIES = 50;
/** `GET /travel/cities/search` returns at most this many results. */
export const CITY_SEARCH_MAX_RESULTS = 8;
/** `q` is trimmed and must be this many characters at least, and at most `CITY_SEARCH_QUERY_MAX`. */
export const CITY_SEARCH_QUERY_MIN = 2;
export const CITY_SEARCH_QUERY_MAX = 60;

/** The three kinds of parent a city can sit in (PL5 added territory); also the order cities sort in (country, state, territory). */
export const CITY_PARENT_KINDS = ['country', 'state', 'territory'] as const;
export const CityParentKindSchema = z.enum(CITY_PARENT_KINDS);
export type CityParentKind = z.infer<typeof CityParentKindSchema>;

/** Where a stored city's position came from: the bundled list, a validated geocoder answer, or nowhere (unresolved). */
export const CITY_SOURCES = ['list', 'geocoded', 'unresolved'] as const;
export const CitySourceSchema = z.enum(CITY_SOURCES);
export type CitySource = z.infer<typeof CitySourceSchema>;

/** The shape of a list key; `parseCityListKey` also checks the canonical numbers, the catalog and the ranges. */
export const CITY_LIST_KEY_PATTERN = /^[cst]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$/;

const CITY_NAME_MESSAGE = `must be 1 to ${PLACE_PLAN_NAME_MAX} characters with no control or invisible characters`;

// ─── Pure functions ──────────────────────────────────────────────────────────────────────────

/** The key's leading letter per parent kind: c country, s state, t territory (PL5). */
const KEY_LETTER: Record<CityParentKind, 'c' | 's' | 't'> = { country: 'c', state: 's', territory: 't' };

/** Whether (parentKind, code) is a legal parent of a city: in its catalog, and neither the United States as a country nor Antarctica as a territory. */
function parentIsValid(parentKind: CityParentKind, code: string): boolean {
  if (parentKind === 'country' && code === 'US') return false;
  if (parentKind === 'territory' && code === 'AQ') return false;
  return isPlaceInCatalog(parentKind, code);
}

/**
 * `degrees` times 100, rounded half away from zero, as an integer, from the DECIMAL TEXT of the number so a float product such
 * as 1.005 * 100 = 100.49999999999999 cannot round the wrong way. Negative zero is returned as 0.
 */
function hundredths(degrees: number): number {
  const magnitude = Math.abs(degrees);
  const text = String(magnitude);
  let scaled: number;
  if (text.includes('e')) {
    // Only a tiny magnitude prints in exponent form inside the allowed range; it rounds to 0 either way.
    scaled = Math.round(magnitude * 100);
  } else {
    const [whole = '0', fraction = ''] = text.split('.');
    const padded = `${fraction}000`;
    scaled = Number(whole) * 100 + Number(padded.slice(0, 2));
    if (padded.charAt(2) >= '5') scaled += 1;
  }
  return degrees < 0 && scaled !== 0 ? -scaled : scaled;
}

/**
 * The key of a bundled city: the parent letter (c country, s state), the parent code, latitude x 100 and longitude x 100
 * rounded half away from zero, negative zero written 0. Throws `RangeError` for a non-finite or out-of-range coordinate
 * (latitude beyond 90, longitude beyond 180) and for a parent that is not a legal city parent (a code outside its catalog, or
 * the United States as a country).
 */
export function cityListKey(parentKind: CityParentKind, code: string, lat: number, lon: number): string {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90) throw new RangeError('latitude must be a number from -90 to 90');
  if (!Number.isFinite(lon) || Math.abs(lon) > 180) throw new RangeError('longitude must be a number from -180 to 180');
  if (!parentIsValid(parentKind, code)) throw new RangeError('the parent is not in its catalog');
  return `${KEY_LETTER[parentKind]}:${code}:${hundredths(lat)}:${hundredths(lon)}`;
}

/** The numbers of a canonical key text: an integer with no sign for zero, no leading zero, no `-0`. */
const KEY_PARTS = /^([cst]):([A-Z]{2}):(-?(?:0|[1-9][0-9]{0,4})):(-?(?:0|[1-9][0-9]{0,5}))$/;

/**
 * The parts of a list key, or `null` when `key` is not exactly what `cityListKey` writes: a different shape, `-0`, a leading
 * zero, a parent code outside its catalog, a US country, a latitude beyond 90 or a longitude beyond 180 (in hundredths, 9000
 * and 18000). Never throws.
 */
export function parseCityListKey(
  key: string,
): { parentKind: CityParentKind; code: string; latE2: number; lonE2: number } | null {
  if (typeof key !== 'string') return null;
  const m = KEY_PARTS.exec(key);
  if (m === null) return null;
  const parentKind: CityParentKind = m[1] === 'c' ? 'country' : m[1] === 's' ? 'state' : 'territory';
  const code = m[2] as string;
  const latText = m[3] as string;
  const lonText = m[4] as string;
  if (latText === '-0' || lonText === '-0') return null;
  const latE2 = Number(latText);
  const lonE2 = Number(lonText);
  if (Math.abs(latE2) > 9000 || Math.abs(lonE2) > 18000) return null;
  if (!parentIsValid(parentKind, code)) return null;
  return { parentKind, code, latE2, lonE2 };
}

/**
 * Identity of a city on an item or a map: parent kind, parent code and the normalised name lower-cased, as the database's
 * unique index (parent_kind, place_code, lower(place_name)) and `itemPlaceKey` in trips.ts do. "Zqtown" and "ZQTOWN" in one
 * parent are one city; the same name under the state IL and the country IL are two.
 */
export function cityIdentity(c: { parentKind: CityParentKind; code: string; name: string }): string {
  return `${c.parentKind}\u0000${c.code}\u0000${(normalizePlanName(c.name) ?? c.name).toLowerCase()}`;
}

/** Unicode code point order (UTF-16 order differs for astral characters, and the database does not use it). */
function compareCodePoints(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i) as number;
    const cb = b.codePointAt(j) as number;
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 0xffff ? 2 : 1;
    j += cb > 0xffff ? 2 : 1;
  }
  if (i < a.length) return 1;
  if (j < b.length) return -1;
  return 0;
}

/**
 * The total order of an item's cities: parent kind (country, state), then parent code in byte order, then name in code point
 * order, with NO case-folding. The store's ORDER BY must equal this (`COLLATE "C"`). Two cities that compare 0 have the same
 * name, so they are the same city.
 */
export function compareTripCities(
  a: { parentKind: CityParentKind; code: string; name: string },
  b: { parentKind: CityParentKind; code: string; name: string },
): number {
  const ka = CITY_PARENT_KINDS.indexOf(a.parentKind);
  const kb = CITY_PARENT_KINDS.indexOf(b.parentKind);
  if (ka !== kb) return ka - kb;
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  return compareCodePoints(a.name, b.name);
}

// ─── Repeated visits (TR1ay) ─────────────────────────────────────────────────────────────────

/** The refusal sentences of the repeat rule. Neither names a place or a date; the form and the 400 body use these exact texts. */
export const CITY_REPEAT_UNDATED_MESSAGE = 'A repeated city needs a separate date for every visit.';
export const CITY_REPEAT_OVERLAP_MESSAGE = "Visits to the same city can't overlap.";

/** The day fields of one visit, as a request or a response carries them. Absent and `null` both mean "no start" / "single day". */
export interface CityVisitDays {
  visitedOn?: string | null | undefined;
  visitedUntil?: string | null | undefined;
}

/**
 * The inclusive day range of one visit as `YYYY-MM-DD` text: `visitedOn` through `visitedUntil`, or the single day `visitedOn`
 * when the end is absent or null. `null` for an undated visit. An end that is not strictly after the start is treated as a single
 * day (another rule refuses it; this function never throws and reads no clock). Days compare as text: the width is fixed.
 */
export function cityVisitRange(v: CityVisitDays): { from: string; to: string } | null {
  if (typeof v.visitedOn !== 'string') return null;
  const to = typeof v.visitedUntil === 'string' && v.visitedUntil > v.visitedOn ? v.visitedUntil : v.visitedOn;
  return { from: v.visitedOn, to };
}

/** Whether two DATED visits share a day (inclusive at both ends). `false` when either is undated: that is the other half of the rule. */
export function cityVisitsOverlap(a: CityVisitDays, b: CityVisitDays): boolean {
  const ra = cityVisitRange(a);
  const rb = cityVisitRange(b);
  if (ra === null || rb === null) return false;
  return ra.from <= rb.to && rb.from <= ra.to;
}

/**
 * The repeat rule over a list of visits, each tagged with the identity of the city it belongs to (any string that is equal for
 * one city: `cityIdentity` for a named city, a key of your own for a `{ listKey }` entry). For every identity named at least twice:
 * `'undated'` when any copy has no start day, else `'overlap'` when two copies share a day, else fine. `null` when every identity
 * that repeats is dated and disjoint; an identity named once is never judged. The first problem found is returned, `'undated'`
 * before `'overlap'`. Pure: no order of the input matters.
 */
export function cityRepeatProblem(
  visits: readonly ({ identity: string } & CityVisitDays)[],
): 'undated' | 'overlap' | null {
  const groups = new Map<string, ({ identity: string } & CityVisitDays)[]>();
  for (const v of visits) {
    const held = groups.get(v.identity);
    if (held === undefined) groups.set(v.identity, [v]);
    else held.push(v);
  }
  let overlap = false;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const ranges: { from: string; to: string }[] = [];
    for (const v of group) {
      const r = cityVisitRange(v);
      if (r === null) return 'undated';
      ranges.push(r);
    }
    ranges.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
    let reach = '';
    for (const r of ranges) {
      if (reach !== '' && r.from <= reach) overlap = true;
      if (r.to > reach) reach = r.to;
    }
  }
  return overlap ? 'overlap' : null;
}

/** The message of a repeat-rule problem (`CITY_REPEAT_UNDATED_MESSAGE` or `CITY_REPEAT_OVERLAP_MESSAGE`). */
export function cityRepeatMessage(problem: 'undated' | 'overlap'): string {
  return problem === 'undated' ? CITY_REPEAT_UNDATED_MESSAGE : CITY_REPEAT_OVERLAP_MESSAGE;
}

/**
 * How one visit of a city is addressed on an item (R1): the identity plus the start day, `''` for an undated copy. Unique on an
 * item by the repeat rule. A whole-list write matches a stored visit to an entry by this address.
 */
export function cityVisitAddress(c: { parentKind: CityParentKind; code: string; name: string; visitedOn?: string | null | undefined }): string {
  return `${cityIdentity(c)}\u0000${typeof c.visitedOn === 'string' ? c.visitedOn : ''}`;
}

/**
 * The order of an item's city VISITS: `compareTripCities`, then the start day ascending (an undated visit first; an undated copy
 * has no siblings, so this only breaks ties between copies of one city). Copies of one identity are adjacent in this order only
 * when they carry one name: the store writes one name per identity.
 */
export function compareTripCityVisits(
  a: { parentKind: CityParentKind; code: string; name: string; visitedOn?: string | null | undefined },
  b: { parentKind: CityParentKind; code: string; name: string; visitedOn?: string | null | undefined },
): number {
  const byCity = compareTripCities(a, b);
  if (byCity !== 0) return byCity;
  const sa = typeof a.visitedOn === 'string' ? a.visitedOn : '';
  const sb = typeof b.visitedOn === 'string' ? b.visitedOn : '';
  return sa === sb ? 0 : sa < sb ? -1 : 1;
}

/**
 * The EARLIEST visit of one city among `visits` (all copies of one identity): the smallest `visitedOn`; a dated visit beats an
 * undated one; a tie keeps the first given. `undefined` for an empty list. This is the copy whose label, New mark and reply
 * position stand for the whole city.
 */
export function earliestTripCity<T extends CityVisitDays>(visits: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const v of visits) {
    if (best === undefined) {
      best = v;
      continue;
    }
    const bo = best.visitedOn;
    const vo = v.visitedOn;
    if (typeof vo === 'string' && (typeof bo !== 'string' || vo < bo)) best = v;
  }
  return best;
}

/**
 * 'Zqtown, Illinois': the name, a comma, the parent's catalog name; `null` when the parent is not in the catalog. It reuses
 * `planPlaceLabel`, so a typed place and a city read alike everywhere.
 */
export function cityLabel(c: { name: string; parentKind: CityParentKind; code: string }): string | null {
  return planPlaceLabel({ kind: c.parentKind, code: c.code, name: c.name });
}

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

/** A bundled-city key: the shape, and then every rule of `parseCityListKey`. */
export const CityListKeySchema = z
  .string()
  .regex(CITY_LIST_KEY_PATTERN, 'must be a bundled-city key')
  .refine((k) => parseCityListKey(k) !== null, 'is not a bundled-city key');

/** A typed city name in a request: refused unless `normalizePlanName` accepts it; parsed to the normalised form. */
const CityNameRequestSchema = z
  .string()
  .refine((s) => normalizePlanName(s) !== null, CITY_NAME_MESSAGE)
  .transform((s) => normalizePlanName(s) ?? s);

/**
 * The shape of a place or city visit date: exactly `YYYY-MM-DD`, a real calendar day (leap years honoured), year 1900 to 2100.
 * It is `parsePlanDate`'s strict day rule, not a second parser. Shared by the place and city schemas of trips.ts and this file
 * (it lives here because trips.ts imports this file and not the reverse). The range against a period is NOT checked here.
 */
export const PlaceVisitedOnSchema = z
  .string()
  .refine((s) => parsePlanDate(s)?.precision === 'day', 'must be a real day, YYYY-MM-DD, from 1900 to 2100');

/** `{ listKey }`: a city of the bundled list. Whether the key names a bundled city is the server's check. */
export const TripCityListRequestSchema = z.strictObject({
  listKey: CityListKeySchema,
  // TR1u: absent = keep, null = no date, text = set. Not part of the identity.
  visitedOn: PlaceVisitedOnSchema.nullable().optional(),
  // TR1av: absent = keep the end while the start is unchanged, null = single day, text = set it. Not part of the identity.
  visitedUntil: PlaceVisitedOnSchema.nullable().optional(),
  // TR1am: absent = keep the flag the same city already has (true when new), false = hidden from the /travel list. Not part of the identity.
  onList: z.boolean().optional(),
});

/** The identity fields of a typed city, shared by the typed request and the list-toggle request. */
const CityIdentityShape = {
  parentKind: CityParentKindSchema,
  code: z.string(),
  name: CityNameRequestSchema,
};

/** The parent rule of a typed city, shared (not copied) by the typed request and the list-toggle request. */
function checkCityParent(
  v: { parentKind: CityParentKind; code: string },
  ctx: z.RefinementCtx,
): void {
  if (v.parentKind === 'country' && v.code === 'US') {
    ctx.addIssue({ code: 'custom', message: 'a US city needs a state', path: ['parentKind'] });
  } else if (v.parentKind === 'territory' && v.code === 'AQ') {
    ctx.addIssue({ code: 'custom', message: 'Antarctica is not a city parent', path: ['code'] });
  } else if (!isPlaceInCatalog(v.parentKind, v.code)) {
    ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
  }
}

/**
 * `{ parentKind, code, name }`: a typed town inside a catalog country or US state. The United States is not a country parent
 * (the issue is on `parentKind`: a US city needs a state); a code outside the catalog of its kind is refused on `code`, and so is
 * Antarctica as a territory (PL6: no towns in the data, no geocoder country code). This check is its own, not `parentIsValid`.
 */
export const TripCityTypedRequestSchema = z
  .strictObject({
    ...CityIdentityShape,
    // TR1u: absent = keep, null = no date, text = set. Not part of the identity.
    visitedOn: PlaceVisitedOnSchema.nullable().optional(),
    // TR1av: absent = keep the end while the start is unchanged, null = single day, text = set it. Not part of the identity.
    visitedUntil: PlaceVisitedOnSchema.nullable().optional(),
    // TR1am: absent = keep the flag the same city already has (true when new), false = hidden from the /travel list. Not part of the identity.
    onList: z.boolean().optional(),
  })
  .superRefine(checkCityParent);

/**
 * TR1am: the body of `PATCH /trips/[id]/city-list`. Exactly the identity of a typed city (normalised name, parent in its
 * catalog, a US city needs a state, Antarctica is no parent) plus a REQUIRED `onList`: this write has no "keep" meaning. The
 * name is matched case-insensitively by `cityIdentity`. It never carries a date, a key or a coordinate (strict).
 */
export const TripCityOnListRequestSchema = z
  .strictObject({
    ...CityIdentityShape,
    onList: z.boolean(),
  })
  .superRefine(checkCityParent);
export type TripCityOnListRequest = z.infer<typeof TripCityOnListRequestSchema>;

/** One city in a create or patch body: exactly one of the two forms. Any other key is refused. */
export const TripCityRequestSchema = z.union([TripCityListRequestSchema, TripCityTypedRequestSchema]);
export type TripCityRequest = z.infer<typeof TripCityRequestSchema>;

/**
 * `cities` in a body: at most `TRIP_MAX_CITIES` VISITS (TR1ay: the cap counts every copy), and a city named more than once obeys
 * the repeat rule (`cityRepeatProblem`: every copy states `visitedOn` as text, no two copies share a day). A violation is one
 * issue on this array whose message is `CITY_REPEAT_UNDATED_MESSAGE` or `CITY_REPEAT_OVERLAP_MESSAGE`, echoing no name and no
 * date. A `listKey` has no name until the server resolves it, so this pure rule covers typed forms and two equal keys; the
 * server judges the cross-form repeat after resolution with the same rule and messages. An absent `visitedUntil` is judged as a
 * single day here; the stored end is the store's.
 */
export const TripCitiesRequestSchema = z
  .array(TripCityRequestSchema)
  .max(TRIP_MAX_CITIES)
  .superRefine((cities, ctx) => {
    const problem = cityRepeatProblem(
      cities.map((c) => ({
        identity: 'listKey' in c ? `list\u0000${c.listKey}` : cityIdentity(c),
        visitedOn: c.visitedOn,
        visitedUntil: c.visitedUntil,
      })),
    );
    if (problem !== null) ctx.addIssue({ code: 'custom', message: cityRepeatMessage(problem) });
  });

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

/**
 * One stored city of an item. `name` is already normalised, the parent is in its catalog (and is not the United States as a
 * country), `source` says where its position came from. No coordinates, no key, no population.
 */
export const TripCitySchema = z
  .strictObject({
    name: z.string().min(1),
    parentKind: CityParentKindSchema,
    code: z.string().min(1),
    source: CitySourceSchema,
    // TR1u: the server always sends it (text, or null = no date given); optional here so older fixtures still parse.
    visitedOn: PlaceVisitedOnSchema.nullable().optional(),
    // TR1av: the server always sends it (text, or null = a single day or no date); optional here so older fixtures still parse.
    visitedUntil: PlaceVisitedOnSchema.nullable().optional(),
    // TR1am: REQUIRED boolean, never null or absent: true = named on the /travel list, false = hidden from its places text.
    // Required (unlike visitedOn) so a reply or fixture cannot drop the state and the client lose it.
    onList: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (normalizePlanName(v.name) !== v.name) {
      ctx.addIssue({ code: 'custom', message: CITY_NAME_MESSAGE, path: ['name'] });
    }
    if (!parentIsValid(v.parentKind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type TripCity = z.infer<typeof TripCitySchema>;

/** TR1am: the answer of `PATCH /trips/[id]/city-list`: the one city with its stored flag. */
export const TripCityOnListResponseSchema = z.strictObject({ city: TripCitySchema });
export type TripCityOnListResponse = z.infer<typeof TripCityOnListResponseSchema>;

/**
 * `cities` in a response (TR1ay): one entry per VISIT, at most `TRIP_MAX_CITIES`. Across identities strictly ascending by
 * `compareTripCities`; the copies of one identity are ADJACENT, strictly ascending by `visitedOn`, agree on `name`, `source` and
 * `onList`, and obey the repeat rule (every copy dated, no shared day). A city held once is exactly as before.
 */
export const TripCitiesResponseSchema = z
  .array(TripCitySchema)
  .max(TRIP_MAX_CITIES)
  .superRefine((cities, ctx) => {
    const ORDER = 'must be in the fixed order and distinct';
    const seen = new Set<string>();
    for (let i = 0; i < cities.length; i += 1) {
      const cur = cities[i];
      const prev = i === 0 ? undefined : cities[i - 1];
      if (cur === undefined) continue;
      const id = cityIdentity(cur);
      if (prev !== undefined && cityIdentity(prev) === id) {
        // The next visit of the same city: ascending by start. An undated copy is left to the repeat rule below.
        if (typeof prev.visitedOn === 'string' && typeof cur.visitedOn === 'string' && prev.visitedOn >= cur.visitedOn) {
          ctx.addIssue({ code: 'custom', message: ORDER });
          return;
        }
        if (cur.name !== prev.name || cur.source !== prev.source || cur.onList !== prev.onList) {
          ctx.addIssue({ code: 'custom', message: 'visits to one city must share its name, source and list flag' });
          return;
        }
        continue;
      }
      if ((prev !== undefined && compareTripCities(prev, cur) >= 0) || seen.has(id)) {
        ctx.addIssue({ code: 'custom', message: ORDER });
        return;
      }
      seen.add(id);
    }
    const problem = cityRepeatProblem(
      cities.map((c) => ({ identity: cityIdentity(c), visitedOn: c.visitedOn, visitedUntil: c.visitedUntil })),
    );
    if (problem !== null) ctx.addIssue({ code: 'custom', message: cityRepeatMessage(problem) });
  });

/** `GET /travel/cities/search?q=`: trimmed, 2 to 60 characters. */
export const CitySearchQuerySchema = z.string().trim().min(CITY_SEARCH_QUERY_MIN).max(CITY_SEARCH_QUERY_MAX);

/** One search result: the list key to send back, the name, the parent, and the label to show ('Springfield, Illinois'). */
export const CitySearchResultSchema = z.strictObject({
  key: CityListKeySchema,
  name: z.string().min(1),
  parentKind: CityParentKindSchema,
  code: z.string().min(1),
  label: z.string().min(1),
});
export type CitySearchResult = z.infer<typeof CitySearchResultSchema>;

/** The search answer; no coordinates and no population. No match is `{ cities: [] }`. */
export const CitySearchResponseSchema = z.strictObject({
  cities: z.array(CitySearchResultSchema).max(CITY_SEARCH_MAX_RESULTS),
});
export type CitySearchResponse = z.infer<typeof CitySearchResponseSchema>;
