// TR1at — the airport table and its generator (plan/tasks/TR1at-trip-flights/SPEC.md AP1 to AP5; TRF-A1 to TRF-A10). The
// committed table is read through `airportLookup.ts`; the generator's pure functions (`scripts/buildAirports.mjs`) run on
// fabricated CSV text, so the filter, the duplicate rule, the rounding and the byte-identical output are proven without the
// raw download. Real IATA codes appear only as public airport facts; `ZQX` is the fabricated unknown code.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { airportByCode, airportCount } from './airportLookup';
import { AIRPORT_COUNT, AIRPORT_ROWS } from './airportData';
import {
  checkProblems, extractAirports, extractText, moduleText, parseCsv, recordedValues, round4, sha256,
} from '../../scripts/buildAirports.mjs';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const SOURCES = read('lib/travel/AIRPORT_SOURCES.md');

const HEADER = '"id","ident","type","name","latitude_deg","longitude_deg","elevation_ft","continent","iso_country","iso_region","municipality","scheduled_service","icao_code","iata_code","gps_code","local_code","home_link","wikipedia_link","keywords"';
/** One fabricated CSV row with the columns the generator reads; the rest are blank. */
function row(o: { id: number; type: string; name: string; lat: string; lon: string; iso: string; city: string; iata: string }): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return [o.id, q(`ZQ${o.id}`), q(o.type), q(o.name), o.lat, o.lon, '', q('EU'), q(o.iso), q(`${o.iso}-ZQ`), q(o.city), q('yes'), '', q(o.iata), '', '', '', '', ''].join(',');
}
const csv = (...rows: string[]) => `${HEADER}\n${rows.join('\n')}\n`;
const base = { lat: '10.5', lon: '20.25', iso: 'ZZ', city: 'Zqtown' };

describe('the airport table (TRF-A1 to TRF-A4)', () => {
  it('TRF-A1 row count equals the count recorded in AIRPORT_SOURCES.md and lies in 3,000 to 6,500', () => {
    const recorded = recordedValues(SOURCES);
    expect(recorded.rows).not.toBeNull();
    expect(AIRPORT_ROWS.length).toBe(recorded.rows);
    expect(AIRPORT_COUNT).toBe(recorded.rows);
    expect(airportCount()).toBe(recorded.rows);
    expect(AIRPORT_ROWS.length).toBeGreaterThanOrEqual(3000);
    expect(AIRPORT_ROWS.length).toBeLessThanOrEqual(6500);
  });

  it('TRF-A2 spot points within 0.02 degrees, each with its ISO country (lat and lon not swapped)', () => {
    const spots: [string, number, number, string][] = [
      ['ATL', 33.64, -84.43, 'US'], ['CDG', 49.01, 2.55, 'FR'], ['FCO', 41.80, 12.24, 'IT'], ['HNL', 21.32, -157.92, 'US'], ['SYD', -33.95, 151.18, 'AU'],
    ];
    for (const [code, lat, lon, iso] of spots) {
      const a = airportByCode(code);
      expect(a, code).not.toBeNull();
      expect(Math.abs(a!.lat - lat), `${code} lat`).toBeLessThanOrEqual(0.02);
      expect(Math.abs(a!.lon - lon), `${code} lon`).toBeLessThanOrEqual(0.02);
      expect(a!.country).toBe(iso);
      expect(a!.code).toBe(code);
    }
  });

  it('TRF-A3 every row: code and country shapes, finite in-range coordinates with at most 4 decimals; codes unique and sorted', () => {
    const decimals = (x: number) => (String(x).split('.')[1] ?? '').length;
    let prev = '';
    for (const [code, name, city, country, lat, lon] of AIRPORT_ROWS) {
      expect(code).toMatch(/^[A-Z]{3}$/);
      expect(country).toMatch(/^[A-Z]{2}$/);
      expect(typeof name).toBe('string');
      expect(city === null || (typeof city === 'string' && city !== '' && city === city.trim())).toBe(true);
      expect(Number.isFinite(lat) && Math.abs(lat) <= 90).toBe(true);
      expect(Number.isFinite(lon) && Math.abs(lon) <= 180).toBe(true);
      expect(String(lat)).not.toMatch(/e/);
      expect(decimals(lat)).toBeLessThanOrEqual(4);
      expect(decimals(lon)).toBeLessThanOrEqual(4);
      expect(code > prev).toBe(true);
      prev = code;
    }
  });

  it('TRF-A4 the lookup is exact: lower case, two or four letters and empty give null; ZQX is absent and gives null', () => {
    expect(airportByCode('ATL')).not.toBeNull();
    for (const bad of ['atl', 'AT', 'ATLX', '', ' ATL', 'ZQX']) expect(airportByCode(bad), bad).toBeNull();
    expect(AIRPORT_ROWS.some((r) => r[0] === 'ZQX')).toBe(false);
  });
});

describe('the generator (TRF-A5 to TRF-A10)', () => {
  it('TRF-A5 a zero coordinate is kept as 0, in the table and in the generator; an empty cell is dropped, never read as 0', () => {
    const zero = AIRPORT_ROWS.filter((r) => r[4] === 0 || r[5] === 0);
    for (const r of zero) {
      const a = airportByCode(r[0]);
      expect(a).not.toBeNull();
      expect(a!.lat === 0 || a!.lon === 0).toBe(true);
    }
    const out = extractAirports(csv(
      row({ id: 1, type: 'large_airport', name: 'Zq Null Island', ...base, lat: '0', lon: '0', iata: 'ZQA' }),
      row({ id: 2, type: 'large_airport', name: 'Zq Negative Zero', ...base, lat: '-0.00001', lon: '0.0', iata: 'ZQB' }),
      row({ id: 3, type: 'large_airport', name: 'Zq Empty Lat', ...base, lat: '', lon: '5', iata: 'ZQC' }),
      row({ id: 4, type: 'large_airport', name: 'Zq Out Of Range', ...base, lat: '91', lon: '5', iata: 'ZQD' }),
      row({ id: 5, type: 'large_airport', name: 'Zq Not A Number', ...base, lat: 'abc', lon: '5', iata: 'ZQE' }),
    ));
    expect(out).toEqual([
      { code: 'ZQA', name: 'Zq Null Island', city: 'Zqtown', country: 'ZZ', lat: 0, lon: 0 },
      { code: 'ZQB', name: 'Zq Negative Zero', city: 'Zqtown', country: 'ZZ', lat: 0, lon: 0 },
    ]);
    expect(Object.is(out[1].lat, -0)).toBe(false);
  });

  it('TRF-A6 the filter: small airports, heliports and empty, lower-case or two-letter codes are dropped (not repaired); kept rows correct', () => {
    const out = extractAirports(csv(
      row({ id: 1, type: 'small_airport', name: 'Zq Small', ...base, iata: 'ZQA' }),
      row({ id: 2, type: 'heliport', name: 'Zq Heli', ...base, iata: 'ZQB' }),
      row({ id: 3, type: 'large_airport', name: 'Zq No Code', ...base, iata: '' }),
      row({ id: 4, type: 'medium_airport', name: 'Zq Lower', ...base, iata: 'zqd' }),
      row({ id: 5, type: 'medium_airport', name: 'Zq Two', ...base, iata: 'ZQ' }),
      row({ id: 6, type: 'closed', name: 'Zq Closed', ...base, iata: 'ZQF' }),
      row({ id: 7, type: 'medium_airport', name: 'Zq Bad Country', ...base, iso: 'zz', iata: 'ZQG' }),
      row({ id: 8, type: 'medium_airport', name: 'Zq Medium, "Quoted"', ...base, iata: ' ZQH ' }),
      row({ id: 9, type: 'large_airport', name: 'Zq Large', ...base, lat: '-12.5', lon: '-45.125', iso: 'ZY', iata: 'ZQI' }),
    ));
    expect(out).toEqual([
      { code: 'ZQH', name: 'Zq Medium, "Quoted"', city: 'Zqtown', country: 'ZZ', lat: 10.5, lon: 20.25 },
      { code: 'ZQI', name: 'Zq Large', city: 'Zqtown', country: 'ZY', lat: -12.5, lon: -45.125 },
    ]);
  });

  it('TRF-A7 duplicate code: the large airport wins over the medium one; two of one type fail naming both row ids', () => {
    const out = extractAirports(csv(
      row({ id: 11, type: 'medium_airport', name: 'Zq Medium First', ...base, iata: 'ZQA' }),
      row({ id: 12, type: 'large_airport', name: 'Zq Large Second', ...base, iata: 'ZQA' }),
      row({ id: 13, type: 'large_airport', name: 'Zq Large First', ...base, iata: 'ZQB' }),
      row({ id: 14, type: 'medium_airport', name: 'Zq Medium Second', ...base, iata: 'ZQB' }),
    ));
    expect(out.map((r: { name: string }) => r.name)).toEqual(['Zq Large Second', 'Zq Large First']);
    expect(() => extractAirports(csv(
      row({ id: 21, type: 'medium_airport', name: 'Zq One', ...base, iata: 'ZQC' }),
      row({ id: 22, type: 'medium_airport', name: 'Zq Two', ...base, iata: 'ZQC' }),
    ))).toThrow(/ids 21 and 22/);
  });

  it('TRF-A8 an empty municipality gives city null and keeps the name', () => {
    const [a] = extractAirports(csv(row({ id: 1, type: 'large_airport', name: 'Zq Nowhere Field', ...base, city: '  ', iata: 'ZQA' })));
    expect(a).toEqual({ code: 'ZQA', name: 'Zq Nowhere Field', city: null, country: 'ZZ', lat: 10.5, lon: 20.25 });
  });

  it('TRF-A9 coordinates are rounded once to 4 decimals from a 6-decimal fixture', () => {
    const [a] = extractAirports(csv(row({ id: 1, type: 'large_airport', name: 'Zq Six', ...base, lat: '33.636719', lon: '-84.428101', iata: 'ZQA' })));
    expect(a.lat).toBe(33.6367);
    expect(a.lon).toBe(-84.4281);
    expect(round4(-0.00004)).toBe(0);
    expect(Object.is(round4(-0.00004), -0)).toBe(false);
    // The CSV reader keeps a quoted comma and a doubled quote inside one field, and a CRLF line end.
    expect(parseCsv('a,"b, c","d ""e"""\r\n1,2,3\r\n')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
  });

  it('TRF-A10 two generations of one input are byte-identical; the --check logic rejects a one-byte edit of either output', () => {
    const input = csv(
      row({ id: 2, type: 'large_airport', name: 'Zq B', ...base, iata: 'ZQB' }),
      row({ id: 1, type: 'medium_airport', name: 'Zq A', ...base, iata: 'ZQA' }),
    );
    const one = extractText(extractAirports(input));
    const two = extractText(extractAirports(input));
    expect(one).toBe(two);
    expect(moduleText(JSON.parse(one))).toBe(moduleText(JSON.parse(two)));
    const data = moduleText(JSON.parse(one));
    const sources = `- extract sha256: ${sha256(one)}\n- rows: 2\n`;
    expect(checkProblems({ extract: one, data, sources })).toEqual([]);
    const editedModule = data.replace('"Zq A"', '"Zq C"');
    expect(editedModule).not.toBe(data);
    expect(checkProblems({ extract: one, data: editedModule, sources })).toHaveLength(1);
    const editedExtract = one.replace('"Zq A"', '"Zq C"');
    expect(checkProblems({ extract: editedExtract, data, sources }).length).toBeGreaterThanOrEqual(1);
    // The committed pair is current: the same check the script runs.
    expect(checkProblems({ extract: read('scripts/data/ourAirports.json'), data: read('lib/travel/airportData.ts'), sources: SOURCES })).toEqual([]);
  });

  it('TRF-A10b the generator makes no network call, and airportData.ts stays within 600,000 bytes (AP5)', () => {
    expect(read('scripts/buildAirports.mjs')).not.toMatch(/fetch\(|node:https?|https?\.get|XMLHttpRequest/);
    expect(Buffer.byteLength(read('lib/travel/airportData.ts'))).toBeLessThanOrEqual(600000);
  });
});
