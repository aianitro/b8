// TR1at — the Flights section's markup, the Route's airport legend and the page's wiring (plan/tasks/TR1at-trip-flights/
// SPEC.md Goal, DQ12, DQ13, DQ15 to DQ17, AP4; TRF-U1 to TRF-U10). The section is rendered with `renderToStaticMarkup` from
// fabricated flights (`ZQ` carrier, the fabricated code `ZQX`, dates in 2087); the page and the new files are read as source.

import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TripFlight } from '@b8/contracts/tripFlights';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel/1' }));

import TripFlights, { flightRows } from '@/components/TripFlights';
import TripRouteMap from '@/components/TripRouteMap';
import { routeMap } from '@/lib/places/routeMap';
import { airportByCode } from './airportLookup';
import { routeFlightsOf, routeStops } from './routeStops';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const DATED = { precision: 'day' as const, start: '2087-06-01', end: '2087-06-10' };

const ALPHA: TripFlight[] = [
  { id: 1, kind: 'typed', date: '2087-06-01', origin: 'SFO', destination: 'CDG', carrier: null, flightNumber: null },
  { id: 2, kind: 'linked', date: '2087-06-05', origin: 'CDG', destination: 'FCO', carrier: 'ZQ', flightNumber: '7' },
  { id: 3, kind: 'typed', date: '2087-06-10', origin: 'FCO', destination: 'SFO', carrier: 'UA', flightNumber: '123' },
];
const html = (flights: TripFlight[] | undefined, period: typeof DATED | null = DATED) =>
  renderToStaticMarkup(createElement(TripFlights, { tripId: 1, flights, period }));
const rowsOf = (out: string) => [...out.matchAll(/<li data-trip-flight="(\d+)" data-flight-kind="(\w+)"[^>]*>(.*?)<\/li>/g)];
const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Every non-test .ts/.tsx file under a directory. */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(WEB, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(WEB, rel)).isDirectory()) { if (name !== 'node_modules' && name !== '.next') out.push(...sources(rel)); continue; }
    if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(rel);
  }
  return out;
}

describe('the Flights section', () => {
  it('TRF-U1 heading Flights, rows in the given (DQ8) order: FROM → TO, place names, airline + number only when set, the date label', () => {
    const out = html(ALPHA);
    expect(out.match(/<section data-trip-flights=""/g)).toHaveLength(1);
    expect(out).toContain('>Flights</h2>');
    const rows = rowsOf(out);
    expect(rows.map((r) => r[1])).toEqual(['1', '2', '3']);
    const t = rows.map((r) => text(r[3]));
    // The place names are the table's own (its city, which for some airports names the district too), HTML-escaped.
    const place = (code: string) => (airportByCode(code)?.city ?? '').replace(/'/g, '&#x27;');
    expect(place('SFO')).toBe('San Francisco');
    expect(t[0]).toBe(`1 Jun 2087 SFO → CDG + flight no. ${place('SFO')} → ${place('CDG')}`);
    expect(t[1]).toBe(`5 Jun 2087 CDG → FCO ZQ 7 From Nights &amp; Miles ${place('CDG')} → ${place('FCO')} Detach`);
    expect(t[2]).toBe(`10 Jun 2087 FCO → SFO UA 123 ${place('FCO')} → ${place('SFO')}`);
    expect(out).not.toMatch(/null|undefined|—/);
    expect(rows[0][3]).not.toContain('data-flight-code=""');
  });

  it('TRF-U2 a linked row shows no code, member or program, is labelled as linked, has no field control and a Detach; a typed row has field controls and a remove', () => {
    const rows = rowsOf(html(ALPHA));
    const linked = rows[1][3];
    expect(rows[1][2]).toBe('linked');
    expect(linked).toContain('data-flight-linked=""');
    expect(linked).toContain('data-flight-detach=""');
    expect(linked).not.toMatch(/<input|data-flight-edit|data-flight-remove/);
    expect(linked).not.toMatch(/ZQRM|maskedCode|membership|program|confirmation|award|••/i);
    const typed = rows[0][3];
    expect(rows[0][2]).toBe('typed');
    expect(typed.match(/data-flight-edit="(date|origin|destination|flight)"/g)).toHaveLength(4);
    expect(typed).toContain('data-flight-remove=""');
    expect(typed).not.toContain('data-flight-detach');
  });

  it('TRF-U3 an unknown code shows the code, no city, and no error text', () => {
    const out = html([{ id: 9, kind: 'typed', date: '2087-09-01', origin: 'ZQX', destination: 'CDG', carrier: null, flightNumber: null }], { precision: 'day', start: '2087-09-01', end: '2087-09-03' });
    const [row] = rowsOf(out);
    const cdg = airportByCode('CDG')?.city as string;
    expect(text(row[3])).toBe(`1 Sep 2087 ZQX → CDG + flight no. ZQX → ${cdg.replace(/'/g, '&#x27;')}`);
    expect(flightRows([{ id: 9, kind: 'typed', date: '2087-09-01', origin: 'ZQX', destination: 'CDG', carrier: null, flightNumber: null }])[0]).toMatchObject({ originPlace: null, destinationPlace: cdg });
    expect(out).not.toMatch(/data-flight-message|role="alert"|unknown|not found/i);
  });

  it('TRF-U4 no flights draws the heading and Add only; an undated item draws no Attach, a dated one does; a failed read draws nothing', () => {
    const empty = html([]);
    expect(empty).toContain('>Flights</h2>');
    expect(empty).not.toContain('data-flight-list');
    expect(empty).toContain('data-flight-add-open=""');
    expect(empty).toContain('data-flight-attach-open=""');
    const undated = html([], null);
    expect(undated).toContain('data-flight-add-open=""');
    expect(undated).not.toContain('data-flight-attach');
    expect(html(undefined)).toBe('');
  });

  it('TRF-U5 the page draws TripItemHeader, then TripFlights, then TripRouteMap, then FareWatchSummary', () => {
    const src = read('app/travel/[id]/page.tsx');
    const at = (s: string) => src.indexOf(s);
    expect(at('<TripItemHeader')).toBeGreaterThan(-1);
    expect(at('<TripFlights')).toBeGreaterThan(at('<TripItemHeader'));
    expect(at('<TripRouteMap')).toBeGreaterThan(at('<TripFlights'));
    expect(at('<FareWatchSummary')).toBeGreaterThan(at('<TripRouteMap'));
  });

  it('TRF-U6 a failed flights read logs the fixed line, yields undefined, and then neither Flights nor the Route is drawn', () => {
    const src = read('app/travel/[id]/page.tsx');
    expect(src).toContain("listFlights(id).catch((err: unknown): TripFlight[] | undefined => { logFailure('travel flights load failed', err); return undefined; }),");
    expect(src.match(/travel flights load failed/g)).toHaveLength(1);
    expect(src).toContain('const routePoints = flights === undefined ? undefined : cityPoints;');
    expect(src).toContain('<TripFlights tripId={id} flights={flights}');
    // undefined draws no section (above) and no Route; an empty list is a real answer and draws the heading.
    expect(html(undefined)).toBe('');
    expect(html([])).toContain('data-trip-flights');
    const stops = routeStops({ places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'IS' }], cities: [] }, new Map());
    expect(renderToStaticMarkup(createElement(TripRouteMap, { stops, map: null }))).toBe('');
  });

  it('TRF-U7 server-only airports: no client file imports airportLookup or airportData; the client part receives prepared labels', () => {
    const files = [...sources('app'), ...sources('components'), ...sources('lib')];
    const importers = files.filter((f) => /from '[^']*(airportLookup|airportData)'/.test(read(f)));
    expect(importers.length).toBeGreaterThan(0);
    for (const f of importers) expect(read(f), f).not.toContain("'use client'");
    expect(files.filter((f) => /from '[^']*airportData'/.test(read(f)))).toEqual(['lib/travel/airportLookup.ts']);
    const client = read('components/TripFlightsEdit.tsx');
    expect(client.startsWith("'use client'")).toBe(true);
    expect(client).not.toMatch(/airport(Lookup|Data|ByCode)/);
    expect(client).toMatch(/originPlace: string \| null;/);
  });

  it('TRF-U8 source rules over the new server files: no use client, fetch, clock or reduce', () => {
    for (const f of ['lib/travel/routeStops.ts', 'lib/places/routeMap.ts', 'lib/travel/airportLookup.ts', 'lib/tripFlightsStore.ts', 'components/TripFlights.tsx', 'lib/travel/flightEdit.ts']) {
      const src = read(f);
      expect(src, f).not.toMatch(/'use client'|\bfetch\(|Date\.now|new Date\(|\.reduce\(|dangerouslySetInnerHTML|\bconfirm\(/);
    }
    for (const f of ['app/api/v1/trips/[id]/flights/route.ts', 'app/api/v1/trips/[id]/flights/[flightId]/route.ts', 'app/api/v1/trips/[id]/flights/attach/route.ts', 'app/api/v1/trips/[id]/flights/candidates/route.ts']) {
      const src = read(f);
      expect(src.indexOf('callerOf(req)'), f).toBeGreaterThan(-1);
      expect(src, f).not.toMatch(/FROM transactions|JOIN transactions|visibleTransactions|eligibleCharges|giftViewer|Date\.now|new Date\(/);
    }
  });

  it('TRF-U9 the Route legend row for an airport reads CODE · City with its flag and the flight date; no tree on an airport row', () => {
    const flights = routeFlightsOf(ALPHA, airportByCode);
    const stops = routeStops({ places: [], cities: [] }, new Map(), flights);
    const out = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
    const rows = [...out.matchAll(/<li data-route-stop="(\d+)"[^>]*>(.*?)<\/li>/g)].map((r) => text(r[2]));
    const city = (code: string) => (airportByCode(code)?.city as string).replace(/'/g, '&#x27;');
    expect(rows).toEqual([
      `1 🇺🇸 SFO · ${city('SFO')} 1 Jun 2087`, `2 🇫🇷 CDG · ${city('CDG')} 1 Jun 2087`, `3 🇮🇹 FCO · ${city('FCO')} 5 Jun 2087`, `4 🇺🇸 SFO · ${city('SFO')} 10 Jun 2087`,
    ]);
    expect(out).toContain('aria-label="Route: 1 SFO, 2 CDG, 3 FCO, 4 SFO"');
    expect(out).not.toContain('data-route-tree');
  });

  it('TRF-U10 every input carries text-base sm:text-sm and every control a 44 px touch height', () => {
    const client = read('components/TripFlightsEdit.tsx');
    expect(client).toMatch(/export const FLIGHT_FIELD = '[^']*min-h-11[^']*text-base[^']*sm:text-sm/);
    const inputs = client.split(/<input\b/).slice(1).map((tail) => tail.slice(0, tail.indexOf('/>')));
    expect(inputs.length).toBeGreaterThanOrEqual(8);
    for (const tag of inputs) expect(tag).toContain('className={`${FLIGHT_FIELD}');
    expect(client).toMatch(/const ROW_BUTTON = '[^']*min-h-11/);
    expect(client).toMatch(/const WORD_BUTTON = '[^']*min-h-11/);
    const out = html(ALPHA);
    for (const b of out.match(/<button\b[^>]*>/g) ?? []) expect(b, b).toMatch(/min-h-11/);
  });
});
