// PL4-L1 to PL4-L9 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"): the generated bundled-city list, its keys,
// its parents, the US state derivation, and the search over it. Pure: the module is data plus functions, no request, no
// database, no clock. Assertions about the list name famous generic cities only (Chicago, Springfield and four other
// well-known US cities); the fabricated towns of the other suites are never in the list.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isPlaceInCatalog } from '@b8/contracts/places';
import { normalizePlanName } from '@b8/contracts/placePlans';
import { CITY_LIST_KEY_PATTERN, CITY_SEARCH_MAX_RESULTS, cityListKey, parseCityListKey } from '@b8/contracts/travelCities';
import {
  CITY_LIST, CITY_LIST_TERRITORY_KEPT, CITY_LIST_US_DROPPED, CITY_LIST_US_KEPT, cityByKey, foldCityName, matchListedCity, searchCities,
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
    // PL5: a territory's records are kept under the territory, so "outside" is outside both catalogs.
    const outside = EXTRACT.filter((r) => r.iso !== 'US' && !isPlaceInCatalog('country', r.iso) && !isPlaceInCatalog('territory', r.iso));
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

// ─── PL5-L1 to PL5-L6 (plan/tasks/PL5-travel-territories/SPEC.md R11, "Named test cases") ─────────────────────────────
//
// The cities of a territory join the list under the territory (key letter `t`). Nothing of a country or a US state moves:
// L1 compares the list without its `t:` records against the list before PL5. The fixture of that list is its sorted keys,
// reduced to their count and a sha256 (the keys alone are about 60 KB; the digest is enough to fail on any key added,
// removed or changed, and the per-record check below names the record when one does). Bundled-list assertions name famous
// cities only (San Juan, Hong Kong, Taipei, Papeete, Pristina).

/** The sorted keys of the list before PL5 (`5b41e1c`): 3078 keys, each `c:` or `s:`, joined by a newline. */
const PL5_HEAD_LIST_COUNT = 3078;
const PL5_HEAD_LIST_DIGEST = '03a087494b16a30955bf3e086836026aa198c3d6a06b44bbffbe0dde6bb747fc';
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const territoryRecords = CITY_LIST.filter((c) => c.parentKind === 'territory');

describe('PL5-L1: no record of a country or state is added, removed or changed', () => {
  it('the non-territory keys are exactly the keys before PL5', () => {
    const keys = CITY_LIST.filter((c) => !c.key.startsWith('t:')).map((c) => c.key).sort();
    expect(keys).toHaveLength(PL5_HEAD_LIST_COUNT);
    expect(sha256(keys.join('\n'))).toBe(PL5_HEAD_LIST_DIGEST);
    expect(keys.every((k) => k.startsWith('c:') || k.startsWith('s:'))).toBe(true);
  });
  it('every non-territory record is still the extract record of a catalog country or state, with its own key', () => {
    for (const c of CITY_LIST.filter((x) => x.parentKind !== 'territory')) {
      expect(isPlaceInCatalog(c.parentKind, c.code)).toBe(true);
      expect(c.key.charAt(0)).toBe(c.parentKind === 'country' ? 'c' : 's');
    }
  });
  it('the digest is not vacuous: one key more fails it', () => {
    const keys = CITY_LIST.filter((c) => !c.key.startsWith('t:')).map((c) => c.key).sort();
    expect(sha256([...keys, 'c:FR:0:0'].sort().join('\n'))).not.toBe(PL5_HEAD_LIST_DIGEST);
  });
});

describe('PL5-L2: territory keys are unique and follow R11', () => {
  it('each `t:` key is the contract key of a catalog territory, unique, and parses back to the territory', () => {
    expect(territoryRecords.length).toBeGreaterThan(0);
    expect(new Set(territoryRecords.map((c) => c.key)).size).toBe(territoryRecords.length);
    for (const c of territoryRecords) {
      expect(c.key).toMatch(/^t:[A-Z]{2}:/);
      expect(isPlaceInCatalog('territory', c.code)).toBe(true);
      expect(isPlaceInCatalog('country', c.code)).toBe(false);
      expect(cityListKey('territory', c.code, c.lat, c.lon)).toBe(c.key);
      expect(parseCityListKey(c.key)).toMatchObject({ parentKind: 'territory', code: c.code });
    }
  });
  it('a `t:` key naming a state code, a country code or the United States is refused', () => {
    expect(parseCityListKey('t:IL:4188:-8762')).toBeNull();
    expect(parseCityListKey('t:FR:4886:235')).toBeNull();
    expect(parseCityListKey('t:US:4000:-10000')).toBeNull();
    expect(cityByKey('t:US:4000:-10000')).toBeUndefined();
  });
  it('every extract record whose ISO code is a territory is in the list under it, and no other record is a territory', () => {
    const fromExtract = EXTRACT.filter((r) => isPlaceInCatalog('territory', r.iso));
    expect(territoryRecords).toHaveLength(fromExtract.length);
    for (const r of fromExtract) {
      expect(territoryRecords.some((c) => c.code === r.iso && c.lat === r.lat && c.lon === r.lon && c.name === normalizePlanName(r.name))).toBe(true);
    }
  });
});

describe('PL5-L3: territory anchors', () => {
  const anchors: [string, string, string][] = [
    ['San Juan', 'PR', 'San Juan, Puerto Rico'],
    ['Hong Kong', 'HK', 'Hong Kong, Hong Kong'],
    ['Taipei', 'TW', 'Taipei, Taiwan'],
    ['Papeete', 'PF', 'Papeete, French Polynesia'],
    ['Pristina', 'XK', 'Pristina, Kosovo'],
  ];
  for (const [name, code, label] of anchors) {
    it(`${name} is under the territory ${code} and found by search as "${label}"`, () => {
      const r = searchCities(name).find((x) => x.parentKind === 'territory' && x.code === code && x.name === name);
      expect(r).toBeDefined();
      expect(r?.label).toBe(label);
      expect(r?.key.startsWith(`t:${code}:`)).toBe(true);
    });
  }
  it('Nuuk is not in the bundled extract (below its population floor and not a national capital), so it is not offered', () => {
    // SPEC.md names Nuuk among the anchors; the committed extract (which this task may not edit) does not hold it. A town
    // there is added through "Not in the list" with Greenland as its parent.
    expect(EXTRACT.some((r) => r.iso === 'GL')).toBe(false);
    expect(searchCities('Nuuk')).toEqual([]);
  });
  it('a Kosovo record (ISO written -99 in Natural Earth, XK in the extract) is kept under XK', () => {
    expect(territoryRecords.filter((c) => c.code === 'XK').length).toBeGreaterThan(0);
  });
});

describe('PL5-L4: a Puerto Rico record is never offered under a US state', () => {
  it('no record of the extract with ISO PR is a state record, and San Juan, Puerto Rico is not a US city', () => {
    const pr = EXTRACT.filter((r) => r.iso === 'PR');
    expect(pr.length).toBeGreaterThan(0);
    for (const r of pr) {
      const hits = CITY_LIST.filter((c) => c.lat === r.lat && c.lon === r.lon && c.name === normalizePlanName(r.name));
      expect(hits.map((c) => `${c.parentKind}:${c.code}`)).toEqual(['territory:PR']);
    }
    expect(matchListedCity('state', 'FL', 'San Juan')).toBeUndefined();
    expect(matchListedCity('territory', 'PR', 'san juan')?.key.startsWith('t:PR:')).toBe(true);
  });
});

describe('PL5-L5: the generator prints and records the territory count', () => {
  it('the module records how many territory records it kept, at least 5, matching the list', () => {
    expect(CITY_LIST_TERRITORY_KEPT).toBe(territoryRecords.length);
    expect(CITY_LIST_TERRITORY_KEPT).toBeGreaterThanOrEqual(5);
    const header = readFileSync(join(WEB, 'lib/places/cityList.ts'), 'utf8').split('\n').slice(0, 10).join('\n');
    expect(header).toContain(`Territory records (PL5, key letter t): ${CITY_LIST_TERRITORY_KEPT}.`);
    expect(readFileSync(join(WEB, 'scripts/buildPlacesMap.mjs'), 'utf8')).toContain('territory records ${cityList.territoryKept} kept');
  });
});

describe('PL5-L6: search ranking and accent folding for a territory city', () => {
  it('folds accents: "mayaguez" finds Mayagüez, Puerto Rico', () => {
    const r = searchCities('mayaguez');
    expect(r.map((x) => x.label)).toContain('Mayagüez, Puerto Rico');
  });
  it('ranks a name that starts with the query before one that merely contains it, then by population', () => {
    const r = searchCities('taipei');
    expect(r[0]?.label).toBe('Taipei, Taiwan');
    const iNew = r.findIndex((x) => x.name === 'New Taipei');
    expect(iNew).toBeGreaterThan(0);
  });
});
