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

import { placeLookup, type PlaceKind } from '@b8/contracts/places';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import { tripPlaceDateLabel, type TripDetail, type TripItemPlace } from '@b8/contracts/trips';
import { placeFlag } from '@/lib/places/flag';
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

export interface RouteStop {
  /** 1 to n, in route order, assigned after the collapse. */
  n: number;
  /** The catalog kind, or 'city'. */
  kind: PlaceKind | 'city';
  /** The place's catalog code, or the city's parent code. */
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
  /** The stop's OWN visit day (`YYYY-MM-DD`), or null; never its parent's. */
  visitedOn: string | null;
  /** `tripPlaceDateLabel(visitedOn)` ('14 Mar 2026'), or null with no own date. */
  dateLabel: string | null;
  lat: number;
  lon: number;
  /** Whether the stop is US-kind for the frame rule (routeMap F1): a state, a park, a city in a state, or the country US. */
  usKind: boolean;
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

function dateOf(day: string | null | undefined): { visitedOn: string | null; dateLabel: string | null } {
  return typeof day === 'string' && day !== '' ? { visitedOn: day, dateLabel: tripPlaceDateLabel(day) } : { visitedOn: null, dateLabel: null };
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
    ...dateOf(p.visitedOn),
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
    ...dateOf(c.visitedOn),
    lat: point.lat,
    lon: point.lon,
    usKind: c.parentKind === 'state',
  };
}

/**
 * The item's route stops (S1 to S5), numbered 1..n. Fewer than two means no Route is drawn (`routeShown`). The input is not
 * mutated, and the same input always gives the same output.
 */
export function routeStops(trip: Pick<TripDetail, 'places' | 'cities'>, points: RoutePoints): RouteStop[] {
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
  const stops: RouteStop[] = [];
  let lastKey: string | null = null;
  for (const line of itemPlaceLines(trip)) {
    const cand = byLine.get(line.type === 'place' ? line.place : line.city);
    if (cand === undefined) continue;
    const key = pointKey(cand.lat, cand.lon);
    if (key === lastKey) continue;
    lastKey = key;
    stops.push({ n: stops.length + 1, ...cand });
  }
  return stops;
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
