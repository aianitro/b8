// Route zoom + tooltips (owner 2027-01-01, tweak lane): the client wrapper around the Route svg.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TripRouteMap from '@/components/TripRouteMap';
import { routeStops } from './routeStops';
import { routeMap } from '@/lib/places/routeMap';

const WEB = fileURLToPath(new URL('../../', import.meta.url));

describe('RZ route zoom and tooltips', () => {
  it('RZ-1 the svg sits inside the zoom wrapper with in/out buttons, no reset and no tip at 1x', () => {
    const trip = { places: [{ kind: 'country' as const, code: 'JP' }, { kind: 'country' as const, code: 'IS' }], cities: [] };
    const stops = routeStops(trip, new Map());
    const html = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
    const wrap = html.indexOf('data-route-zoom=""');
    expect(wrap).toBeGreaterThan(-1);
    expect(html.indexOf('<svg role="img"')).toBeGreaterThan(wrap);
    expect(html).toContain('data-zoom="in"');
    expect(html).toContain('data-zoom="out"');
    expect(html).not.toContain('data-zoom="reset"');
    expect(html).not.toContain('data-route-tip');
    expect(html.indexOf('data-route-legend')).toBeGreaterThan(html.indexOf('data-zoom="out"'));
  });

  it('RZ-2 the client wrapper imports no geometry', () => {
    const src = readFileSync(join(WEB, 'components/TripRouteZoom.tsx'), 'utf8');
    expect(src.startsWith("'use client';")).toBe(true);
    expect(src).not.toMatch(/mapWorld|mapUs|projection|routeMap'|airportData|\bfetch\(/);
  });
});
