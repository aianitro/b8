// Travel (TV1a) — the one Travel page's map. A travel item is a `trips` row (see trips.ts for its shape); this file holds
// what is derived FROM items and shared by the server and the page: the Past / Upcoming rule, the place label, and the map
// of which household member has visited or plans to visit which place. The one endpoint, stated once (under /api/v1; the
// envelope is `apiResponseSchema(...)` from envelope.ts, and `TravelMapResponseSchema` is the schema of its `data`):
//
//   GET /travel/map     —     → TravelMapResponseSchema     { members, facts, cityFacts }
//
// It takes no parameter: a query string changes nothing (the page filters by person itself). Errors are the platform's 401
// and, for a read-scope token, nothing extra: a GET is allowed. WHO RECEIVES IT: both b8 users, as peers; places and
// members are household data, identical for both. The answer reads NO ledger row: no charge, no amount, no trip name, no
// note and no member name appears in it (the page already holds names from elsewhere; a pin colour is a palette KEY,
// never a hex).
//
// PAST OR UPCOMING (Q5, amendment A0a). An item is PAST when it is not pending a "Did you go?" answer AND any of: it has
// no date, its period ends before today, it carries the `went` flag. Otherwise it is UPCOMING. Today, the current month
// and the current year are not past. A pending item (`needsConfirm`) is upcoming whatever its date. "Today" is ALWAYS a
// 'YYYY-MM-DD' string the caller read from the database's calendar day; nothing in this file reads a clock.
//
// THE MAP (Q9, D8). For each member and each place (kind country, state or park): VISITED when the place is on at least one
// PAST item that lists the member, PLANNED when it is on at least one UPCOMING item that lists the member. Both can hold at
// once; they are independent facts. A typed place ("Kyoto" inside a country) counts and pins as its PARENT and is never
// counted as a second place. A place whose code is not in the catalog (an orphan) yields no fact and no count. Each fact
// names the item and that item's period label; for a place on several items of the same status the earliest dated item
// wins, an undated item only when no dated one exists, and its `label` is then null (never 0, never "Date unknown").
// COUNTS are the number of distinct catalog places VISITED, per kind; a member with none has 0 in every key (a real count,
// never absent). There is no "first-visit year" any more: the label is the item's own period.
//
// CITIES (PL4, plan/tasks/PL4-travel-cities/SPEC.md R14, stated once). A city (travelCities.ts) is a name inside a catalog
// country or US state. For each member, each city identity (`cityIdentity`) and each status, a RESOLVED city (it has
// coordinates) yields one CITY FACT in `cityFacts`, with its coordinates (latitude first), its item and its period label, by
// the same rules as places: the earliest dated item wins, an undated item only when no dated one exists (label null). It ALSO
// yields its PARENT's regular fact, so the state or country is counted and shaded; that fact carries `pinless: true` when EVERY
// place supporting that (member, kind, code, status) is a resolved city, so the map draws no second pin on the parent, and the
// `pinless` key is ABSENT otherwise (never `false`, so a map without cities is byte-identical to before). An UNRESOLVED city
// yields only its parent's regular fact, not pinless, exactly as a typed place does. A parent code outside the catalog yields
// nothing. `counts.cities` is the number of distinct city identities VISITED, resolved or not, a real 0 when none. A typed
// place ("Kyoto" inside a country, TV1a) is not a city: it is not in `cityFacts` and not in `counts.cities`.
// `GET /travel/map` still takes no parameter; the person filter, the year and the tab are the page's.
//
// PARKS (PL7, plan/tasks/PL7-park-marks-state/SPEC.md R1, R2, R4, R5). A catalog park whose `states` has exactly ONE entry, and
// that entry is a catalog US state, also supports that state on the same item, as a typed place does: the state gets a regular
// fact for every member listed (visited on a past item, planned otherwise), so it is pinned, shaded and counted like a state
// added by hand. That fact is NEVER `pinless`; if the item also lists the state or a city in it the facts merge into one, and a
// park support makes the merged fact non-pinless (a state supported only by resolved cities stays pinless, as in PL4). The
// state's `label` may come from the park's own visit date, by the same earliest-start rule a city's parent follows; the park's
// own fact is unchanged. A park with several states (Yellowstone), with none in the catalog (AS, VI) or outside the catalog
// marks no state, and such input gives a result byte-identical to before. `counts.parks` and `counts.countries` do not change.
//
// TERRITORIES (PL5, plan/tasks/PL5-travel-territories/SPEC.md R2, R13). A territory (placesTerritories.ts) is a catalog place of
// its own kind, `territory`: it yields a regular fact like a country, and `counts.territories` is the number of distinct
// territory codes VISITED, a real 0 when none; it is never part of `counts.countries`. A city whose parent is a territory is
// treated exactly as a city in a country (its parent fact is `pinless` under the same rule, the city counts in `counts.cities`).
// A territory code outside the catalog yields nothing. The US map view ignores territory facts (the page's rule, not this file's).
//
// ORDER. `members` ascend by id. `facts` are ordered by member id, then kind (country, state, park, territory), then code in byte
// order, then status (visited before planned). `cityFacts` are ordered by member id, then `compareTripCities` of (parent kind,
// parent code, name), then status (visited before planned).
//
// PLACE DATES (TR1u). A fact's `label` is the one text both tooltips print. When the chosen item has a visit date on a place
// that supports the fact (the place itself, a typed place with that parent, each city with that parent), `label` is the
// EARLIEST such date through `tripPlaceDateLabel` ('14 Mar 2026'); a city fact uses its own date. With no such date `label` is
// exactly what it was (the item's period label, null for an undated item). No other field, count, order or choice of item
// changes, and a date never turns an Upcoming item's place into a visited one.
//
// PLACE RANGES (TR1av). A place or city may carry an END day (`visitedUntil`). `label` is then built from ONE supporting place:
// the one with the EARLIEST start (on a tie of starts, the one with the LATEST end; a single day ends on its start), formatted
// by `tripPlaceRangeLabel` ('14–18 Mar 2026', '28 Mar – 2 Apr 2026'). A city fact uses its own range. A malformed or
// not-after-the-start end is ignored and the start alone shows, never thrown on. With no range anywhere every label is
// byte-identical to TR1u. `TravelMapFact` and `TravelMapCityFact` are unchanged (`label` is already a nullable string); a range
// never changes a count, a fill, a pin, the chosen item or Past/Upcoming.
//
// REPEATED CITY VISITS (TR1ay). One item may hold the same city more than once, one copy per visit (travelCities.ts, REPEATED
// VISITS). For the map a repeated city is ONE city: one city fact per (member, identity, status), one entry in `counts.cities`,
// one pin and one tooltip line, and its `label` is that of its EARLIEST visit (an undated sole copy keeps today's label). Later
// copies add nothing; a fixture with a repeat gives the same facts, counts, `pinless`, order and chosen item as the same city held
// once at its earliest visit. A parent's `label` already takes the earliest start of every supporting copy, so it is unchanged.
//
// STRICT OBJECTS throughout: an extra key is exactly the key that must be refused.
//
// Layering: `zod`, `./places`, `./placePlans`, `./trips` and `./travelCities` only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { PLACE_KINDS, PinColorSchema, PlaceCountsSchema, PlaceKindSchema, isPlaceInCatalog, placeLookup } from './places';
import type { PinColor, PlaceKind } from './places';
import { planPlaceLabel, tripHasEnded } from './placePlans';
import { tripPlaceRangeLabel, tripUnitProblem } from './trips';
import type { TripItemPlaceKey } from './trips';
import { CityParentKindSchema, cityIdentity, compareTripCities } from './travelCities';
import type { CityParentKind } from './travelCities';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The two facts a map pin can state, in the order facts are sorted. */
export const TRAVEL_FACT_STATUSES = ['visited', 'planned'] as const;
export const TravelFactStatusSchema = z.enum(TRAVEL_FACT_STATUSES);
export type TravelFactStatus = z.infer<typeof TravelFactStatusSchema>;

// ─── Pure rules ──────────────────────────────────────────────────────────────────────────────

/** What the Past / Upcoming rule reads of an item. `periodEnd` is the LAST day of the period ('YYYY-MM-DD') or null. */
export interface TravelPastInput {
  periodEnd: string | null;
  went: boolean;
  needsConfirm: boolean;
}

/**
 * Whether an item is past on `today` ('YYYY-MM-DD', the database's calendar day): `!needsConfirm` and (no date, or the period
 * ended before today, or `went`). The end day itself is NOT past. A malformed `periodEnd` or `today` throws `RangeError`
 * (checked for a dated item).
 */
export function tripIsPast(item: TravelPastInput, today: string): boolean {
  if (item.needsConfirm) return false;
  if (item.periodEnd === null || item.went) return true;
  return tripHasEnded(item.periodEnd, today);
}

/**
 * The label of one place: the catalog name ('Japan'), or 'Kyoto, Japan' for a typed place inside its parent; null when
 * (kind, code) is not in the catalog. It IS `planPlaceLabel`, not a copy, so the plan list and the item list cannot disagree
 * about what a place is called.
 */
export function travelPlaceLabel(place: TripItemPlaceKey): string | null {
  return planPlaceLabel(place);
}

// ─── Map schema ──────────────────────────────────────────────────────────────────────────────

const PositiveIdSchema = z.number().int().positive().max(2147483647);

/** One member as the map holds them: the id, the pin colour KEY and the visited counts. No name, no `userId`. */
export const TravelMapMemberSchema = z.strictObject({
  id: PositiveIdSchema,
  pinColor: PinColorSchema,
  counts: PlaceCountsSchema,
});
export type TravelMapMember = z.infer<typeof TravelMapMemberSchema>;

/** One fact: this member has visited, or plans to visit, this place; `itemId` and `label` say which item and when. */
export const TravelMapFactSchema = z
  .strictObject({
    memberId: PositiveIdSchema,
    kind: PlaceKindSchema,
    code: z.string().min(1),
    status: TravelFactStatusSchema,
    itemId: PositiveIdSchema,
    /** The item's period label; null when the item is undated. */
    label: z.string().min(1).nullable(),
    /**
     * PL4: present (and `true`) only when every place supporting this (member, kind, code, status) is a resolved city, so the
     * map draws no pin of its own for the parent. ABSENT otherwise, never `false` and never `undefined`.
     */
    pinless: z.literal(true).optional(),
  })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type TravelMapFact = z.infer<typeof TravelMapFactSchema>;

/**
 * PL4: one RESOLVED city this member has visited or plans to visit. `lat` and `lon` are decimal degrees, latitude first, never
 * absent (an unresolved city has no city fact). `parentKind` and `code` are the parent's; `label` is the item's period label,
 * null when undated, as on a place fact.
 */
export const TravelMapCityFactSchema = z
  .strictObject({
    memberId: PositiveIdSchema,
    name: z.string().min(1),
    parentKind: CityParentKindSchema,
    code: z.string().min(1),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    status: TravelFactStatusSchema,
    itemId: PositiveIdSchema,
    label: z.string().min(1).nullable(),
  })
  .superRefine((v, ctx) => {
    if ((v.parentKind === 'country' && v.code === 'US') || !isPlaceInCatalog(v.parentKind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type TravelMapCityFact = z.infer<typeof TravelMapCityFactSchema>;

function compareCityFacts(a: TravelMapCityFact, b: TravelMapCityFact): number {
  if (a.memberId !== b.memberId) return a.memberId - b.memberId;
  const byCity = compareTripCities(a, b);
  if (byCity !== 0) return byCity;
  return TRAVEL_FACT_STATUSES.indexOf(a.status) - TRAVEL_FACT_STATUSES.indexOf(b.status);
}

function compareFacts(a: TravelMapFact, b: TravelMapFact): number {
  if (a.memberId !== b.memberId) return a.memberId - b.memberId;
  const ka = PLACE_KINDS.indexOf(a.kind);
  const kb = PLACE_KINDS.indexOf(b.kind);
  if (ka !== kb) return ka - kb;
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  return TRAVEL_FACT_STATUSES.indexOf(a.status) - TRAVEL_FACT_STATUSES.indexOf(b.status);
}

/**
 * `GET /travel/map`: `members` ascending by id, `facts` and `cityFacts` in their fixed orders, every fact's member listed, no
 * fact twice. `cityFacts` is required (an empty array when no member has a resolved city).
 */
export const TravelMapResponseSchema = z
  .strictObject({
    members: z.array(TravelMapMemberSchema),
    facts: z.array(TravelMapFactSchema),
    cityFacts: z.array(TravelMapCityFactSchema),
  })
  .superRefine((v, ctx) => {
    for (let i = 1; i < v.members.length; i += 1) {
      const cur = v.members[i];
      const prev = v.members[i - 1];
      if (cur === undefined || prev === undefined || cur.id <= prev.id) {
        ctx.addIssue({ code: 'custom', message: 'must be ascending by id', path: ['members'] });
        return;
      }
    }
    const known = new Set(v.members.map((m) => m.id));
    for (let i = 0; i < v.facts.length; i += 1) {
      const cur = v.facts[i];
      const prev = i === 0 ? undefined : v.facts[i - 1];
      if (cur === undefined) continue;
      if (!known.has(cur.memberId)) {
        ctx.addIssue({ code: 'custom', message: 'names a member that is not listed', path: ['facts', i, 'memberId'] });
        return;
      }
      if (prev !== undefined && compareFacts(prev, cur) >= 0) {
        ctx.addIssue({ code: 'custom', message: 'must be in the fixed order and distinct', path: ['facts', i] });
        return;
      }
    }
    const seenCities = new Set<string>();
    for (let i = 0; i < v.cityFacts.length; i += 1) {
      const cur = v.cityFacts[i];
      const prev = i === 0 ? undefined : v.cityFacts[i - 1];
      if (cur === undefined) continue;
      if (!known.has(cur.memberId)) {
        ctx.addIssue({ code: 'custom', message: 'names a member that is not listed', path: ['cityFacts', i, 'memberId'] });
        return;
      }
      const identity = `${cur.memberId}\u0000${cityIdentity(cur)}\u0000${cur.status}`;
      if ((prev !== undefined && compareCityFacts(prev, cur) >= 0) || seenCities.has(identity)) {
        ctx.addIssue({ code: 'custom', message: 'must be in the fixed order and distinct', path: ['cityFacts', i] });
        return;
      }
      seenCities.add(identity);
    }
  });
export type TravelMapResponse = z.infer<typeof TravelMapResponseSchema>;

// ─── Derivation ──────────────────────────────────────────────────────────────────────────────

/** What the derivation reads of one item. No name, no note and no money: the map cannot leak what it is never given. */
export interface TravelMapItem {
  id: number;
  /** First day of the period 'YYYY-MM-DD', or null when undated. */
  periodStart: string | null;
  /** Last day of the period 'YYYY-MM-DD', or null when undated. */
  periodEnd: string | null;
  periodLabel: string;
  went: boolean;
  needsConfirm: boolean;
  places: readonly TripItemPlaceKey[];
  /** PL4: the item's cities. `lat` and `lon` are both null (unresolved) or both numbers (resolved), never one of each. */
  cities: readonly TravelMapItemCity[];
  memberIds: readonly number[];
}

/** One city of an item as the derivation reads it: its parent, its name and its coordinates (null together = unresolved). */
export interface TravelMapItemCity {
  parentKind: CityParentKind;
  code: string;
  name: string;
  lat: number | null;
  lon: number | null;
  /** TR1u: the city's own visit day ('YYYY-MM-DD'), or null / absent for none. Read only for a fact's `label`. */
  visitedOn?: string | null | undefined;
  /** TR1av: the end of the city's visit range, or null / absent for a single day. Read only for a fact's `label`. */
  visitedUntil?: string | null | undefined;
}

export interface TravelMapMemberInput {
  id: number;
  pinColor: PinColor;
}

interface Candidate {
  item: TravelMapItem;
}

/** Earlier dated item first; an undated item after every dated one; ties by item id. */
function itemBefore(a: TravelMapItem, b: TravelMapItem): boolean {
  if (a.periodStart !== b.periodStart) {
    if (a.periodStart === null) return false;
    if (b.periodStart === null) return true;
    return a.periodStart < b.periodStart;
  }
  return a.id < b.id;
}

/** A usable place date: a real `YYYY-MM-DD` day (a malformed stored value is ignored, never thrown on or shown). */
function usableDay(d: string | null | undefined): d is string {
  return typeof d === 'string' && tripUnitProblem('day', d) === null;
}

/** TR1av: a usable range end for `start`: a real day strictly after it; anything else (malformed, equal, earlier) is ignored, so the start alone shows. */
function usableRangeEnd(start: string, end: string | null | undefined): string | null {
  return usableDay(end) && end > start ? end : null;
}

/**
 * PL7: the one catalog US state a catalog park lies in, or null. Null for an unknown park, a park with zero or several `states`,
 * and one whose single entry is not a catalog state (AS, VI).
 */
function parkOnlyState(parkCode: string): string | null {
  const park = placeLookup('park', parkCode);
  if (park === undefined || park.states.length !== 1) return null;
  const only = park.states[0];
  return only !== undefined && isPlaceInCatalog('state', only) ? only : null;
}

/**
 * The label of a (kind, code) fact on its chosen item: the earliest visit date among the places that support it, formatted;
 * otherwise the item's period label (null when undated), unchanged from before TR1u.
 */
function factLabel(item: TravelMapItem, kind: PlaceKind, code: string): string | null {
  // TR1av: the supporting place with the EARLIEST start wins; on a tie of starts the one with the LATEST end (a single day ends
  // on its start). The label is that place's own range. Read from one place only, so an end is never taken from another place.
  const chosen: { start: string; end: string | null } = { start: '', end: null };
  const consider = (on: string | null | undefined, until: string | null | undefined): void => {
    if (!usableDay(on)) return;
    const end = usableRangeEnd(on, until);
    // `chosen.start === ''` means nothing is chosen yet (a usable day is never empty).
    if (chosen.start === '' || on < chosen.start || (on === chosen.start && (end ?? on) > (chosen.end ?? chosen.start))) {
      chosen.start = on;
      chosen.end = end;
    }
  };
  for (const p of item.places) {
    if (p.kind === kind && p.code === code) consider(p.visitedOn, p.visitedUntil);
    // PL7: a single-state catalog park in this state supports the state fact, as a city supports its parent.
    else if (kind === 'state' && p.kind === 'park' && parkOnlyState(p.code) === code) consider(p.visitedOn, p.visitedUntil);
  }
  for (const c of item.cities) {
    // A city whose parent is the United States as a country is an orphan in the derivation and supports nothing.
    if (kind === 'country' && code === 'US') break;
    if (c.parentKind === kind && c.code === code) consider(c.visitedOn, c.visitedUntil);
  }
  if (chosen.start !== '') return tripPlaceRangeLabel(chosen.start, chosen.end);
  return item.periodStart === null ? null : item.periodLabel;
}

/**
 * The map of `members` over `items` on `today` ('YYYY-MM-DD'). Pure: the same input gives the same answer, in the fixed
 * order. A member listed on an item but absent from `members` is ignored; an item with places and no member, or members and
 * no place, yields no fact; an orphan code yields no fact and no count.
 */
export function deriveTravelMap(input: {
  today: string;
  members: readonly TravelMapMemberInput[];
  items: readonly TravelMapItem[];
}): TravelMapResponse {
  const members = [...input.members].sort((a, b) => a.id - b.id);
  const memberIds = new Set(members.map((m) => m.id));
  // `plain` stays true as soon as ANY supporting place of the (member, kind, code, status) is not a resolved city: a catalog
  // or typed place, or an unresolved city. Only an all-resolved-city support leaves it false, which is `pinless`.
  const best = new Map<
    string,
    { memberId: number; kind: PlaceKind; code: string; status: TravelFactStatus; plain: boolean } & Candidate
  >();
  const bestCities = new Map<string, { memberId: number; city: TravelMapItemCity & { lat: number; lon: number }; status: TravelFactStatus } & Candidate>();
  const visitedCities = new Map<number, Set<string>>();

  for (const item of input.items) {
    const status: TravelFactStatus = tripIsPast(item, input.today) ? 'visited' : 'planned';
    // A typed place pins and counts as its parent, so it is the same (kind, code) as the parent itself.
    const places = new Map<string, { kind: PlaceKind; code: string; plain: boolean }>();
    for (const p of item.places) {
      if (!isPlaceInCatalog(p.kind, p.code)) continue;
      places.set(`${p.kind}:${p.code}`, { kind: p.kind, code: p.code, plain: true });
    }
    // A city supports its parent too; a resolved one does so without a pin of its own on the parent, an unresolved one as a
    // typed place does. A city whose parent is outside the catalog yields nothing.
    const cities = new Map<string, TravelMapItemCity>();
    for (const c of item.cities) {
      // The United States is not a city parent (a US city needs a state), so such a row is treated as an orphan.
      if (!isPlaceInCatalog(c.parentKind, c.code) || (c.parentKind === 'country' && c.code === 'US')) continue;
      const resolved = c.lat !== null && c.lon !== null;
      const parentKey = `${c.parentKind}:${c.code}`;
      const held = places.get(parentKey);
      if (held === undefined) places.set(parentKey, { kind: c.parentKind, code: c.code, plain: !resolved });
      else if (!resolved) held.plain = true;
      const identity = cityIdentity(c);
      const seen = cities.get(identity);
      // TR1ay: one identity may be stored once per visit. The city is ONE city here, drawn once, counted once, and its label comes
      // from its EARLIEST visit: among copies of equal resolution the one with the earliest usable start day is kept (the first
      // given on a tie or when neither is dated). A resolved copy still wins over an unresolved one, as before (copies of one
      // stored city share coordinates, so this only matters for hand-built input).
      if (
        seen === undefined ||
        (seen.lat === null && resolved) ||
        ((seen.lat === null) === !resolved && usableDay(c.visitedOn) && (!usableDay(seen.visitedOn) || c.visitedOn < seen.visitedOn))
      ) {
        cities.set(identity, c);
      }
    }
    // PL7: a catalog park that lies in exactly one catalog state supports that state as a typed place does (plain, never
    // pinless), merged into the same map so there is one fact per (member, kind, code, status).
    for (const p of item.places) {
      if (p.kind !== 'park' || !isPlaceInCatalog('park', p.code)) continue;
      const state = parkOnlyState(p.code);
      if (state === null) continue;
      const held = places.get(`state:${state}`);
      if (held === undefined) places.set(`state:${state}`, { kind: 'state', code: state, plain: true });
      else held.plain = true;
    }
    for (const memberId of item.memberIds) {
      if (!memberIds.has(memberId)) continue;
      for (const place of places.values()) {
        const key = `${memberId}:${place.kind}:${place.code}:${status}`;
        const held = best.get(key);
        if (held === undefined) {
          best.set(key, { memberId, kind: place.kind, code: place.code, status, plain: place.plain, item });
        } else {
          if (place.plain) held.plain = true;
          if (itemBefore(item, held.item)) held.item = item;
        }
      }
      for (const [identity, city] of cities) {
        if (status === 'visited') {
          const set = visitedCities.get(memberId) ?? new Set<string>();
          set.add(identity);
          visitedCities.set(memberId, set);
        }
        if (city.lat === null || city.lon === null) continue;
        const key = `${memberId}\u0000${identity}\u0000${status}`;
        const held = bestCities.get(key);
        if (held === undefined || itemBefore(item, held.item)) {
          bestCities.set(key, { memberId, city: { ...city, lat: city.lat, lon: city.lon }, status, item });
        }
      }
    }
  }

  const facts: TravelMapFact[] = [...best.values()].map((c) => ({
    memberId: c.memberId,
    kind: c.kind,
    code: c.code,
    status: c.status,
    itemId: c.item.id,
    label: factLabel(c.item, c.kind, c.code),
    // The key is absent, never false, when the parent has a support that draws its own pin.
    ...(c.plain ? {} : { pinless: true as const }),
  }));
  facts.sort(compareFacts);

  const cityFacts: TravelMapCityFact[] = [...bestCities.values()].map((c) => ({
    memberId: c.memberId,
    name: c.city.name,
    parentKind: c.city.parentKind,
    code: c.city.code,
    lat: c.city.lat,
    lon: c.city.lon,
    status: c.status,
    itemId: c.item.id,
    label: usableDay(c.city.visitedOn)
      ? tripPlaceRangeLabel(c.city.visitedOn, usableRangeEnd(c.city.visitedOn, c.city.visitedUntil))
      : c.item.periodStart === null
        ? null
        : c.item.periodLabel,
  }));
  cityFacts.sort(compareCityFacts);

  const outMembers: TravelMapMember[] = members.map((m) => {
    const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: visitedCities.get(m.id)?.size ?? 0 };
    for (const f of facts) {
      if (f.memberId !== m.id || f.status !== 'visited') continue;
      if (f.kind === 'country') counts.countries += 1;
      else if (f.kind === 'state') counts.states += 1;
      else if (f.kind === 'territory') counts.territories += 1;
      else counts.parks += 1;
    }
    return { id: m.id, pinColor: m.pinColor, counts };
  });

  return { members: outMembers, facts, cityFacts };
}
