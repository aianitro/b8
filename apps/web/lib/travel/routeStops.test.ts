// TR1as — the stop derivation of the Route (plan/tasks/TR1as-trip-route-map/SPEC.md S1 to S7, RS-1 to RS-16). Node, no
// DOM. Every fixture is fabricated: towns named `Zq…` or the plain names the spec's fixtures use, coordinates picked for
// the fixture, dates far from today.

import { describe, expect, it } from 'vitest';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import type { TripItemPlace } from '@b8/contracts/trips';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { itemPlaceLines } from './travelPage';
import { routeAriaLabel, routeDots, routeShown, routeStops, type RoutePoint, type RouteStop } from './routeStops';

type CityIn = { name: string; parentKind: CityParentKind; code: string; visitedOn?: string | null; onList?: boolean; point?: RoutePoint | null };

/** An item from catalog places and cities; a city with a `point` is resolved, with `null` or none it is not. */
function item(places: TripItemPlace[], cities: CityIn[]) {
  const trip = {
    places,
    cities: cities.map((c): TripCity => ({
      name: c.name, parentKind: c.parentKind, code: c.code, source: c.point ? 'list' : 'unresolved', visitedOn: c.visitedOn ?? null, onList: c.onList ?? true,
    })),
  };
  const points = new Map<string, RoutePoint>();
  for (const c of cities) if (c.point) points.set(cityIdentity(c), c.point);
  return { trip, points };
}

const labels = (stops: RouteStop[]) => stops.map((s) => s.label);
const PARIS = { lat: 48.86, lon: 2.35 };
const LYON = { lat: 45.76, lon: 4.84 };

describe('routeStops', () => {
  it('RS-1 the order is itemPlaceLines restricted to the surviving candidates', () => {
    const { trip, points } = item(
      [{ kind: 'country', code: 'IS', visitedOn: '2087-06-05' }, { kind: 'country', code: 'JP' }, { kind: 'state', code: 'CO', visitedOn: '2087-06-02' }, { kind: 'park', code: 'yell' }],
      [
        { name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON },
        { name: 'Zqchi', parentKind: 'state', code: 'IL', point: { lat: 41.88, lon: -87.63 } },
        { name: 'Zqghost', parentKind: 'country', code: 'DE', visitedOn: '2087-06-01' },
      ]);
    const stops = routeStops(trip, points);
    const expected = itemPlaceLines(trip)
      .map((l) => (l.type === 'place' ? l.place.code : l.city.name))
      .filter((k) => k !== 'Zqghost');
    expect(stops.map((s) => (s.kind === 'city' ? s.label.split(',')[0] : s.code))).toEqual(expected);
    expect(labels(stops)).toEqual(['Colorado', 'Zqlyon, France', 'Iceland', 'Japan', 'Yellowstone NP', 'Zqchi, IL']);
    expect(stops.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('RS-2 ties on a date keep list order (place before city); two undated keep list order', () => {
    const { trip, points } = item(
      [{ kind: 'country', code: 'JP', visitedOn: '2087-06-01' }, { kind: 'country', code: 'IS' }, { kind: 'country', code: 'NZ' }],
      [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: LYON }]);
    expect(labels(routeStops(trip, points))).toEqual(['Japan', 'Zqlyon, France', 'Iceland', 'New Zealand']);
  });

  it('RS-3 D2: FR with resolved Paris and Lyon gives Paris then Lyon and no FR; FR alone gives FR', () => {
    const { trip, points } = item([{ kind: 'country', code: 'FR' }], [
      { name: 'Paris', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: PARIS },
      { name: 'Lyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON },
    ]);
    const stops = routeStops(trip, points);
    expect(labels(stops)).toEqual(['Paris, France', 'Lyon, France']);
    expect(stops.some((s) => s.kind === 'country' && s.code === 'FR')).toBe(false);
    const alone = item([{ kind: 'country', code: 'FR' }], []);
    expect(labels(routeStops(alone.trip, alone.points))).toEqual(['France']);
  });

  it('RS-4 an unresolved city is no stop and does not suppress its parent', () => {
    const { trip, points } = item([{ kind: 'country', code: 'DE' }, { kind: 'country', code: 'IT' }], [{ name: 'Zqghost', parentKind: 'country', code: 'DE', point: null }]);
    const stops = routeStops(trip, points);
    expect(labels(stops)).toEqual(['Germany', 'Italy']);
    expect(labels(stops).filter((l) => l === 'Germany')).toHaveLength(1);
  });

  it('RS-5 US: a city suppresses its state and the country US; a state or a park does not', () => {
    const chi = { name: 'Zqchi', parentKind: 'state' as const, code: 'IL', point: { lat: 41.88, lon: -87.63 } };
    const a = item([{ kind: 'state', code: 'IL' }], [chi]);
    expect(labels(routeStops(a.trip, a.points))).toEqual(['Zqchi, IL']);
    const b = item([{ kind: 'country', code: 'US' }, { kind: 'country', code: 'JP' }], [chi]);
    expect(labels(routeStops(b.trip, b.points))).toEqual(['Japan', 'Zqchi, IL']);
    const c = item([{ kind: 'state', code: 'CO' }], [chi]);
    expect(labels(routeStops(c.trip, c.points))).toEqual(['Colorado', 'Zqchi, IL']);
    const d = item([{ kind: 'country', code: 'US' }, { kind: 'park', code: 'yell' }], []);
    expect(labels(routeStops(d.trip, d.points))).toEqual(['United States', 'Yellowstone NP']);
    const e = item([{ kind: 'country', code: 'US' }, { kind: 'state', code: 'CO' }], []);
    expect(labels(routeStops(e.trip, e.points))).toEqual(['United States', 'Colorado']);
  });

  it('RS-6 a city in territory PF suppresses PF, not the sovereign FR', () => {
    const { trip, points } = item([{ kind: 'country', code: 'FR' }, { kind: 'territory', code: 'PF' }],
      [{ name: 'Zqpapeete', parentKind: 'territory', code: 'PF', point: { lat: -17.53, lon: -149.57 } }]);
    const stops = routeStops(trip, points);
    expect(stops.map((s) => `${s.kind}:${s.code}`)).toEqual(['country:FR', 'city:PF']);
  });

  it('RS-7 a typed place is never a stop, suppresses nothing and gives no date', () => {
    const typed: TripItemPlace = { kind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2087-06-01' };
    const a = item([{ kind: 'country', code: 'FR' }, typed, { kind: 'country', code: 'IT' }], []);
    const stops = routeStops(a.trip, a.points);
    expect(labels(stops)).toEqual(['France', 'Italy']);
    expect(stops.every((s) => s.visitedOn === null)).toBe(true);
    const only = item([typed], []);
    expect(routeStops(only.trip, only.points)).toEqual([]);
  });

  it('RS-8 an unknown catalog code and an invalid city point are skipped without error', () => {
    const { trip } = item([{ kind: 'country', code: 'QQ' }, { kind: 'country', code: 'JP' }], [
      { name: 'Zqa', parentKind: 'country', code: 'FR' }, { name: 'Zqb', parentKind: 'country', code: 'IT' }, { name: 'Zqc', parentKind: 'country', code: 'ES' },
    ]);
    const points = new Map<string, RoutePoint>([
      [cityIdentity({ name: 'Zqa', parentKind: 'country', code: 'FR' }), { lat: Number.NaN, lon: 2 }],
      [cityIdentity({ name: 'Zqb', parentKind: 'country', code: 'IT' }), { lat: 91, lon: 12 }],
      [cityIdentity({ name: 'Zqc', parentKind: 'country', code: 'ES' }), { lat: 40, lon: -181 }],
    ]);
    const stops = routeStops(trip, points);
    expect(labels(stops)).toEqual(['Japan']);
    expect(stops.every((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))).toBe(true);
  });

  it('RS-9 adjacent stops at one point collapse to the first; numbers are 1..n after; 2 collapsing to 1 is not shown', () => {
    const { trip, points } = item([{ kind: 'country', code: 'JP' }], [
      { name: 'Zqone', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 48.86001, lon: 2.35 } },
      { name: 'Zqtwo', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: { lat: 48.86, lon: 2.35004 } },
    ]);
    const stops = routeStops(trip, points);
    expect(labels(stops)).toEqual(['Zqone, France', 'Japan']);
    expect(stops[0].dateLabel).toBe('1 Jun 2087');
    expect(stops.map((s) => s.n)).toEqual([1, 2]);
    const pair = item([], [
      { name: 'Zqone', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: PARIS },
      { name: 'Zqtwo', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: PARIS },
    ]);
    const one = routeStops(pair.trip, pair.points);
    expect(one).toHaveLength(1);
    expect(routeShown(one)).toBe(false);
  });

  it('RS-10 a non-adjacent return is not collapsed: 3 stops, 2 dots, A numbered 1 and 3', () => {
    const { trip, points } = item([], [
      { name: 'Zqa', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: PARIS },
      { name: 'Zqb', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: LYON },
      { name: 'Zqa2', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: PARIS },
    ]);
    const stops = routeStops(trip, points);
    expect(stops).toHaveLength(3);
    const dots = routeDots(stops);
    expect(dots).toHaveLength(2);
    expect(dots[0].numbers).toEqual([1, 3]);
    expect(dots[1].numbers).toEqual([2]);
  });

  it('RS-11 zero and one stop are not shown', () => {
    const none = item([], []);
    expect(routeShown(routeStops(none.trip, none.points))).toBe(false);
    const one = item([{ kind: 'country', code: 'JP' }], []);
    expect(routeShown(routeStops(one.trip, one.points))).toBe(false);
    const two = item([{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'IS' }], []);
    expect(routeShown(routeStops(two.trip, two.points))).toBe(true);
  });

  it('RS-12 a city hidden from the /travel list is still a stop', () => {
    const { trip, points } = item([{ kind: 'country', code: 'JP' }], [{ name: 'Zqparis', parentKind: 'country', code: 'FR', onList: false, point: PARIS }]);
    expect(labels(routeStops(trip, points))).toEqual(['Japan', 'Zqparis, France']);
  });

  it('RS-13 no date inheritance: a dated France and an undated Paris put Paris after every dated stop', () => {
    const { trip, points } = item([{ kind: 'country', code: 'FR', visitedOn: '2087-06-01' }, { kind: 'country', code: 'JP', visitedOn: '2087-06-09' }],
      [{ name: 'Paris', parentKind: 'country', code: 'FR', point: PARIS }]);
    const stops = routeStops(trip, points);
    // France is suppressed by Paris (D2), and Paris keeps no date of its own.
    expect(labels(stops)).toEqual(['Japan', 'Paris, France']);
    expect(stops[1].visitedOn).toBeNull();
    const reverse = item([{ kind: 'country', code: 'IT' }, { kind: 'country', code: 'JP', visitedOn: '2087-06-09' }],
      [{ name: 'Zqrome', parentKind: 'country', code: 'ES', visitedOn: '2087-06-02', point: { lat: 40.4, lon: -3.7 } }]);
    const r = routeStops(reverse.trip, reverse.points);
    expect(labels(r)).toEqual(['Zqrome, Spain', 'Japan', 'Italy']);
    expect(r.map((s) => s.dateLabel)).toEqual(['2 Jun 2087', '9 Jun 2087', null]);
  });

  it('RS-14 labels: park NP with the tree, a US town Name, ST, a state without icon, a country with its flag, own dates only', () => {
    const { trip, points } = item(
      [{ kind: 'country', code: 'JP', visitedOn: '2087-03-14' }, { kind: 'state', code: 'CO' }, { kind: 'park', code: 'yell' }],
      [{ name: 'Zqchi', parentKind: 'state', code: 'IL', point: { lat: 41.88, lon: -87.63 } }]);
    const stops = routeStops(trip, points);
    const by = (l: string) => stops.find((s) => s.label === l) as RouteStop;
    expect(by('Yellowstone NP').icon).toEqual({ type: 'tree' });
    expect(PIN_TREE_PATH.length).toBeGreaterThan(0);
    expect(by('Zqchi, IL').icon).toEqual({ type: 'flag', flag: '🇺🇸' });
    expect(by('Zqchi, IL').short).toBe('Zqchi');
    expect(by('Colorado').icon).toEqual({ type: 'none' });
    expect(by('Japan').icon).toEqual({ type: 'flag', flag: '🇯🇵' });
    expect(by('Japan').dateLabel).toBe('14 Mar 2087');
    expect(stops.filter((s) => s.dateLabel !== null).map((s) => s.label)).toEqual(['Japan']);
    expect(routeAriaLabel(stops)).toBe('Route: 1 Japan, 2 Colorado, 3 Yellowstone NP, 4 Zqchi');
  });

  it('RS-15 the same input gives equal output and is not mutated', () => {
    const { trip, points } = item([{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'JP', visitedOn: '2087-06-09' }],
      [{ name: 'Paris', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: PARIS }]);
    const before = JSON.stringify({ trip, points: [...points] });
    const a = routeStops(trip, points);
    const b = routeStops(trip, points);
    expect(a).toEqual(b);
    expect(JSON.stringify({ trip, points: [...points] })).toBe(before);
  });

  it('RS-16 a city at latitude 0 and longitude 0 is a stop (null is not 0)', () => {
    const { trip, points } = item([{ kind: 'country', code: 'JP' }], [
      { name: 'Zqnull', parentKind: 'country', code: 'GH', point: { lat: 0, lon: 0 } },
      { name: 'Zqnone', parentKind: 'country', code: 'GH' },
    ]);
    const stops = routeStops(trip, points);
    expect(labels(stops)).toEqual(['Japan', 'Zqnull, Ghana']);
    expect([stops[1].lat, stops[1].lon]).toEqual([0, 0]);
  });
});
