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
}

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
export function routeStops(trip: Pick<TripDetail, 'places' | 'cities'>, points: RoutePoints, flights: readonly RouteFlight[] = []): RouteStop[] {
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
