// Travel cities (PL4) — where the city pins go, and what their tooltips say. Pure: the travel map's city facts in, the pin
// rows and the tips out (plan/tasks/PL4-travel-cities/SPEC.md R16, R17). No geometry import of its own (PL1-UI7: only
// `PlacesMap` imports the outlines and hands its geometry in), no clock, no request, and nothing from the bundled city list:
// a city fact already carries its own coordinates, so this module can never pull the list into a bundle.
//
// ONE ROW PER CITY, AT ITS OWN POINT. A resolved city is drawn at its coordinates projected with the view's own projection
// (`projectWorld` / `projectUs`, latitude first, the parameters the generator wrote), not at its parent's anchor. The
// members' pins of one city sit in one row, ordered by member id and `PIN_STEP_PX` apart, exactly like a place's row
// (`pinOffsets`), and the same dedupe rule applies: a member who has visited the city gets the filled pin and no hollow
// one, however many items plan it again.
//
// WHICH CITIES A VIEW DRAWS. The World view draws every resolved city. The US view draws only cities whose parent is a US
// state, and only where Albers USA puts the point on one of its three parts: a city off the map is `null` there and is
// simply not drawn (never at 0,0 or NaN). A country-parent city is never on the US view, even one that Albers USA would
// project onto the frame (a town just across the border).
//
// THE ROW KEY is `city-<parentKind>-<code>-<the name lower-cased, URI-encoded>`: it names the same identity as the
// contract's `cityIdentity` (so Illinois and Israel never share a key), and the encoding leaves no quote or backslash, so the
// zoom wrapper's `[data-pin-row="…"]` selector cannot be broken by a name. It never collides with a place row's key
// (`<kind>-<code>`), because no place kind is `city`.

import { PIN_PALETTE, type PlaceMember } from '@b8/contracts/places';
import type { TravelMapCityFact } from '@b8/contracts/travel';
import { cityIdentity, cityLabel, compareTripCities, type CityParentKind } from '@b8/contracts/travelCities';
import type { PlaceMapGeometry } from './geometry';
import type { PlanPinEntry } from './planPins';
import type { PinTip, PinTipLine } from './pinTips';
import { PIN_STEP_PX, pinOffsets } from './pins';
import { projectUs, projectWorld } from './projection';

/** One city's pins: the city, its projected point in map units, and its members left to right. */
export interface CityPinRow {
  /** The row's `data-pin-row` and tooltip key. */
  key: string;
  name: string;
  parentKind: CityParentKind;
  code: string;
  anchorX: number;
  anchorY: number;
  /** A planned (hollow) pin alone carries `planned: true`, as in a place row. */
  pins: PlanPinEntry[];
}

/** The row key of a city (see the header). */
export function cityRowKey(c: { parentKind: CityParentKind; code: string; name: string }): string {
  return `city-${c.parentKind}-${c.code}-${encodeURIComponent(c.name.toLowerCase())}`;
}

/** Where a view draws a city, or `null` when it does not (the US view: a country parent, or a point off the map). */
export function cityAnchor(geo: PlaceMapGeometry, c: Pick<TravelMapCityFact, 'parentKind' | 'lat' | 'lon'>): [number, number] | null {
  if (geo.view === 'world') return projectWorld(geo.projection, c.lat, c.lon);
  if (c.parentKind !== 'state') return null;
  return projectUs(geo.projection, c.lat, c.lon);
}

/**
 * The city pin rows of a view: one per resolved city with at least one pin drawn, its members by id. A member's `visited`
 * fact draws a filled pin; their `planned` fact draws a hollow one only when they have no `visited` fact for that city.
 * With a `who` focus only that member's pins are drawn. Ordered by the contract's city order (country before state, code,
 * name), so two renders cannot disagree.
 */
export function layoutCityPins(geo: PlaceMapGeometry, cityFacts: readonly TravelMapCityFact[], who: number | null): CityPinRow[] {
  const byCity = new Map<string, { fact: TravelMapCityFact; visited: Set<number>; planned: Set<number> }>();
  for (const f of cityFacts) {
    if (who !== null && f.memberId !== who) continue;
    const id = cityIdentity(f);
    const city = byCity.get(id) ?? { fact: f, visited: new Set<number>(), planned: new Set<number>() };
    (f.status === 'visited' ? city.visited : city.planned).add(f.memberId);
    byCity.set(id, city);
  }
  const cities = [...byCity.values()].sort((a, b) => compareTripCities(a.fact, b.fact));
  const rows: CityPinRow[] = [];
  for (const { fact, visited, planned } of cities) {
    const anchor = cityAnchor(geo, fact);
    if (anchor === null || !Number.isFinite(anchor[0]) || !Number.isFinite(anchor[1])) continue;
    // Plain loop, as in the other places modules (their source scans refuse a `.filter(` over plans or visits).
    const hollow = new Set<number>();
    for (const id of planned) if (!visited.has(id)) hollow.add(id);
    const ids = [...visited, ...hollow];
    rows.push({
      key: cityRowKey(fact), name: fact.name, parentKind: fact.parentKind, code: fact.code,
      anchorX: anchor[0], anchorY: anchor[1],
      pins: pinOffsets(ids, PIN_STEP_PX).map((p) => (hollow.has(p.memberId) ? { ...p, planned: true as const } : p)),
    });
  }
  return rows;
}

/** "Visited Jun 2001", "Visited", "Planned Mar 2099", "Planned": the place tooltip's own words. */
function detailOf(status: TravelMapCityFact['status'], label: string | null): string {
  const word = status === 'visited' ? 'Visited' : 'Planned';
  return label === null ? word : `${word} ${label}`;
}

/**
 * Each city row's tooltip, keyed by its row key: the city's label ('Zqtown, Illinois') and one line per pin drawn, in the
 * row's order, each linking the fact's travel item (R17), exactly the shape `travelPinTips` gives a place row.
 */
export function cityPinTips(rows: readonly CityPinRow[], members: readonly PlaceMember[], cityFacts: readonly TravelMapCityFact[]): Record<string, PinTip> {
  const byFact = new Map<string, TravelMapCityFact>();
  for (const f of cityFacts) byFact.set(`${cityRowKey(f)} ${f.memberId} ${f.status}`, f);
  const byId = new Map(members.map((m) => [m.id, m]));
  const out: Record<string, PinTip> = {};
  for (const row of rows) {
    const lines: PinTipLine[] = [];
    for (const pin of row.pins) {
      const member = byId.get(pin.memberId);
      if (!member) continue;
      const planned = pin.planned === true;
      const fact = byFact.get(`${row.key} ${pin.memberId} ${planned ? 'planned' : 'visited'}`);
      lines.push({
        memberId: pin.memberId,
        name: member.displayName,
        hex: (PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0]).hex,
        planned,
        detail: detailOf(planned ? 'planned' : 'visited', fact?.label ?? null),
        ...(fact ? { itemId: fact.itemId } : {}),
      });
    }
    out[row.key] = { place: cityLabel(row) ?? row.name, lines };
  }
  return out;
}
