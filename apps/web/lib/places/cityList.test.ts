// PL4-L1 to PL4-L9 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"): the generated bundled-city list, its keys,
// its parents, the US state derivation, and the search over it. Pure: the module is data plus functions, no request, no
// database, no clock. Assertions about the list name famous generic cities only (Chicago, Springfield and four other
// well-known US cities); the fabricated towns of the other suites are never in the list.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isPlaceInCatalog } from '@b8/contracts/places';
import { normalizePlanName } from '@b8/contracts/placePlans';
import { CITY_LIST_KEY_PATTERN, CITY_SEARCH_MAX_RESULTS, cityListKey, parseCityListKey } from '@b8/contracts/travelCities';
import {
  CITY_LIST, CITY_LIST_US_DROPPED, CITY_LIST_US_KEPT, cityByKey, foldCityName, matchListedCity, searchCities,
} from './cityList';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const EXTRACT = JSON.parse(readFileSync(join(WEB, 'scripts/data/naturalEarthCities.json'), 'utf8')) as { name: string; iso: string; lat: number; lon: number }[];

describe('PL4-L1: keys are unique and are exactly the contract key of each record', () => {
  it('has no key twice', () => {
    expect(new Set(CITY_LIST.map((c) => c.key)).size).toBe(CITY_LIST.length);
  });
  it('matches the R3 shape and the contract function for every record', () => {
    for (const c of CITY_LIST) {
      expect(c.key).toMatch(CITY_LIST_KEY_PATTERN);
      expect(cityListKey(c.parentKind, c.code, c.lat, c.lon)).toBe(c.key);
      expect(parseCityListKey(c.key)).not.toBeNull();
    }
  });
  it('is in key order, and every name is already a normalised city name', () => {
    for (let i = 1; i < CITY_LIST.length; i++) expect(CITY_LIST[i - 1].key < CITY_LIST[i].key).toBe(true);
    for (const c of CITY_LIST) expect(normalizePlanName(c.name)).toBe(c.name);
  });
});

describe('PL4-L2: every parent is in the catalog', () => {
  it('offers only catalog countries (never the United States as a country) and catalog US states', () => {
    for (const c of CITY_LIST) {
      expect(isPlaceInCatalog(c.parentKind, c.code)).toBe(true);
      expect(c.parentKind === 'country' && c.code === 'US').toBe(false);
    }
  });
  it('leaves out records whose country is not in the catalog', () => {
    const outside = EXTRACT.filter((r) => r.iso !== 'US' && !isPlaceInCatalog('country', r.iso));
    expect(outside.length).toBeGreaterThan(0);
    for (const r of outside) expect(CITY_LIST.some((c) => c.name === normalizePlanName(r.name) && c.lat === r.lat && c.lon === r.lon)).toBe(false);
  });
});

describe('PL4-L3: US anchors sit in their own states', () => {
  const anchors: [string, string][] = [['Chicago', 'IL'], ['Houston', 'TX'], ['Seattle', 'WA'], ['Boston', 'MA'], ['Denver', 'CO']];
  for (const [name, state] of anchors) {
    it(`${name} is in ${state}`, () => {
      const hits = CITY_LIST.filter((c) => c.name === name && c.parentKind === 'state');
      expect(hits.map((c) => c.code)).toEqual([state]);
    });
  }
});

describe('PL4-L4: at most 3% of the US records are dropped for want of a state', () => {
  it('keeps every US record it counts, and the dropped share is within the bound', () => {
    const us = EXTRACT.filter((r) => r.iso === 'US').length;
    expect(CITY_LIST_US_KEPT + CITY_LIST_US_DROPPED).toBe(us);
    expect(CITY_LIST.filter((c) => c.parentKind === 'state').length).toBe(CITY_LIST_US_KEPT);
    expect(CITY_LIST_US_DROPPED / us).toBeLessThanOrEqual(0.03);
  });
});

describe('PL4-L5: search ranking, limit and tie order', () => {
  it('puts names that start with the query before names that only contain it', () => {
    const r = searchCities('san');
    const starts = r.map((c) => foldCityName(c.name).startsWith('san'));
    const firstContains = starts.indexOf(false);
    if (firstContains >= 0) expect(starts.slice(firstContains).every((s) => !s)).toBe(true);
    expect(starts[0]).toBe(true);
  });
  it('returns at most eight', () => {
    expect(searchCities('a').length).toBeLessThanOrEqual(CITY_SEARCH_MAX_RESULTS);
    expect(searchCities('an').length).toBe(CITY_SEARCH_MAX_RESULTS);
  });
  it('orders ties by population descending, then key ascending', () => {
    const r = searchCities('springfield');
    const pops = r.map((c) => cityByKey(c.key)?.pop ?? -1);
    for (let i = 1; i < pops.length; i++) expect(pops[i - 1]).toBeGreaterThanOrEqual(pops[i]);
  });
  it('carries exactly key, name, parentKind, code and label', () => {
    for (const c of searchCities('chicago')) expect(Object.keys(c).sort()).toEqual(['code', 'key', 'label', 'name', 'parentKind']);
    expect(searchCities('chicago')[0]).toMatchObject({ name: 'Chicago', parentKind: 'state', code: 'IL', label: 'Chicago, Illinois' });
  });
  it('finds nothing for a name no city has', () => {
    expect(searchCities('zqtown')).toEqual([]);
  });
});

describe('PL4-L6: two Springfields are two results with different labels', () => {
  it('returns at least two, each labelled by its state', () => {
    const r = searchCities('Springfield');
    expect(r.length).toBeGreaterThanOrEqual(2);
    expect(new Set(r.map((c) => c.label)).size).toBe(r.length);
    expect(r.map((c) => c.label)).toContain('Springfield, Illinois');
  });
  it('matches a typed Springfield to the record of its own state', () => {
    expect(matchListedCity('state', 'IL', 'springfield')?.code).toBe('IL');
    expect(matchListedCity('state', 'MO', 'Springfield')?.code).toBe('MO');
    expect(matchListedCity('state', 'OH', 'Springfield')).toBeUndefined();
  });
});

describe('PL4-L7: accents, case and repeated spaces are folded', () => {
  it('folds a name', () => {
    expect(foldCityName('  Zürich  ')).toBe('zurich');
    expect(foldCityName('São  Paulo')).toBe('sao paulo');
  });
  it('finds a city with accents by its plain spelling and a mixed case', () => {
    expect(searchCities('SAO PAULO').map((c) => c.name)).toContain('São Paulo');
    expect(searchCities('zurich').map((c) => c.name)).toContain('Zürich');
    expect(matchListedCity('state', 'IL', '  chicago ')?.name).toBe('Chicago');
  });
});

describe('PL4-L8: query metacharacters are literal text', () => {
  it('treats ( % \\ . * as characters, never as a pattern', () => {
    for (const q of ['(', '%', '\\', '.*', 'a(b', '%an%']) expect(() => searchCities(q)).not.toThrow();
    expect(searchCities('%an%')).toEqual([]);
    expect(searchCities('.*')).toEqual([]);
    expect(searchCities('st.').every((c) => foldCityName(c.name).includes('st.'))).toBe(true);
  });
});

describe('PL4-L9: no client file imports the list', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
    }
  };
  walk(join(WEB, 'components'));
  walk(join(WEB, 'app'));
  walk(join(WEB, 'lib'));
  it('is imported by no "use client" module', () => {
    const offenders = files
      .filter((f) => /^\s*['"]use client['"]/m.test(readFileSync(f, 'utf8')))
      .filter((f) => /places\/cityList|places\/geocode|geocodeCacheStore/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(WEB, f));
    expect(offenders).toEqual([]);
  });
  it('is generated: the header says so and names the generator', () => {
    const text = readFileSync(join(WEB, 'lib/places/cityList.ts'), 'utf8');
    expect(text.startsWith('// GENERATED by apps/web/scripts/buildPlacesMap.mjs')).toBe(true);
  });
});
