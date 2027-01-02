// Travel (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md S1 to S7, owner decisions D1 and D2) — the stops of a travel
// item's Route: which of its places and cities are drawn as numbered dots, in which order, and what the legend calls each.
// Pure: the item detail and the points of its resolved cities in, the numbered stops out. No geometry (the projection and
// the outlines are `lib/places/routeMap.ts`, server-only), no React, no request, no clock.
//
// WHERE A POINT COMES FROM. A catalog place's point is its catalog entry (`placeLookup`). A city's point is NOT in the item
// detail (`TripCitySchema` carries no coordinate, and widening it would be a contract change), so the page reads this item's
// resolved cities through `loadTripRoutePoints` (`lib/travel/routePoints.ts`) and hands them in keyed by `cityIdentity`. A
// city missing from that map, or whose point is not a finite latitude and longitude in range, is not a stop: an unknown
// point is never drawn at (0, 0). Zero is a real coordinate, so nothing here tests a coordinate for truthiness.
//
// MOST SPECIFIC (D2, S3). A country, territory or US state is left out when a RESOLVED city of the item lies inside it, so
// "France, Paris, Lyon" draws Paris then Lyon. A city in a US state lies inside that state and inside the country US. Only a
// resolved city suppresses: an unresolved one has no point to stand in for its parent, so the parent stays. A park is never
// left out, and neither a park nor a state place removes the country US (the owner's rule names cities only).
//
// TYPED PLACES ARE NEVER STOPS (S2). A `places` entry with a `name` (PL2a) has no point of its own; it is skipped entirely and
// neither suppresses nor dates anything. Its parent, when it is also on the item as a catalog place, is one stop as usual.
//
// THE ORDER IS THE PLACES BOX'S (D1, S4). The stops are `itemPlaceLines(trip)` restricted to the surviving candidates, so the
// Route and the Places box cannot disagree: dated lines first by their own date, ties and the undated in list order. The
// lines are matched back to their candidates by object identity, not re-sorted here. A city never takes its parent's date.
//
// TWO STOPS IN A ROW AT ONE POINT ARE ONE (S5): the latitude and longitude are compared after rounding a copy to 4 decimals,
// the first stop's label and date are kept, and the numbers are assigned after the collapse. A later return to an earlier
// point is a stop of its own, drawn on the same dot (`routeDots`).
//
// FLIGHTS (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md S1 to S7 as amended, DQ9 to DQ13). An item's flights add their
// airports as stops. The airports arrive RESOLVED (`RouteFlight`: the page looks each code up in the server-only airport
// table and hands in its point, name, city and country, or null for a code the table does not hold), so this file imports
// no airport data and stays a pure function of what it is given. With no flight the derivation is exactly TR1as's, line for
// line, so a flightless item's stops are what they always were.
// - A flight is ONE event of two consecutive stops, origin then destination, keyed (date, id); the dated places and cities
//   are events keyed by their own date in the Places box's order. The two streams are merged by date, a flight BEFORE a
//   place on the same day (DQ9: a place's date is the day it was reached, so the outbound flight precedes it), flights on
//   one day by id. The undated places and cities follow every dated event. A flight's two stops are never split by a place.
// - An airport neither suppresses nor is suppressed by a place (DQ10 and the S2/S3 amendment): CDG beside a France place is
//   its own stop, and an airport one kilometre from a city is a stop of its own; only the S5 collapse (the same point to 4
//   decimals, adjacent) merges stops, of any kinds.
// - A code the table does not hold has no point and contributes no stop (DQ12). A flight with one known endpoint gives that
//   one ordinary airport stop and carries no flight role, so its arcs are drawn as place arcs; with neither it gives nothing.
// - Each stop of a flight carries its role: `flightOut` on the origin, `flightIn` on the destination. A collapsed stop keeps
//   `flightIn` of the FIRST stop merged into it and `flightOut` of the LAST, so A to B then B to C leaves B with both and
//   both arcs stay flight arcs (routeMap D2 reads the roles; an arc is a flight arc only where they meet).
// - The legend calls an airport `CODE · City` (the name when the table has no city) with its country's flag and the
//   flight's date; the svg's accessible name reads the bare code, since its commas separate stops.
//
// THE START AND THE END (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R6 to R9, owner decisions D2 and D3). A typed item's Route
// starts and ends at home: a CAR item at the household's home city (`Home · <name>`, the svg reads `Home`), an AIR item at its
// departure airport (`CODE · City`, exactly an airport stop's label, the svg reads the code). The page resolves the start
// (`RouteStart`) and passes it in; with `start` absent or `null` nothing below runs and the derivation is TR1at's, line for
// line, so an untyped item's stops are byte for byte what they were (R14). A start whose point is not a finite latitude and
// longitude in range is ignored the same way: it is never a point at (0, 0).
// - The start is stop 1 and the end, at the same point, is the last stop, whatever the other stops' dates; neither has a date
//   of its own. Both take part in the S5 collapse like any stop, with two rules of their own (R8): the merged stop keeps the
//   BOOKEND's label (a home that is also a listed city reads `Home · <name>`), and takes the date of the real stop it absorbed;
//   a start takes the absorbed stop's `flightOut`, an end its `flightIn` and no `flightOut`. So an Air start at a first
//   flight's origin reads exactly as that origin does on an untyped item.
// - Air legs (R9): the leg OUT of the start and the leg INTO the end are marked `bookendFlight` when they are drawn as flight
//   arcs, since no real flight's roles describe them. The return leg always is; the outbound leg is, unless the first real stop
//   is an airport (the first flight departs elsewhere: a ground transfer, and no flight is invented). A leg collapsed away
//   takes its mark with it. Car legs are never marked: only a real flight is a flight arc there.
// - Numbers are assigned after the collapse, so "two or more stops" counts the start and the end: a Car item with a home and
//   one place has three stops, one with no place collapses to one and draws no Route (R7).

import { placeLookup, type PlaceKind } from '@b8/contracts/places';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import { tripPlaceDateLabel, tripPlaceRangeLabel, type TripDetail, type TripItemPlace } from '@b8/contracts/trips';
import { compareTripFlights } from '@b8/contracts/tripFlights';
import { countryFlag, placeFlag } from '@/lib/places/flag';
import { cityFlag, itemPlaceLines, shortTownLabel } from './travelPage';

/** A resolved city's point, as `loadTripRoutePoints` reads it. */
export interface RoutePoint {
  lat: number;
  lon: number;
}

/** The points of an item's resolved cities, keyed by `cityIdentity`. */
export type RoutePoints = ReadonlyMap<string, RoutePoint>;

/** What the legend draws in a stop's icon slot: a flag, the park tree, or nothing (a US state). */
export type RouteIcon = { type: 'flag'; flag: string } | { type: 'tree' } | { type: 'none' };

/** An airport as the page resolves it from the server-only table (TR1at): the shape `airportByCode` answers. */
export interface RouteAirport {
  code: string;
  name: string;
  city: string | null;
  /** ISO 3166-1 alpha-2; `US` makes the stop US-kind for the frame rule (F1 as amended). */
  country: string;
  lat: number;
  lon: number;
}

/** One flight for the Route (TR1at): its one-order key and its two airports, each resolved or null (not in the table). */
export interface RouteFlight {
  id: number;
  date: string;
  origin: RouteAirport | null;
  destination: RouteAirport | null;
}

export interface RouteStop {
  /** 1 to n, in route order, assigned after the collapse. */
  n: number;
  /** The catalog kind, 'city', or 'airport' (TR1at). */
  kind: PlaceKind | 'city' | 'airport';
  /** The place's catalog code, the city's parent code, or the airport's IATA code. */
  code: string;
  /** A city's parent kind; null for a catalog place. */
  parentKind: CityParentKind | null;
  /** The legend's name (S7): the catalog name, `<name> NP` for a park, `shortTownLabel` for a city. */
  label: string;
  /**
   * The name the svg's `aria-label` reads: the legend name for a place, the bare town name for a city. The label joins its
   * stops with commas ("1 Zqlyon, 2 Germany"), so a town written "Zqlyon, France" there would read as two stops.
   */
  short: string;
  icon: RouteIcon;
  /** The stop's OWN visit day (`YYYY-MM-DD`), or null; never its parent's. TR1av: the START of a range; the stop sits here. */
  visitedOn: string | null;
  /**
   * TR1av (R7): the end of the stop's own visit range, present ONLY on a stop that has one (a single day, no date and an
   * airport carry no key, so every stop without a range is the object it was before, byte for byte, TRF-S14). Shown only
   * through `dateLabel`; it never orders, splits or moves a stop.
   */
  visitedUntil?: string;
  /** `tripPlaceRangeLabel(visitedOn, visitedUntil)` ('14 Mar 2026', '14–18 Mar 2026'), or null with no own date. */
  dateLabel: string | null;
  lat: number;
  lon: number;
  /**
   * Whether the stop is US-kind for the frame rule (routeMap F1): a state, a park, a city in a state, the country US, or
   * (TR1at) an airport whose ISO country is `US` (a Puerto Rico or Guam airport is not, so it forces the World frame).
   */
  usKind: boolean;
  /** TR1at: the id of the flight whose DESTINATION this stop is; absent on every stop that is not. */
  flightIn?: number;
  /** TR1at: the id of the flight whose ORIGIN this stop is; absent on every stop that is not. */
  flightOut?: number;
  /**
   * TR1aw (R9): on an Air item's start, `'out'` when the leg to the next stop is drawn as a flight arc; on its end, `'in'`
   * when the leg from the previous stop is. Absent on every other stop, on every Car stop and on every untyped stop.
   */
  bookendFlight?: 'out' | 'in';
}

/**
 * TR1aw: where a typed item's Route starts and ends, as the page resolves it. A Car start is the household's home city from
 * the bundled list (its bare name, its parent and its unrounded point); an Air start is the item's departure airport as the
 * server-only table answers it. Absent or `null`: an untyped item, or a typed one whose start is unavailable (DQ7).
 */
export type RouteStart =
  | { mode: 'car'; name: string; parentKind: CityParentKind; code: string; lat: number; lon: number }
  | { mode: 'air'; airport: RouteAirport };

/** One dot of the map: a distinct point and every stop number drawn on it, ascending. */
export interface RouteDot {
  lat: number;
  lon: number;
  numbers: number[];
}

/** A finite latitude and longitude on the globe. `0` is valid; `null`, `undefined` and NaN are not. */
function validPoint(lat: unknown, lon: unknown): boolean {
  return typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/** The identity of a point for the collapse and the dots: both coordinates of a copy rounded to 4 decimals. */
function pointKey(lat: number, lon: number): string {
  const r = (x: number) => Math.round(x * 1e4);
  return `${r(lat) + 0}:${r(lon) + 0}`;
}

type Candidate = Omit<RouteStop, 'n'>;

/** A `YYYY-MM-DD` text with a real month; `tripPlaceRangeLabel` throws on anything else. */
const DAY_TEXT = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;

/**
 * A stop's date fields. TR1av (R7): a range stop is ONE stop at its START (`visitedOn`, the only key `mergeFlights` and the
 * Places box order read); its end only widens the label. An end that is not a day strictly after the start is ignored, as
 * the map's tooltips ignore it, so a malformed stored end can never throw here.
 */
function dateOf(day: string | null | undefined, until?: string | null): { visitedOn: string | null; visitedUntil?: string; dateLabel: string | null } {
  if (typeof day !== 'string' || day === '') return { visitedOn: null, dateLabel: null };
  const end = typeof until === 'string' && DAY_TEXT.test(until) && until > day ? until : null;
  return end === null ? { visitedOn: day, dateLabel: tripPlaceDateLabel(day) } : { visitedOn: day, visitedUntil: end, dateLabel: tripPlaceRangeLabel(day, end) };
}


function placeCandidate(p: TripItemPlace): Candidate | null {
  if (p.name !== undefined) return null;
  const entry = placeLookup(p.kind, p.code);
  if (entry === undefined || !validPoint(entry.lat, entry.lon)) return null;
  const flag = placeFlag(p);
  const label = p.kind === 'park' ? `${entry.name} NP` : entry.name;
  return {
    kind: p.kind,
    code: p.code,
    parentKind: null,
    label,
    short: label,
    icon: p.kind === 'park' ? { type: 'tree' } : flag === null ? { type: 'none' } : { type: 'flag', flag },
    ...dateOf(p.visitedOn, p.visitedUntil),
    lat: entry.lat,
    lon: entry.lon,
    usKind: p.kind === 'state' || p.kind === 'park' || (p.kind === 'country' && p.code === 'US'),
  };
}

function cityCandidate(c: TripCity, points: RoutePoints): Candidate | null {
  const point = points.get(cityIdentity(c));
  if (point === undefined || !validPoint(point.lat, point.lon)) return null;
  const flag = cityFlag(c);
  return {
    kind: 'city',
    code: c.code,
    parentKind: c.parentKind,
    label: shortTownLabel(c),
    short: c.name,
    icon: flag === null ? { type: 'none' } : { type: 'flag', flag },
    ...dateOf(c.visitedOn, c.visitedUntil),
    lat: point.lat,
    lon: point.lon,
    usKind: c.parentKind === 'state',
  };
}

/** TR1at: one endpoint of a flight as a stop (S1 (c)), or null when its code has no point in the table (DQ12). */
function airportCandidate(a: RouteAirport | null, date: string): Candidate | null {
  if (a === null || !validPoint(a.lat, a.lon)) return null;
  const flag = countryFlag(a.country);
  return {
    kind: 'airport',
    code: a.code,
    parentKind: null,
    label: `${a.code} · ${a.city ?? a.name}`,
    short: a.code,
    icon: flag === null ? { type: 'none' } : { type: 'flag', flag },
    ...dateOf(date),
    lat: a.lat,
    lon: a.lon,
    usKind: a.country === 'US',
  };
}

/** TR1aw: the start as a candidate, with no date of its own; null when its point is not valid (the start is then ignored). */
function startCandidate(start: RouteStart): Candidate | null {
  if (start.mode === 'air') {
    const a = start.airport;
    if (!validPoint(a.lat, a.lon)) return null;
    const flag = countryFlag(a.country);
    return {
      kind: 'airport', code: a.code, parentKind: null, label: `${a.code} · ${a.city ?? a.name}`, short: a.code,
      icon: flag === null ? { type: 'none' } : { type: 'flag', flag }, visitedOn: null, dateLabel: null,
      lat: a.lat, lon: a.lon, usKind: a.country === 'US',
    };
  }
  if (!validPoint(start.lat, start.lon)) return null;
  // The legend icon follows the rule of a city with the same parent (`cityFlag`), so a home that absorbs a listed city keeps
  // the icon that city had.
  const flag = cityFlag(start);
  return {
    kind: 'city', code: start.code, parentKind: start.parentKind, label: `Home · ${start.name}`, short: 'Home',
    icon: flag === null ? { type: 'none' } : { type: 'flag', flag }, visitedOn: null, dateLabel: null,
    lat: start.lat, lon: start.lon, usKind: start.parentKind === 'state',
  };
}

/** The fields that name a stop, which a bookend keeps when it absorbs a real stop (R8). */
function bookendIdentity(c: Candidate): Pick<Candidate, 'kind' | 'code' | 'parentKind' | 'label' | 'short' | 'icon' | 'lat' | 'lon' | 'usKind'> {
  return { kind: c.kind, code: c.code, parentKind: c.parentKind, label: c.label, short: c.short, icon: c.icon, lat: c.lat, lon: c.lon, usKind: c.usKind };
}

/** A stop's date fields only, copied so a range key is present exactly when the source has one. */
function dateFields(c: Candidate): Pick<Candidate, 'visitedOn' | 'visitedUntil' | 'dateLabel'> {
  return c.visitedUntil === undefined
    ? { visitedOn: c.visitedOn, dateLabel: c.dateLabel }
    : { visitedOn: c.visitedOn, visitedUntil: c.visitedUntil, dateLabel: c.dateLabel };
}

/**
 * TR1at: a flight's stops, origin then destination. Both known: each carries its role. One known: that one, with no role,
 * so no arc next to it is a flight arc. Neither: nothing.
 */
function flightCandidates(f: RouteFlight): Candidate[] {
  const from = airportCandidate(f.origin, f.date);
  const to = airportCandidate(f.destination, f.date);
  if (from !== null && to !== null) return [{ ...from, flightOut: f.id }, { ...to, flightIn: f.id }];
  return from !== null ? [from] : to !== null ? [to] : [];
}

/** TR1aw (R10): why a typed item's Route does not start at home; drawn by `TripRouteHint`. */
export type RouteHint = 'home' | 'airport' | 'airport-unknown';

/**
 * TR1aw (R10, DQ7, DQ8; Truth table 3): the start of an item's Route, the hint when a typed item's start cannot be drawn, and
 * whether a Car item's home read failed (then the page draws neither a Route nor a hint). `home` is the household's home city
 * as the store reads it with its bundled point: `undefined` for a failed read, `null` for not set (or a stale key). `lookup`
 * resolves an airport code (the page passes the server-only `airportByCode`, a test a fabricated table), so this file still
 * imports no airport data. An untyped item has no start and no hint. An Air item never depends on the home read.
 */
export function routeStartFor(
  trip: { mode: 'air' | 'car' | null; departureAirport: string | null },
  home: { name: string; parentKind: CityParentKind; code: string; lat: number; lon: number } | null | undefined,
  lookup: (code: string) => RouteAirport | null,
): { start: RouteStart | null; hint: RouteHint | null; homeFailed: boolean } {
  if (trip.mode === 'car') {
    if (home === undefined) return { start: null, hint: null, homeFailed: true };
    if (home === null) return { start: null, hint: 'home', homeFailed: false };
    return { start: { mode: 'car', name: home.name, parentKind: home.parentKind, code: home.code, lat: home.lat, lon: home.lon }, hint: null, homeFailed: false };
  }
  if (trip.mode === 'air') {
    if (trip.departureAirport === null) return { start: null, hint: 'airport', homeFailed: false };
    const airport = lookup(trip.departureAirport);
    if (airport === null) return { start: null, hint: 'airport-unknown', homeFailed: false };
    return { start: { mode: 'air', airport }, hint: null, homeFailed: false };
  }
  return { start: null, hint: null, homeFailed: false };
}

/**
 * TR1at: resolves a flight list (as the store answers it) for the Route with the given airport lookup; the page passes the
 * server-only `airportByCode`, a test a fabricated table. An unknown code becomes null, never a point.
 */
export function routeFlightsOf(
  flights: readonly { id: number; date: string; origin: string; destination: string }[],
  lookup: (code: string) => RouteAirport | null,
): RouteFlight[] {
  return flights.map((f) => ({ id: f.id, date: f.date, origin: lookup(f.origin), destination: lookup(f.destination) }));
}

/**
 * The item's route stops (S1 to S5, amended by TR1at for flights), numbered 1..n. Fewer than two means no Route is drawn
 * (`routeShown`). The input is not mutated, and the same input always gives the same output.
 */
export function routeStops(
  trip: Pick<TripDetail, 'places' | 'cities'>,
  points: RoutePoints,
  flights: readonly RouteFlight[] = [],
  start?: RouteStart | null,
): RouteStop[] {
  const byLine = new Map<object, Candidate>();
  // The places a resolved city lies inside, as `kind:code` (S3).
  const inside = new Set<string>();
  for (const c of trip.cities) {
    const cand = cityCandidate(c, points);
    if (cand === null) continue;
    byLine.set(c, cand);
    inside.add(`${c.parentKind}:${c.code}`);
    if (c.parentKind === 'state') inside.add('country:US');
  }
  for (const p of trip.places) {
    const cand = placeCandidate(p);
    if (cand === null) continue;
    if (p.kind !== 'park' && inside.has(`${p.kind}:${p.code}`)) continue;
    byLine.set(p, cand);
  }
  const placed: Candidate[] = [];
  for (const line of itemPlaceLines(trip)) {
    const cand = byLine.get(line.type === 'place' ? line.place : line.city);
    if (cand !== undefined) placed.push(cand);
  }
  // With no flight the order is the Places box's, exactly as before TR1at.
  const ordered = flights.length === 0 ? placed : mergeFlights(placed, flights);
  // TR1aw: a usable start wraps the stops; otherwise (untyped, or unavailable) the TR1at derivation below runs untouched.
  const first = start === undefined || start === null ? null : startCandidate(start);
  if (first !== null && start) return withBookends(first, start.mode, ordered);
  const stops: RouteStop[] = [];
  let lastKey: string | null = null;
  for (const cand of ordered) {
    const key = pointKey(cand.lat, cand.lon);
    if (key === lastKey) {
      // S5 across kinds (TR1at): the first stop's label and date stay; `flightOut` becomes the merged stop's own, or none.
      const last = stops[stops.length - 1];
      if (cand.flightOut !== undefined) last.flightOut = cand.flightOut;
      else delete last.flightOut;
      continue;
    }
    lastKey = key;
    stops.push({ n: stops.length + 1, ...cand });
  }
  return stops;
}

/**
 * TR1aw R7 to R9: `[start, ...ordered, end]` collapsed and numbered. The S5 collapse is TR1at's, with the two bookend rules of
 * R8 where the start or the end takes part in it; `bookendFlight` marks the Air legs that R9 draws as flights.
 */
function withBookends(first: Candidate, mode: RouteStart['mode'], ordered: readonly Candidate[]): RouteStop[] {
  const air = mode === 'air';
  const head: Candidate = air && (ordered.length === 0 || ordered[0].kind !== 'airport') ? { ...first, bookendFlight: 'out' } : { ...first };
  const stops: RouteStop[] = [{ n: 1, ...head }];
  let lastKey = pointKey(first.lat, first.lon);
  // Whether the start has absorbed a real stop yet: only the first one absorbed gives it a date (S5: the first date stays).
  let startAbsorbed = false;
  for (const cand of ordered) {
    const key = pointKey(cand.lat, cand.lon);
    const last = stops[stops.length - 1];
    if (key === lastKey) {
      if (stops.length === 1) {
        // The start absorbs a real stop: the bookend's name, the real stop's date, and the outbound leg is gone.
        if (!startAbsorbed) Object.assign(last, dateFields(cand));
        startAbsorbed = true;
        delete last.bookendFlight;
      }
      if (cand.flightOut !== undefined) last.flightOut = cand.flightOut;
      else delete last.flightOut;
      continue;
    }
    lastKey = key;
    stops.push({ n: stops.length + 1, ...cand });
  }
  const end: Candidate = air ? { ...first, bookendFlight: 'in' } : { ...first };
  const last = stops[stops.length - 1];
  if (pointKey(end.lat, end.lon) === lastKey) {
    // The end absorbs the last stop: the bookend's name; that stop's date and `flightIn`; no `flightOut`, no leg mark.
    Object.assign(last, bookendIdentity(end));
    delete last.flightOut;
    delete last.bookendFlight;
    return stops;
  }
  stops.push({ n: stops.length + 1, ...end });
  return stops;
}

/**
 * TR1at S4 as amended: the place candidates (already in the Places box's order, dated first by their own date) merged with
 * the flights by date, a flight first on an equal date (DQ9), flights among themselves by (date, id); then the undated
 * places. A flight's two stops enter together, so no place can fall between them.
 */
function mergeFlights(placed: readonly Candidate[], flights: readonly RouteFlight[]): Candidate[] {
  const dated = placed.filter((c) => c.visitedOn !== null);
  const undated = placed.filter((c) => c.visitedOn === null);
  const sorted = [...flights].sort(compareTripFlights);
  const out: Candidate[] = [];
  let p = 0;
  for (const f of sorted) {
    while (p < dated.length && (dated[p].visitedOn as string) < f.date) out.push(dated[p++]);
    out.push(...flightCandidates(f));
  }
  while (p < dated.length) out.push(dated[p++]);
  out.push(...undated);
  return out;
}

/** Whether the Route section is drawn (S6): two or more stops after the collapse. */
export function routeShown(stops: readonly RouteStop[]): boolean {
  return stops.length >= 2;
}

/**
 * One dot per distinct point (D1), in the order each point is first reached, carrying every stop number drawn on it. A
 * point reached again later (A, B, A) is one dot numbered 1 and 3, never two dots on top of each other.
 */
export function routeDots(stops: readonly RouteStop[]): RouteDot[] {
  const dots: RouteDot[] = [];
  const byKey = new Map<string, RouteDot>();
  for (const s of stops) {
    const key = pointKey(s.lat, s.lon);
    const hit = byKey.get(key);
    if (hit !== undefined) { hit.numbers.push(s.n); continue; }
    const dot: RouteDot = { lat: s.lat, lon: s.lon, numbers: [s.n] };
    byKey.set(key, dot);
    dots.push(dot);
  }
  return dots;
}

/** The svg's accessible name (D5): `Route: 1 <name>, 2 <name>, …`, no flags or dates. */
export function routeAriaLabel(stops: readonly RouteStop[]): string {
  return `Route: ${stops.map((s) => `${s.n} ${s.short}`).join(', ')}`;
}
