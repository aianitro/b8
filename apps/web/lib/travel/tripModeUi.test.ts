// TR1aw — the trip type's markup and wiring (plan/tasks/TR1aw-trip-mode/SPEC.md R10 to R14, R16, Truth table 3; TR1AW-U1 to
// TR1AW-U9). Components are rendered with `renderToStaticMarkup` over fabricated items (`ZQ…` airports, `Zq…` towns, days in
// 2087); the page and the components are also read as source. No clock, no network, no DOM.
//
// THE BASELINE (U1, T5). Fixture 3 of TR1AW-R1 (two flights with roles) was rendered through `TripRouteMap` on the tree
// BEFORE this task and its SHA-256 pinned here; the untyped call must still give exactly those bytes, and no untyped markup
// carries a hint.

import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { stripRouteZoom } from './routeZoomStrip';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TripDetail } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripRouteMap, { TripRouteHint } from '@/components/TripRouteMap';
import TripItemHeader from '@/components/TripItemHeader';
import TripItemForm from '@/components/TripItemForm';
import TripModeFields, { NO_HOME_AIRPORTS_TEXT } from '@/components/TripModeFields';
import TravelHomeCity from '@/components/TravelHomeCity';
import { routeMap } from '@/lib/places/routeMap';
import { routeStartFor, routeStops, type RouteAirport, type RouteFlight } from './routeStops';
import { airportOptions, createItemBody, formValueOf } from './travelPage';
import { airportSave, modeSave } from './inlineEdit';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

const AIRPORTS: Record<string, RouteAirport> = {
  ZQA: { code: 'ZQA', name: 'Zqville Field', city: 'Zqville', country: 'US', lat: 40.11, lon: -100.22 },
  ZQB: { code: 'ZQB', name: 'Zqtown Field', city: 'Zqtown', country: 'US', lat: 35.33, lon: -90.44 },
  ZQC: { code: 'ZQC', name: 'Zqdale Field', city: null, country: 'US', lat: 44.55, lon: -110.66 },
};
const lookup = (code: string) => AIRPORTS[code] ?? null;
const fl = (id: number, date: string, origin: string, destination: string): RouteFlight => ({ id, date, origin: lookup(origin), destination: lookup(destination) });
const FIXTURE_3 = [fl(1, '2087-08-01', 'ZQA', 'ZQB'), fl(2, '2087-08-03', 'ZQB', 'ZQC')];
/** Measured on HEAD b4a5b163af598c482a0d8445c1ec481225976c3f before any edit (EVIDENCE.md, T5). */
// Re-pinned 2027-01-01 (one places list): HEAD's bytes with the route legend `<ol>` cut out, checked equal before re-pinning.
const FIXTURE_3_MARKUP = '887c47d474fa6a0ddeca1890b119337cad65ce52f70832b7cfb0a7dcff5009b9';

const MEMBERS = [{ id: 1, displayName: 'ZQTR1AW Ann', pinColor: 'blue' as const }];
const ITEM: TripDetail = {
  id: 7, name: 'ZQTR1AW Loop', note: null, precision: 'day', start: '2087-03-10', end: '2087-03-20',
  periodStart: '2087-03-10', periodEnd: '2087-03-20', periodLabel: 'Mar 10 – 20, 2087', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false, places: [{ kind: 'country', code: 'FR', visitedOn: null }], cities: [], memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null,
  mode: null, departureAirport: null, lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const header = (trip: TripDetail, homeAirports: readonly string[] | null = ['ZQA', 'ZQB']) =>
  renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: '2030-06-15', homeAirports }));
const fields = (mode: 'air' | 'car' | null, airport: string | null, offered: readonly string[] | null) =>
  renderToStaticMarkup(createElement(TripModeFields, { name: 'zq', mode, airport, offered, onMode: () => {}, onAirport: () => {} }));
const checkedOption = (html: string) => html.match(/data-trip-mode-option="(\w+)"[^>]*><input type="radio"[^>]*checked=""/)?.[1];
const options = (html: string) => [...html.matchAll(/<option value="([A-Z]*)"/g)].map((m) => m[1]);
const hint = (h: 'home' | 'airport' | 'airport-unknown' | null) => renderToStaticMarkup(createElement(TripRouteHint, { hint: h }));

describe('TR1AW-U1 the untyped Route markup is HEAD\'s', () => {
  it('TripRouteMap over T5 fixture 3 equals the pinned hash, and carries no hint', () => {
    const stops = routeStops({ places: [], cities: [] }, new Map(), FIXTURE_3);
    const html = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
    expect(sha(stripRouteZoom(html))).toBe(FIXTURE_3_MARKUP);
    expect(html).not.toContain('data-route-hint');
  });
  it('the same through the page path: an untyped item gets no start and no hint, and identical markup', () => {
    const { start, hint: h } = routeStartFor({ mode: null, departureAirport: null }, null, lookup);
    expect([start, h]).toEqual([null, null]);
    const stops = routeStops({ places: [], cities: [] }, new Map(), FIXTURE_3, start);
    expect(sha(stripRouteZoom(renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }))))).toBe(FIXTURE_3_MARKUP);
    expect(hint(h)).toBe('');
  });
});

describe('TR1AW-U2 the item header\'s Trip type control', () => {
  it.each([
    ['untyped', null, 'none'], ['air', 'air', 'air'], ['car', 'car', 'car'],
  ] as const)('an %s item: the named group, three options, the stored one checked', (_name, mode, checked) => {
    const html = header({ ...ITEM, mode, departureAirport: mode === 'air' ? 'ZQA' : null });
    expect(html).toContain('role="radiogroup" aria-label="Trip type" data-trip-mode=""');
    expect([...html.matchAll(/data-trip-mode-option="(\w+)"/g)].map((m) => m[1])).toEqual(['none', 'air', 'car']);
    expect(html).toMatch(/data-trip-mode-option="none" title="None"[^>]*><input[^>]*><svg[^>]*>.*?<\/svg><span class="sr-only">None<\/span><\/label>/);
    expect(html).toMatch(/data-trip-mode-option="air" title="Air"[^>]*><input[^>]*><svg[^>]*>.*?<\/svg><span class="sr-only">Air<\/span><\/label>/);
    expect(html).toMatch(/data-trip-mode-option="car" title="Car"[^>]*><input[^>]*><svg[^>]*>.*?<\/svg><span class="sr-only">Car<\/span><\/label>/);
    expect(checkedOption(html)).toBe(checked);
  });
  it.each(['upcoming', 'past'] as const)('a %s item draws the control too', (tab) => {
    expect(header({ ...ITEM, tab, went: tab === 'past' })).toContain('data-trip-mode=""');
  });
  it('the control sits under the note, inside the head, with its own field status', () => {
    const src = read('components/TripItemHeader.tsx');
    expect(src).toMatch(/<div data-item-mode="" [^>]*>\s*<TripModeFields name="trip-mode" mode=\{shown\.mode\} airport=\{shown\.departureAirport\} offered=\{homeAirports\}/);
    expect(src).toContain('<FieldError field="mode" state={fields.mode} />');
  });
});

describe('TR1AW-U3 createItemBody', () => {
  const blank = { ...formValueOf(null), name: 'ZQTR1AW New', precision: 'day' as const, start: '2087-03-10', end: '2087-03-12' };
  /** The body the form sent before the feature, for this value: every key but the two new ones. */
  const OLD = { name: 'ZQTR1AW New', precision: 'day', start: '2087-03-10', end: '2087-03-12' };
  it('an untouched form sends exactly the old body: no mode, no departureAirport', () => {
    expect(createItemBody(blank)).toEqual(OLD);
  });
  it('None (null) sends neither key', () => {
    expect(createItemBody({ ...blank, mode: null, departureAirport: null })).toEqual(OLD);
  });
  it('Car sends mode only, even if an airport lingers', () => {
    expect(createItemBody({ ...blank, mode: 'car', departureAirport: 'ZQA' })).toEqual({ ...OLD, mode: 'car' });
  });
  it('Air with a chosen airport sends both', () => {
    expect(createItemBody({ ...blank, mode: 'air', departureAirport: 'ZQB' })).toEqual({ ...OLD, mode: 'air', departureAirport: 'ZQB' });
  });
  it('Air with no airport (none known) sends mode only', () => {
    expect(createItemBody({ ...blank, mode: 'air', departureAirport: null })).toEqual({ ...OLD, mode: 'air' });
  });
  it('the Add form draws the control with None checked; the Edit path draws none', () => {
    const add = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: MEMBERS, today: '2030-06-15', onDone: () => {} }));
    expect(add).toContain('data-trip-mode=""');
    expect(checkedOption(add)).toBe('none');
    expect(add).not.toContain('data-trip-airport');
    const edit = renderToStaticMarkup(createElement(TripItemForm, { item: ITEM, members: MEMBERS, today: '2030-06-15', onDone: () => {} }));
    expect(edit).not.toContain('data-trip-mode');
  });
});

describe('TR1AW-U4 the airport select', () => {
  it.each([[null], ['car']] as const)('not drawn for %s', (mode) => {
    expect(fields(mode, null, ['ZQA'])).not.toContain('data-trip-airport');
  });
  it('for Air: the home airports in stored order', () => {
    const html = fields('air', 'ZQB', ['ZQB', 'ZQA']);
    expect(html).toContain('data-trip-airport="" aria-label="Departure airport"');
    expect(options(html)).toEqual(['ZQB', 'ZQA']);
  });
  it('a stored code that left fare watch is still offered, after the home airports (DQ4)', () => {
    expect(options(fields('air', 'ZQC', ['ZQA', 'ZQB']))).toEqual(['ZQA', 'ZQB', 'ZQC']);
    expect(airportOptions(['ZQA'], 'ZQA')).toEqual(['ZQA']);
    expect(airportOptions([], null)).toEqual([]);
  });
  it('no non-home code is offered', () => {
    expect(options(fields('air', 'ZQA', ['ZQA']))).toEqual(['ZQA']);
  });
  it('an Air item with no airport yet offers a blank first option', () => {
    expect(options(fields('air', null, ['ZQA']))).toEqual(['', 'ZQA']);
  });
  it('no home airports and no stored code: no select, one line', () => {
    const html = fields('air', null, []);
    expect(html).not.toContain('<select');
    expect(html).toContain(NO_HOME_AIRPORTS_TEXT);
    expect(NO_HOME_AIRPORTS_TEXT).toBe('Add home airports in fare watch to pick one.');
  });
  it('a failed read (null): no select, the stored code as text', () => {
    const html = fields('air', 'ZQA', null);
    expect(html).not.toContain('<select');
    expect(html).toMatch(/data-trip-airport-text=""[^>]*>From ZQA<\/span>/);
    expect(fields('air', null, null)).not.toContain('data-trip-airport');
  });
  it('the header passes a failed read through as no select', () => {
    const html = header({ ...ITEM, mode: 'air', departureAirport: 'ZQA' }, null);
    expect(html).not.toContain('data-trip-airport=""');
    expect(html).toContain('From ZQA');
  });
});

describe('TR1AW-U5 inline save bodies', () => {
  const untyped = { mode: null, departureAirport: null } as const;
  it('None sends exactly { mode: null }, never {}', () => {
    expect(modeSave({ mode: 'air', departureAirport: 'ZQA' }, null, ['ZQA'])).toEqual({ kind: 'save', body: { mode: null } });
  });
  it('Car sends { mode: car }', () => {
    expect(modeSave(untyped, 'car', ['ZQA'])).toEqual({ kind: 'save', body: { mode: 'car' } });
  });
  it('Air sends the first offered airport with it', () => {
    expect(modeSave(untyped, 'air', ['ZQB', 'ZQA'])).toEqual({ kind: 'save', body: { mode: 'air', departureAirport: 'ZQB' } });
  });
  it('Air with no airports known, or a failed read, sends { mode: air }', () => {
    expect(modeSave(untyped, 'air', [])).toEqual({ kind: 'save', body: { mode: 'air' } });
    expect(modeSave(untyped, 'air', null)).toEqual({ kind: 'save', body: { mode: 'air' } });
  });
  it('choosing the stored type sends nothing', () => {
    expect(modeSave({ mode: 'car', departureAirport: null }, 'car', ['ZQA'])).toEqual({ kind: 'none' });
  });
  it('an airport change sends { departureAirport } only, never the type; the stored code sends nothing', () => {
    expect(airportSave({ departureAirport: 'ZQA' }, 'ZQB')).toEqual({ kind: 'save', body: { departureAirport: 'ZQB' } });
    expect(airportSave({ departureAirport: 'ZQA' }, 'ZQA')).toEqual({ kind: 'none' });
  });
  it('a failed save returns to the stored value: the change is optimistic through the save queue of field mode', () => {
    const src = read('components/TripItemHeader.tsx');
    expect(src).toMatch(/void save\('mode', \(b\) => modeSave\(b, mode, homeAirports\), \(t\) => \(\{ \.\.\.t, mode, departureAirport: airport \}\)\);/);
    expect(src).toMatch(/void save\('mode', \(b\) => airportSave\(b, code\), \(t\) => \(\{ \.\.\.t, departureAirport: code \}\)\);/);
    // The hook drops a failed save's optimistic change and keeps the field's error (TR1w), for every field alike.
    const hook = read('lib/travel/useTripSaves.ts');
    expect(hook).toContain("| 'mode'");
    expect(hook).toContain('setPending((cur) => cur.filter((p) => p.id !== id));');
  });
});

describe('TR1AW-U6 field sizes on a phone', () => {
  it('each option and the select are text-base sm:text-sm and min-h-11', () => {
    const html = fields('air', 'ZQA', ['ZQA']);
    const labels = [...html.matchAll(/<label data-trip-mode-option="\w+" title="\w+" class="([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toHaveLength(3);
    for (const c of labels) expect(c.split(' ')).toEqual(expect.arrayContaining(['min-h-11', 'text-base', 'sm:text-sm']));
    const select = html.match(/<select[^>]*class="([^"]+)"/)?.[1] ?? '';
    expect(select).toContain('min-h-11');
    expect(select).toContain('text-base');
    expect(select).toContain('sm:text-sm');
  });
  it('the home dialog field is text-base sm:text-sm and min-h-11', () => {
    const html = renderToStaticMarkup(createElement(TravelHomeCity, { home: null }));
    const input = html.match(/<input data-home-city-search=""[^>]*class="([^"]+)"/)?.[1] ?? '';
    expect(input).toContain('min-h-11');
    expect(input).toContain('text-base');
    expect(input).toContain('sm:text-sm');
  });
});

describe('TR1AW-U7 the /travel home city button and dialog', () => {
  const home = { key: 'c:ZQ:1:1', name: 'Zqville', parentKind: 'country' as const, code: 'ZQ', label: 'Zqville, Zqland' };
  it('the button is named Home city and opens a dialog', () => {
    const html = renderToStaticMarkup(createElement(TravelHomeCity, { home: null }));
    expect(html).toMatch(/<button type="button" aria-label="Home city" aria-haspopup="dialog" title="Home city" data-home-city=""/);
    expect(html).toContain('<dialog aria-labelledby="home-city-heading"');
    expect(html).toContain('id="home-city-heading"');
  });
  it('with nothing set: Not set, the search field, no Clear', () => {
    const html = renderToStaticMarkup(createElement(TravelHomeCity, { home: null }));
    expect(html).toMatch(/data-home-city-current=""[^>]*>Not set<\/span>/);
    expect(html).toContain('data-home-city-search=""');
    expect(html).not.toContain('data-home-city-clear');
  });
  it('with a home: its label and a Clear control', () => {
    const html = renderToStaticMarkup(createElement(TravelHomeCity, { home }));
    expect(html).toMatch(/data-home-city-current=""[^>]*>Zqville, Zqland<\/span>/);
    expect(html).toContain('data-home-city-clear=""');
  });
  it('searches the bundled-city route, saves a pick and Clear through PUT /travel/home', () => {
    const src = read('components/TravelHomeCity.tsx');
    expect(src).toContain("`/api/v1/travel/cities/search?q=${encodeURIComponent(text.trim())}`");
    expect(src).toContain("tripRequest<TravelHomeResponse>('PUT', '/api/v1/travel/home', { key })");
    expect(src).toContain('onClick={() => { void store(c.key); }}');
    expect(src).toContain('onClick={() => { void store(null); }}');
  });
  it('the page draws it right after the fare watch button and reads the home with a fixed failure line', () => {
    const page = read('app/travel/page.tsx');
    expect(page.indexOf('<TravelHomeCity home={home.home} />')).toBeGreaterThan(page.indexOf('<FareWatchButton>'));
    expect(page).toContain("loadTravelHome().catch((err: unknown): TravelHomeResponse => { logFailure('travel home load failed', err); return { home: null }; }),");
  });
});

describe('TR1AW-U8 the hints of Truth table 3', () => {
  const homeCity = { name: 'Zqville', parentKind: 'country' as const, code: 'DE', lat: 50.5, lon: 10.5 };
  const table: [string, 'air' | 'car' | null, string | null, typeof homeCity | null | undefined, string | null, boolean][] = [
    ['none, home set', null, null, homeCity, null, false],
    ['none, home not set', null, null, null, null, false],
    ['car, home set', 'car', null, homeCity, null, true],
    ['car, home not set (or a stale key)', 'car', null, null, 'home', false],
    ['car, home read failed', 'car', null, undefined, null, false],
    ['air, ZQA known', 'air', 'ZQA', null, null, true],
    ['air, no airport', 'air', null, null, 'airport', false],
    ['air, ZQX unknown', 'air', 'ZQX', null, 'airport-unknown', false],
    ['air, home read failed, ZQA known', 'air', 'ZQA', undefined, null, true],
  ];
  it.each(table)('%s', (_name, mode, airport, home, want, started) => {
    const r = routeStartFor({ mode, departureAirport: airport }, home, lookup);
    expect(r.hint).toBe(want);
    expect(r.start !== null).toBe(started);
    expect(r.homeFailed).toBe(mode === 'car' && home === undefined);
  });
  it('the home hint: its sentence and a link to /travel', () => {
    const html = hint('home');
    expect(html).toContain('data-route-hint="home"');
    expect(html).toContain('href="/travel"');
    expect(html.replace(/<[^>]+>/g, '')).toBe('Set a home city on Travel to start this route from home.');
  });
  it('the airport and airport-unknown hints, no other text', () => {
    expect(hint('airport').replace(/<[^>]+>/g, '')).toBe('Pick a departure airport to start this route from it.');
    expect(hint('airport-unknown').replace(/<[^>]+>/g, '')).toBe('The departure airport is not on the map yet.');
    expect(hint('airport')).toContain('data-route-hint="airport"');
    expect(hint('airport-unknown')).toContain('data-route-hint="airport-unknown"');
  });
  it('the page draws the hint after the Route section, and a failed car home read draws neither', () => {
    const page = read('app/travel/[id]/page.tsx');
    expect(page).toContain('<TripRouteMap stops={stops} map={route} />\n      <TripRouteHint hint={hint} />');
    expect(page).toContain('const cityPoints = homeFailed ? undefined : pointsRead;');
    expect(page).toContain("trip.mode === 'car'\n      ? loadHomeCity().catch((err: unknown): BundledCity | null | undefined => { logFailure('travel home load failed', err); return undefined; })");
  });
  it('a hint is never a stop: an unknown airport keeps the untyped stops', () => {
    const { start } = routeStartFor({ mode: 'air', departureAirport: 'ZQX' }, null, lookup);
    expect(JSON.stringify(routeStops({ places: [], cities: [] }, new Map(), FIXTURE_3, start)))
      .toBe(JSON.stringify(routeStops({ places: [], cities: [] }, new Map(), FIXTURE_3)));
  });
});

describe('TR1AW-U9 source rules over the new components', () => {
  it.each(['components/TripModeFields.tsx', 'components/TravelHomeCity.tsx'])('%s: no dangerouslySetInnerHTML, no confirm(, no bundled data import', (f) => {
    const src = read(f);
    expect(src.startsWith("'use client'")).toBe(true);
    expect(src).not.toMatch(/dangerouslySetInnerHTML|\bconfirm\(/);
    expect(src).not.toMatch(/from '[^']*(airportData|airportLookup|cityList)'/);
  });
  it('the hint lives beside TripRouteMap, which stays a server component', () => {
    const src = read('components/TripRouteMap.tsx');
    expect(src).not.toContain("'use client'");
    expect(src).not.toMatch(/dangerouslySetInnerHTML|\bconfirm\(/);
  });
});
