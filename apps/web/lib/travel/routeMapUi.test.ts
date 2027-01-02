// TR1as — the Route section's markup, its source rules and its place on /travel/[id] (plan/tasks/TR1as-trip-route-map/SPEC.md
// D5, C2, E1; RU-1 to RU-6). The component is rendered with `renderToStaticMarkup` from stops and a model derived from
// fabricated items; the page and the contracts are read as source.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, TripCitySchema, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import { TripItemPlaceSchema, type TripItemPlace } from '@b8/contracts/trips';
import TripRouteMap from '@/components/TripRouteMap';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { routeMap } from '@/lib/places/routeMap';
import { routeStops, type RoutePoint } from './routeStops';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const NEW_FILES = ['lib/travel/routeStops.ts', 'lib/places/routeMap.ts', 'components/TripRouteMap.tsx'];

type CityIn = [name: string, parentKind: CityParentKind, code: string, lat: number | null, lon: number | null, visitedOn?: string];

function render(places: TripItemPlace[], cities: CityIn[]): string {
  const trip = {
    places,
    cities: cities.map(([name, parentKind, code, lat, , visitedOn]): TripCity => ({
      name, parentKind, code, source: lat === null ? 'unresolved' : 'list', visitedOn: visitedOn ?? null, onList: true,
    })),
  };
  const points = new Map<string, RoutePoint>();
  for (const [name, parentKind, code, lat, lon] of cities) if (lat !== null && lon !== null) points.set(cityIdentity({ name, parentKind, code }), { lat, lon });
  const stops = routeStops(trip, points);
  return renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
}

/** The Alpha item of the probe: expected 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy. */
const ALPHA_PLACES: TripItemPlace[] = [{ kind: 'country', code: 'DE' }, { kind: 'country', code: 'FR' }, { kind: 'country', code: 'IT' }, { kind: 'park', code: 'yell' }];
const ALPHA_CITIES: CityIn[] = [
  ['Zqghost', 'country', 'DE', null, null],
  ['Zqlyon', 'country', 'FR', 45.76, 4.84, '2087-06-01'],
  ['Zqparis', 'country', 'FR', 48.86, 2.35, '2087-06-03'],
];

describe('TripRouteMap', () => {
  it('RU-1 draws the section, the named svg and one legend row per stop in order, dates only where their own', () => {
    const out = render(ALPHA_PLACES, ALPHA_CITIES);
    expect(out.match(/data-trip-route=""/g)).toHaveLength(1);
    expect(out).toMatch(/<section data-trip-route="" data-route-frame="world"/);
    expect(out).toContain('>Route</h2>');
    expect(out.match(/<svg role="img"/g)).toHaveLength(1);
    expect(out).toContain('aria-label="Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy, 5 Yellowstone NP"');
    expect(out).not.toMatch(/<svg role="img"[^>]* width=/);
    expect(out).toContain('max-w-[480px]');
    const rows = [...out.matchAll(/<li data-route-stop="(\d+)"[^>]*>(.*?)<\/li>/g)];
    expect(rows.map((r) => r[1])).toEqual(['1', '2', '3', '4', '5']);
    const text = rows.map((r) => r[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    expect(text).toEqual(['1 🇫🇷 Zqlyon, France 1 Jun 2087', '2 🇫🇷 Zqparis, France 3 Jun 2087', '3 🇩🇪 Germany', '4 🇮🇹 Italy', '5 Yellowstone NP']);
    expect(rows[4][2]).toContain(PIN_TREE_PATH);
    expect(out.match(/data-route-date=""/g)).toHaveLength(2);
    expect(out).not.toContain('Zqghost');
    expect(out.match(/data-route-dot=""/g)).toHaveLength(5);
    expect(out.match(/data-route-arc=""/g)).toHaveLength(4);
    expect(out.match(/data-route-dir=""/g)).toHaveLength(4);
    expect(out).toContain('<g aria-hidden="true">');
  });

  it('RU-2 nothing at all with 0, 1 or collapsed-to-1 stops', () => {
    for (const out of [
      render([], []),
      render([{ kind: 'country', code: 'JP' }], []),
      render([], [['Zqa', 'country', 'FR', 48.86, 2.35, '2087-06-01'], ['Zqb', 'country', 'FR', 48.86, 2.35, '2087-06-02']]),
      render([{ kind: 'country', code: 'DE' }], [['Zqghost', 'country', 'DE', null, null]]),
    ]) {
      expect(out).toBe('');
      expect(out).not.toContain('data-trip-route');
      expect(out).not.toContain('Route');
    }
  });

  it('RU-3 source rules over the three new files', () => {
    for (const f of NEW_FILES) {
      const src = read(f);
      expect(src).not.toMatch(/'use client'|\.reduce\(|dangerouslySetInnerHTML|\bconfirm\(|\bfetch\(|Date\.now|new Date\(/);
    }
    const component = read('components/TripRouteMap.tsx');
    expect(component).not.toMatch(/mapWorld|mapUs|projection/);
    expect(component).toMatch(/import type \{ RouteMapModel \} from '@\/lib\/places\/routeMap';/);
    expect(component).not.toMatch(/\buse[A-Z]\w*\(/);
    const svgTag = component.slice(component.indexOf('<svg role="img"'), component.indexOf('>', component.indexOf('<svg role="img"')));
    expect(svgTag).not.toMatch(/\bz-|\babsolute\b|\bfixed\b/);
    expect(read('lib/travel/routeStops.ts')).not.toMatch(/from '[^']*\/(mapWorld|mapUs|projection|routeMap)'|from 'react'/);
  });

  it('RU-4 the page draws the Route between the head and the fare block, from a read with its own catch and fixed line', () => {
    const src = read('app/travel/[id]/page.tsx');
    const head = src.indexOf('<TripItemHeader');
    const route = src.indexOf('<TripRouteMap');
    const fare = src.indexOf('<FareWatchSummary');
    expect(head).toBeGreaterThan(-1);
    expect(route).toBeGreaterThan(head);
    expect(fare).toBeGreaterThan(route);
    expect(src).toContain("loadTripRoutePoints(id).catch((err: unknown): RoutePoints | undefined => { logFailure('travel route load failed', err); return undefined; }),");
    expect(src.match(/travel route load failed/g)).toHaveLength(1);
  });

  it('RU-5 a failed read is told apart from an empty one: undefined draws no section, an empty map is a real answer', () => {
    const src = read('app/travel/[id]/page.tsx');
    expect(src).toContain('const stops = routePoints === undefined ? [] : routeStops(trip, routePoints);');
    expect(src).toContain('const route = routePoints === undefined ? null : routeMap(stops);');
    expect(src).toContain('<TripRouteMap stops={stops} map={route} />');
    // A null model draws nothing even with stops: the failed read's path.
    const trip = { places: [{ kind: 'country' as const, code: 'JP' }, { kind: 'country' as const, code: 'IS' }], cities: [] };
    const stops = routeStops(trip, new Map());
    expect(stops).toHaveLength(2);
    expect(renderToStaticMarkup(createElement(TripRouteMap, { stops, map: null }))).toBe('');
    expect(renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }))).toContain('data-trip-route=""');
  });

  it('RU-6 the contracts carry no coordinate: TripCity and TripItemPlace keep their keys', () => {
    // TR1av (plan/tasks/TR1av-place-visit-range/SPEC.md, contract surface of G1): both shapes gained `visitedUntil`, still no coordinate.
    expect(Object.keys(TripCitySchema.shape).sort()).toEqual(['code', 'name', 'onList', 'parentKind', 'source', 'visitedOn', 'visitedUntil']);
    expect(Object.keys(TripItemPlaceSchema.shape).sort()).toEqual(['code', 'kind', 'name', 'visitedOn', 'visitedUntil']);
    const src = read('../../packages/contracts/travelCities.ts');
    const schema = src.slice(src.indexOf('export const TripCitySchema'), src.indexOf('export type TripCity ='));
    expect(schema).not.toMatch(/\blat\b|\blon\b/);
  });
});
