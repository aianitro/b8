// TR1as3 — the focused Route section's markup and source rules (plan/tasks/TR1as3-route-focus/SPEC.md F3 to F10, L1 to L5,
// Z2; RFU-1 to RFU-8). `renderToStaticMarkup` over fixture EAST (an Air item from the public `SFO` with five fabricated
// East Coast `Zq…` towns in 2087) and its untyped twin ROAD; the component, the zoom wrapper and the page are read as
// source. The unfocused pins are HEAD's (TRF-M1, copied; ROAD, measured on HEAD b8cf142 with this task's sources stashed).

import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, type TripCity } from '@b8/contracts/travelCities';
import TripRouteMap from '@/components/TripRouteMap';
import TripRouteZoom, { type RouteTipStop } from '@/components/TripRouteZoom';
import { routeMap } from '@/lib/places/routeMap';
import { airportByCode } from './airportLookup';
import { routeAriaLabel, routeStops, type RouteAirport, type RoutePoint, type RouteStop } from './routeStops';
import { stripRouteZoom } from './routeZoomStrip';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const EAST_CITIES: [string, string, number, number, string][] = [
  ['Zqboston', 'MA', 42.36, -71.06, '2087-06-01'],
  ['Zqprov', 'RI', 41.82, -71.41, '2087-06-02'],
  ['Zqnewhaven', 'CT', 41.31, -72.93, '2087-06-03'],
  ['Zqnyc', 'NY', 40.71, -74.0, '2087-06-04'],
  ['Zqphilly', 'PA', 39.95, -75.17, '2087-06-05'],
];
function trip() {
  const cities = EAST_CITIES.map(([name, code, , , d]): TripCity => ({ name, parentKind: 'state', code, source: 'list', visitedOn: d, onList: true }));
  const points = new Map<string, RoutePoint>(EAST_CITIES.map(([name, code, lat, lon]) => [cityIdentity({ name, parentKind: 'state', code }), { lat, lon }]));
  return { t: { places: [], cities }, points };
}
const EAST = (): RouteStop[] => { const { t, points } = trip(); return routeStops(t, points, [], { mode: 'air', airport: airportByCode('SFO') as RouteAirport }); };
const ROAD = (): RouteStop[] => { const { t, points } = trip(); return routeStops(t, points); };
const html = (stops: RouteStop[]) => renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));

/** The `tips` prop the server component hands the zoom wrapper, found by walking the element tree it returns. */
function tipsOf(stops: RouteStop[]): Record<string, RouteTipStop[]> {
  const root = TripRouteMap({ stops, map: routeMap(stops) });
  const walk = (n: ReactNode): Record<string, RouteTipStop[]> | null => {
    if (!isValidElement(n)) return Array.isArray(n) ? n.map(walk).find((x) => x !== null) ?? null : null;
    const el = n as ReactElement<{ children?: ReactNode; tips?: Record<string, RouteTipStop[]> }>;
    if (el.type === TripRouteZoom) return el.props.tips ?? null;
    return walk(el.props.children);
  };
  const tips = walk(root);
  if (tips === null) throw new Error('no zoom wrapper');
  return tips;
}

describe('TR1as3 focused Route markup', () => {
  it('RFU-1 fired: one data-route-focus on the section, one inset with a corner, aria-hidden, after the main svg; marks carry data-stops="1,7"', () => {
    const out = html(EAST());
    expect(out).toMatch(/^<section data-trip-route="" data-route-frame="us" data-route-focus=""/);
    expect(count(out, /data-route-focus=""/g)).toBe(1);
    expect(count(out, /data-route-inset=""/g)).toBe(1);
    expect(out).toMatch(/<div data-route-inset="" data-corner="(bl|br|tl)" aria-hidden="true"/);
    const mainEnd = out.indexOf('</svg>');
    const inset = out.indexOf('<div data-route-inset');
    expect(out.indexOf('<svg role="img"')).toBeLessThan(mainEnd);
    expect(inset).toBeGreaterThan(mainEnd);
    expect(out.indexOf('<svg', inset)).toBeGreaterThan(inset);
    expect(count(out, /<g data-route-edge="" data-stops="1,7" aria-hidden="true">/g)).toBe(2);
    // The inset holds one svg with six dots and one focus rectangle.
    const insetHtml = out.slice(inset, out.indexOf('</div>', inset));
    expect(count(insetHtml, /data-inset-dot=""/g)).toBe(6);
    expect(count(insetHtml, /data-inset-focus=""/g)).toBe(1);
  });

  it('RFU-2 unfocused (EAST with the flights removed, i.e. ROAD): no focus, inset, edge or edge arc', () => {
    const out = html(ROAD());
    for (const attr of ['data-route-focus', 'data-route-inset', 'data-route-edge', 'data-route-edge-arc', 'data-inset-dot', 'data-edge-glyph']) {
      expect(out).not.toContain(attr);
    }
  });

  it("RFU-3 unfocused markup is HEAD's: the TRF-M1 and ROAD hashes through stripRouteZoom, and nothing new between </svg> and the buttons", () => {
    const cityStops = (cs: [string, 'country' | 'state', string, number, number, string][], places: { kind: 'country' | 'park'; code: string }[] = []) => routeStops(
      { places, cities: cs.map(([name, parentKind, code, , , visitedOn]): TripCity => ({ name, parentKind, code, source: 'list', visitedOn, onList: true })) },
      new Map(cs.map(([name, parentKind, code, lat, lon]) => [cityIdentity({ name, parentKind, code }), { lat, lon }])),
    );
    const pins: [string, RouteStop[], string, number][] = [
      ['europe', cityStops([['Paris', 'country', 'FR', 48.86, 2.35, '2087-06-01'], ['Lyon', 'country', 'FR', 45.76, 4.84, '2087-06-03'], ['Rome', 'country', 'IT', 41.9, 12.5, '2087-06-05']]),
        'e40cd9961c9d3a16f266bfd586935a686142e7a970b3bc127af89c1444bff628', 39836],
      ['us', cityStops([['Chicago', 'state', 'IL', 41.88, -87.63, '2087-07-01'], ['Denver', 'state', 'CO', 39.74, -104.99, '2087-07-02'], ['Austin', 'state', 'TX', 30.27, -97.74, '2087-07-03']]),
        '00d283cd97bbdba96d4f5dab18418220b6ae1bb2556f7bf766ddb1bd9cf1b8e4', 21507],
      ['world', cityStops([['Lisbon', 'country', 'PT', 38.72, -9.14, '2087-05-01'], ['Tokyo', 'country', 'JP', 35.68, 139.69, '2087-05-10']], [{ kind: 'country', code: 'FJ' }, { kind: 'park', code: 'yell' }]),
        '315be12ff2ce7c6306c4db7a932bacc908ccf352ecef4cb7d8811857b886b7df', 65023],
      ['road', ROAD(), '1e2276ea4a984d3da3f713644bd1a04494b45e012fbe36c221df0d939b1293d9', 10344],
    ];
    for (const [name, stops, htmlSha, bytes] of pins) {
      const full = html(stops);
      const out = stripRouteZoom(full);
      expect(out.length, name).toBe(bytes);
      expect(sha(out), name).toBe(htmlSha);
      // The strip still matches: the wrapper's opening tag and its button block are both gone.
      expect(out).not.toContain('data-route-zoom');
      expect(out).not.toContain('data-zoom="in"');
      expect(full, name).toMatch(/<\/svg><div class="absolute right-2/);
    }
  });

  it('RFU-4 tips: a key for every dot text and for 1,7; the 1,7 entry names stops 1 and 7 as SFO · San Francisco with no date', () => {
    const stops = EAST();
    const tips = tipsOf(stops);
    const m = routeMap(stops);
    for (const d of m?.dots ?? []) expect(tips[d.text]).toBeDefined();
    expect(Object.keys(tips).sort()).toEqual(['1,7', '2', '3', '4', '5', '6']);
    expect(tips['1,7'].map((s) => [s.n, s.label, s.dateLabel])).toEqual([[1, 'SFO · San Francisco', null], [7, 'SFO · San Francisco', null]]);
    expect(tips['2'][0].label).toBe('Zqboston, MA');
    expect(tips['2'][0].dateLabel).not.toBeNull();
    // The unfocused item's tips are unchanged: one per dot, numbered 1 to 5.
    expect(Object.keys(tipsOf(ROAD()))).toEqual(['1', '2', '3', '4', '5']);
  });

  it('RFU-5 source rules: the component imports no geometry and calls no hook; the wrapper keeps RZ-2 and changes additively', () => {
    const component = read('components/TripRouteMap.tsx');
    expect(component).not.toMatch(/mapWorld|mapUs|projection/);
    expect(component).not.toMatch(/\buse[A-Z]\w*\(/);
    expect(component).not.toMatch(/'use client'|\.reduce\(|dangerouslySetInnerHTML|\bconfirm\(|\bfetch\(|Date\.now|new Date\(/);
    const svgTag = component.slice(component.indexOf('<svg role="img"'), component.indexOf('>', component.indexOf('<svg role="img"')));
    expect(svgTag).not.toMatch(/\bz-|\babsolute\b|\bfixed\b/);
    const zoom = read('components/TripRouteZoom.tsx');
    expect(zoom.startsWith("'use client';")).toBe(true);
    expect(zoom).not.toMatch(/mapWorld|mapUs|projection|routeMap'|airportData|\bfetch\(/);
    // The additions: edge marks are collected and counter-scaled, found for a tap, and keyed by data-stops.
    expect(zoom).toContain("svg.querySelectorAll<SVGGraphicsElement>('[data-route-edge]')");
    expect(zoom).toContain("svg.querySelectorAll('[data-route-dot],[data-route-edge]')");
    expect(zoom).toContain("edge.getAttribute('data-stops')");
    // HEAD's own collection and lookups are still there, unchanged.
    expect(zoom).toContain("for (const g of svg.querySelectorAll('[data-route-dot]')) {");
    expect(zoom).toContain("svg.querySelectorAll<SVGGraphicsElement>('[data-route-dir],[data-route-plane]')");
    expect(zoom).toContain("const svg = root.querySelector('svg');");
    expect(zoom).toContain("return el?.closest('[data-route-dot]')?.querySelector('text')?.textContent ?? null;");
    // The inset is never collected: the wrapper reads the first svg only, and the inset never carries a route attribute.
    expect(zoom).not.toContain('data-route-inset');
  });

  it('RFU-6 the inset is pointer-events-none, a 20 % width class (not fixed px), and not inside the main svg', () => {
    const out = html(EAST());
    const tag = out.match(/<div data-route-inset=""[^>]*>/)?.[0] ?? '';
    expect(tag).toMatch(/class="[^"]*\bpointer-events-none\b/);
    expect(tag).toMatch(/class="[^"]*\bw-\[20%\]/);
    expect(tag).not.toMatch(/\bw-\[\d+px\]|\bw-\d+\b|style=/);
    expect(tag).toMatch(/\babsolute\b/);
    const main = out.slice(out.indexOf('<svg role="img"'), out.indexOf('</svg>'));
    expect(main).not.toContain('data-route-inset');
    expect(main).not.toContain('data-inset-dot');
  });

  it('RFU-7 edge marks are aria-hidden and the svg aria-label is routeAriaLabel over all seven stops', () => {
    const stops = EAST();
    const out = html(stops);
    for (const g of out.match(/<g data-route-edge=""[^>]*>/g) ?? []) expect(g).toContain('aria-hidden="true"');
    expect(count(out, /<g data-route-edge=""/g)).toBe(2);
    // The edge labels sit in aria-hidden groups only: no SFO text outside one except the aria-label itself.
    const labelTexts = [...out.matchAll(/<g data-route-edge=""[^>]*>[\s\S]*?<text[^>]*>([^<]*)<\/text><\/g>/g)].map((x) => x[1]);
    expect(labelTexts).toEqual(['SFO', 'SFO']);
    expect(out).toContain(`aria-label="${routeAriaLabel(stops)}"`);
    expect(routeAriaLabel(stops)).toBe('Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO');
    expect(out).toMatch(/<div data-route-inset=""[^>]*aria-hidden="true"/);
  });

  it('RFU-8 the page still renders TripRouteMap between <TripItemHeader and <FareWatchSummary (RU-4 re-run)', () => {
    const src = read('app/travel/[id]/page.tsx');
    const head = src.indexOf('<TripItemHeader');
    const route = src.indexOf('<TripRouteMap');
    const fare = src.indexOf('<FareWatchSummary');
    expect(head).toBeGreaterThan(-1);
    expect(route).toBeGreaterThan(head);
    expect(fare).toBeGreaterThan(route);
  });
});
