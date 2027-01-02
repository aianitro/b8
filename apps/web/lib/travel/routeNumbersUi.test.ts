// One list on /travel/[id] (owner 2027-01-01, tweak lane): the Route draws no legend, and the Places box carries each line's
// stop number (`routePlaceNumbers`). Fabricated places only.

import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, type TripCity } from '@b8/contracts/travelCities';
import type { TripDetail } from '@b8/contracts/trips';
import TripPlacesEdit from '@/components/TripPlacesEdit';
import TripRouteMap from '@/components/TripRouteMap';
import { routeMap } from '@/lib/places/routeMap';
import { routeShown, routeStops, type RoutePoint } from './routeStops';
import { placeLineKey, routePlaceNumbers } from './routeNumbers';

const ZQLYON: TripCity = { name: 'Zqlyon', parentKind: 'country', code: 'FR', source: 'list', visitedOn: '2087-06-01', onList: true };
const ZQPARIS: TripCity = { name: 'Zqparis', parentKind: 'country', code: 'FR', source: 'list', visitedOn: '2087-06-03', onList: true };
const POINTS = new Map<string, RoutePoint>([[cityIdentity(ZQLYON), { lat: 45.76, lon: 4.84 }], [cityIdentity(ZQPARIS), { lat: 48.86, lon: 2.35 }]]);

const TRIP: TripDetail = {
  id: 91, name: 'ZQ1 Route', note: null, precision: 'day', start: '2087-06-01', end: '2087-06-10',
  periodStart: '2087-06-01', periodEnd: '2087-06-10', periodLabel: '1 – 10 Jun 2087', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false,
  places: [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'DE' }, { kind: 'park', code: 'yell' }],
  cities: [ZQLYON, ZQPARIS],
  memberIds: [],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};

const edit = (stopNumbers?: Record<string, number>) => renderToStaticMarkup(createElement(TripPlacesEdit, {
  trip: TRIP, today: '2087-01-01', onRemove: async () => 'saved' as const, onRestore: () => {}, onDate: () => {}, onAddPlace: () => null, onAddCity: () => null,
  ...(stopNumbers ? { stopNumbers } : {}),
}));
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('one places list', () => {
  const stops = routeStops(TRIP, POINTS);

  it('RN-1 each stop of the trip is numbered by its Places key; France holds a city, so it is no stop', () => {
    expect(routePlaceNumbers(stops, routeShown(stops), false)).toEqual({
      [placeLineKey(ZQLYON)]: 1, [placeLineKey(ZQPARIS)]: 2, 'country:DE': 3, 'park:yell': 4,
    });
    expect(routePlaceNumbers(stops, false, false)).toEqual({});
  });

  it('RN-2 a home start and end are never a Places number, and a start with no point is not treated as one', () => {
    const start = { mode: 'car' as const, name: 'Zqhome', parentKind: 'country' as const, code: 'ES', lat: 40.4, lon: -3.7 };
    const wrapped = routeStops(TRIP, POINTS, [], start);
    expect(wrapped).toHaveLength(6);
    expect(routePlaceNumbers(wrapped, true, true)).toEqual({ [placeLineKey(ZQLYON)]: 2, [placeLineKey(ZQPARIS)]: 3, 'country:DE': 4, 'park:yell': 5 });
    // No bookends were added (say, the start's point was unusable): the flag alone skips nothing.
    expect(routePlaceNumbers(stops, true, true)).toEqual(routePlaceNumbers(stops, true, false));
  });

  it('RN-3 the Places box draws the numbers in a column; a line that is no stop keeps an empty slot', () => {
    const html = edit(routePlaceNumbers(stops, true, false));
    const lines = [...html.matchAll(/<li [\s\S]*?<\/li>/g)].map((m) => m[0]);
    const stopsOf = lines.map((li) => li.match(/data-place-stop="(\d+)"/)?.[1] ?? (li.includes('data-place-stop=""') ? '' : null));
    expect(stopsOf).toHaveLength(5);
    expect(stopsOf.filter((n) => n === '')).toHaveLength(1);
    expect(stopsOf.filter((n) => n !== '').sort()).toEqual(['1', '2', '3', '4']);
    expect(textOf(lines[stopsOf.indexOf('1')])).toContain('Zqlyon');
    expect(lines.every((li) => /<li [^>]*><span aria-hidden="true" data-place-stop=/.test(li))).toBe(true);
  });

  it('RN-4 without numbers (no Route) the Places box draws no column', () => {
    expect(edit()).not.toContain('data-place-stop');
    expect(edit({})).not.toContain('data-place-stop');
  });

  it('RN-5 the Route section keeps its map and draws no list', () => {
    const out = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
    expect(out).toContain('data-trip-route=""');
    expect(out).not.toMatch(/<ol|<li/);
  });
});
