// Places (PL1) — where the pins go. Pure: the visits in, the pin rows out.
//
// A PIN IS A FIXED SIZE ON SCREEN, NOT ON THE MAP (owner option C, A6). The outlines scale with the
// map's width, which runs from about 960 px at 1440 to about 350 px on a phone; a pin drawn in map
// units would be large on one and a speck on the other. So a pin is an HTML element laid over the
// map: its row is placed at the place's anchor as a PERCENTAGE of the map box (map units, unrounded
// here; the component rounds once, at render), and the pins inside the row are `PIN_PX` CSS pixels
// across, `PIN_STEP_PX` apart, the same at every width.
//
// ONE ROW PER PLACE, ORDERED BY MEMBER ID (SPEC.md S8). When k members visited a place, their k pins
// sit in one horizontal row centred on the place's anchor, left to right by member id ascending, one
// step apart where a step is a pin's width plus a gap, so no two pins of one place overlap. The order
// is the id's, never the name's or the order the visits arrived in, so two renders of one state
// cannot disagree. Rows of neighbouring small places may crowd each other; each place's own pins stay
// together in their row.
//
// THE ROW STAYS ON THE MAP. A row at a far-east or far-west place (Fiji, Samoa, Kiribati) would run
// past the edge of the drawing; the component keeps its centre at least half a row from each edge
// with a CSS `clamp()`, so the row moves inward whole, keeping its order and its spacing.
//
// WHICH PLACES A VIEW DRAWS. The world view draws country pins and (PL5) territory pins, a territory's
// row keyed `territory-<code>` with the country's circle, so Montserrat's row never meets Mississippi's
// `state-MS`; the US view draws no territory, the five US territories included. The US view draws state pins
// (circles) and park pins (squares). A park whose primary state is not one of the 50 states and DC
// (American Samoa, the Virgin Islands) gets no pin there, and is named by the note under the map
// instead (S9); the Albers USA projection would also put such a point on no part of the map.

import {
  PLACE_KINDS, PLACE_PARK_COUNT, PLACE_STATE_COUNT, PLACE_COUNTRY_COUNT, PLACE_TERRITORY_COUNT, placeLookup,
  type PlaceKind, type PlaceMember, type PlaceVisit,
} from '@b8/contracts/places';
import { PLACE_PARKS } from '@b8/contracts/placesCatalog';
import type { PlaceMapGeometry } from './geometry';
import type { PinTip } from './pinTips';
import { projectUs, projectWorld } from './projection';

/** A pin's width on screen, CSS pixels, at every map width (a white ring is drawn round it). */
export const PIN_PX = 16;
/** The fill of a park tree nobody shown has been to or planned: Tailwind gray-400, muted on land grey and white. */
export const OPEN_PARK_FILL = '#9ca3af';
/** Centre-to-centre distance of two pins in one row: the pin and a 6 px gap (the rings take 4 of it). */
export const PIN_STEP_PX = 22;

export type PinShape = 'circle' | 'square';

/** One place's pins: its anchor in map units and its members, left to right. */
export interface PinRow {
  kind: PlaceKind;
  code: string;
  shape: PinShape;
  /** The place's own projected point, in map units. */
  anchorX: number;
  anchorY: number;
  /** Member ids by id ascending, each with its horizontal offset from the anchor in CSS pixels. */
  pins: { memberId: number; offset: number }[];
}

/**
 * The horizontal offsets of a row of pins at one place: one per member, ordered by member id
 * ascending whatever order the ids arrive in, `step` apart, centred so they sum to zero.
 */
export function pinOffsets(memberIds: readonly number[], step: number): { memberId: number; offset: number }[] {
  const ids = [...memberIds].sort((a, b) => a - b);
  const mid = (ids.length - 1) / 2;
  return ids.map((memberId, i) => ({ memberId, offset: (i - mid) * step }));
}

/** Whether a park is drawn on the US map: its primary state is one of the 50 states or DC. */
export function parkOnUsMap(code: string): boolean {
  const park = placeLookup('park', code);
  return !!park && placeLookup('state', park.states[0]) !== undefined;
}

/** The anchor of a place in a view, or `null` when that view does not draw it. */
export function anchorOf(geo: PlaceMapGeometry, kind: PlaceKind, code: string): [number, number] | null {
  if (geo.view === 'world') {
    if (kind !== 'country' && kind !== 'territory') return null;
    const c = kind === 'country' ? placeLookup('country', code) : placeLookup('territory', code);
    return c ? projectWorld(geo.projection, c.lat, c.lon) : null;
  }
  if (kind === 'country' || kind === 'territory') return null;
  if (kind === 'park' && !parkOnUsMap(code)) return null;
  const p = kind === 'state' ? placeLookup('state', code) : placeLookup('park', code);
  return p ? projectUs(geo.projection, p.lat, p.lon) : null;
}

/**
 * Every pin row of a view for the visits given: one row per place the view draws, its members in id
 * order. The output is ordered by kind (country, state, park, territory), then code.
 */
export function layoutPins(geo: PlaceMapGeometry, visits: readonly PlaceVisit[]): PinRow[] {
  const byPlace = new Map<string, { kind: PlaceKind; code: string; ids: number[] }>();
  for (const v of visits) {
    const key = `${v.kind} ${v.code}`;
    const place = byPlace.get(key) ?? { kind: v.kind, code: v.code, ids: [] };
    if (!place.ids.includes(v.memberId)) place.ids.push(v.memberId);
    byPlace.set(key, place);
  }
  const places = [...byPlace.values()].sort((a, b) =>
    PLACE_KINDS.indexOf(a.kind) - PLACE_KINDS.indexOf(b.kind) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const rows: PinRow[] = [];
  for (const place of places) {
    const anchor = anchorOf(geo, place.kind, place.code);
    if (!anchor) continue;
    rows.push({
      kind: place.kind, code: place.code, shape: place.kind === 'park' ? 'square' : 'circle',
      anchorX: anchor[0], anchorY: anchor[1], pins: pinOffsets(place.ids, PIN_STEP_PX),
    });
  }
  return rows;
}

/**
 * Where a row sits over the map, as CSS: the anchor as a percentage of the map box, the left edge
 * clamped so the whole row stays inside the box (see the header). Two decimals, once, here.
 */
export function rowPosition(geo: PlaceMapGeometry, row: Pick<PinRow, 'anchorX' | 'anchorY'> & { pins: readonly unknown[] }): { left: string; top: string } {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const half = ((row.pins.length - 1) * PIN_STEP_PX + PIN_PX) / 2 + 2;
  return {
    left: `clamp(${half}px, ${r2((row.anchorX / geo.width) * 100)}%, calc(100% - ${half}px))`,
    top: `clamp(${PIN_PX / 2 + 2}px, ${r2((row.anchorY / geo.height) * 100)}%, calc(100% - ${PIN_PX / 2 + 2}px))`,
  };
}

/**
 * The national parks the US map draws that no shown pin row covers (owner 2026-12-29: show the parks nobody has
 * been to yet). `rows` are the pin rows the map draws (visited or planned by whoever the map shows) and `known` the
 * member ids it can colour, so a focused map lists the parks that member has neither been to nor planned. Catalog
 * order; the World view draws none.
 */
export function openParks(
  geo: PlaceMapGeometry, rows: readonly { kind: PlaceKind; code: string; pins: readonly { memberId: number }[] }[], known: ReadonlySet<number>,
): { code: string; anchorX: number; anchorY: number }[] {
  if (geo.view !== 'us') return [];
  const drawn = new Set(rows.filter((r) => r.kind === 'park' && r.pins.some((p) => known.has(p.memberId))).map((r) => r.code));
  return PLACE_PARKS.flatMap((p) => {
    if (drawn.has(p.code)) return [];
    const a = anchorOf(geo, 'park', p.code);
    return a ? [{ code: p.code, anchorX: a[0], anchorY: a[1] }] : [];
  });
}

/** The tip key of a grey open-park tree; never collides with a pin row's `park-<code>` or an outline's key. */
export const openParkTipKey = (code: string) => `open-park-${code}`;

/**
 * The tooltips of the grey open-park trees (owner 2026-12-30): the park's name as a pin tip names it ("Yosemite NP")
 * and, as an outline nobody went to, "Plan a trip" with that park on the Add form.
 */
export function openParkTips(open: readonly { code: string }[]): Record<string, PinTip> {
  const out: Record<string, PinTip> = {};
  for (const { code } of open) {
    const name = placeLookup('park', code)?.name ?? code;
    out[openParkTipKey(code)] = { place: `${name} NP`, lines: [], plan: { kind: 'park', code } };
  }
  return out;
}

/** The parks the household visited that the US map cannot draw, by name, in catalog order (S9). */
export function farParksVisited(visits: readonly PlaceVisit[]): string[] {
  const visited = new Set(visits.filter((v) => v.kind === 'park' && !parkOnUsMap(v.code)).map((v) => v.code));
  return [...visited].map((code) => placeLookup('park', code)?.name ?? code).sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * "23 of 195 countries" and its siblings: the server's count against the catalog's size. PL4: cities, after parks, have no
 * catalog to count against, so they read "4 cities" (a real 0 reads "0 cities", never blank). PL5: territories have their
 * own count against their own catalog, "2 of 47 territories" since PL6 added Antarctica (the denominator is
 * PLACE_TERRITORY_COUNT, never typed), shown directly after the countries; the countries text never includes them.
 */
export function countsText(m: Pick<PlaceMember, 'counts'>): { countries: string; territories: string; states: string; parks: string; cities: string } {
  return {
    // Owner 2026-12-30: territories count as countries in what is shown (the payload keeps them apart).
    countries: `${m.counts.countries + m.counts.territories} of ${PLACE_COUNTRY_COUNT + PLACE_TERRITORY_COUNT} countries`,
    territories: `${m.counts.territories} of ${PLACE_TERRITORY_COUNT} territories`,
    states: `${m.counts.states} of ${PLACE_STATE_COUNT} states`,
    parks: `${m.counts.parks} of ${PLACE_PARK_COUNT} parks`,
    cities: m.counts.cities === 1 ? '1 city' : `${m.counts.cities} cities`,
  };
}

/** The map's accessible name: the view, then each member with the counts that view shows (S14). */
export function mapLabel(view: PlaceMapGeometry['view'], members: readonly PlaceMember[]): string {
  const who = members.map((m) => {
    const t = countsText(m);
    return view === 'world' ? `${m.displayName}: ${t.countries}` : `${m.displayName}: ${t.states}, ${t.parks}`;
  });
  const title = view === 'world' ? 'World map of countries visited' : 'US map of states and national parks visited';
  return who.length ? `${title}. ${who.join('. ')}.` : `${title}. No household members yet.`;
}
