// PS-1 to PS-12 (plan/tasks/TR1ac-one-place-search/SPEC.md "Named test cases", R8, fixed details 1 to 4): the pure part
// of the one "Add a place" search — folding, catalog matching and order, the merge with the server's city rows, the cap,
// and the arrow keys. The component renders exactly these rows, so what is asserted here is what the page lists.
//
// FABRICATED: every city below is a made-up `Zq…`/`Spring…` entry with invented keys; nothing is asked of the server.
// The catalog is the real contracts catalog (public place names, not household data), and the prefixes the ordering
// tests use are found in it by the test itself rather than hard-coded.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import type { CitySearchResult } from '@b8/contracts/travelCities';
import { PLACE_SEARCH_MAX_ROWS, foldForSearch, mergePlaceResults, nextActive, searchCatalog } from './placeSearch';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const city = (name: string, label: string, i: number): CitySearchResult =>
  ({ key: `s:IL:${4000 + i}:-${8900 + i}`, name, parentKind: 'state', code: 'IL', label });

describe('PS-1: folding', () => {
  it('removes accents and case, collapses and trims whitespace, keeps punctuation', () => {
    expect(foldForSearch('Curaçao')).toBe('curacao');
    expect(foldForSearch('CURACAO')).toBe('curacao');
    expect(foldForSearch("  Côte   d'Ivoire ")).toBe("cote d'ivoire");
    expect(foldForSearch('Trinidad & Tobago')).toBe('trinidad & tobago');
  });
});

describe('PS-2: prefix hits before contains hits', () => {
  it("'fra': the first hit is France, strength 0", () => {
    const hits = searchCatalog('fra');
    expect(hits[0].key).toBe('country:FR');
    expect(hits[0].strength).toBe(0);
  });
  it('on a query with both strengths every strength-0 hit precedes every strength-1 hit', () => {
    // 'an' (found to have both in the catalog: names starting with it, and names holding it inside).
    const hits = searchCatalog('an');
    const firstWeak = hits.findIndex((h) => h.strength === 1);
    expect(firstWeak).toBeGreaterThan(0);
    expect(hits.slice(0, firstWeak).every((h) => h.strength === 0)).toBe(true);
    expect(hits.slice(firstWeak).every((h) => h.strength === 1)).toBe(true);
  });
  it('a name that only contains the query inside is strength 1, one that starts with it strength 0', () => {
    const all = [...PLACE_COUNTRIES, ...PLACE_STATES, ...PLACE_PARKS];
    const inner = all.find((p) => { const f = foldForSearch(p.name); return f.includes('an') && !f.startsWith('an'); });
    const lead = all.find((p) => foldForSearch(p.name).startsWith('an'));
    expect(inner).toBeDefined();
    expect(lead).toBeDefined();
    const hits = searchCatalog('an');
    expect(hits.find((h) => h.name === inner!.name)?.strength).toBe(1);
    expect(hits.find((h) => h.name === lead!.name)?.strength).toBe(0);
    for (const h of hits) expect(h.strength, h.name).toBe(foldForSearch(h.name).startsWith('an') ? 0 : 1);
  });
});

describe('PS-3: accents and kinds', () => {
  it("'curacao' finds the territory Curaçao, and every hit is a catalog kind with the catalog's code", () => {
    const hits = searchCatalog('curacao');
    expect(hits.map((h) => h.key)).toContain('territory:CW');
    for (const h of hits) {
      expect(['country', 'territory', 'state', 'park']).toContain(h.kind);
      expect(h.key).toBe(`${h.kind}:${h.code}`);
    }
    expect(searchCatalog('cote d').map((h) => h.key)).toContain('country:CI');
  });
});

describe('PS-4: one character is enough; blank is nothing', () => {
  it('searchCatalog', () => {
    expect(searchCatalog('j').length).toBeGreaterThan(0);
    expect(searchCatalog('')).toEqual([]);
    expect(searchCatalog('   ')).toEqual([]);
    expect(mergePlaceResults('   ', [])).toEqual([]);
  });
});

describe('PS-5: inside one strength, countries and territories, then states, then parks, each by name', () => {
  it('on a prefix the catalog shares between a country, a state and a park', () => {
    const starts = (list: readonly { name: string }[], p: string) => list.some((x) => foldForSearch(x.name).startsWith(p));
    const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
    const prefix = letters.find((l) => starts(PLACE_COUNTRIES, l) && starts(PLACE_STATES, l) && starts(PLACE_PARKS, l));
    expect(prefix).toBeDefined();
    const strong = searchCatalog(prefix!).filter((h) => h.strength === 0);
    const group = (k: string) => (k === 'country' || k === 'territory' ? 0 : k === 'state' ? 1 : 2);
    const groups = strong.map((h) => group(h.kind));
    expect(groups).toEqual([...groups].sort((a, b) => a - b));
    expect(new Set(groups)).toEqual(new Set([0, 1, 2]));
    for (const g of [0, 1, 2]) {
      const names = strong.filter((h) => group(h.kind) === g).map((h) => h.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    }
  });
});

describe('PS-6: the code is never matched', () => {
  it("'FR' returns only names holding 'fr'", () => {
    const hits = searchCatalog('FR');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(foldForSearch(h.name), h.name).toContain('fr');
  });
  it('a code that is in no name finds nothing', () => {
    // CW (Curaçao), 'cw' appears in no catalog name.
    expect(searchCatalog('cw')).toEqual([]);
  });
});

describe('PS-7: Antarctica is a territory, never a country', () => {
  it('searchCatalog', () => {
    const hits = searchCatalog('antarctica');
    expect(hits.find((h) => h.key === 'territory:AQ')?.kind).toBe('territory');
    expect(hits.some((h) => h.key === 'country:AQ')).toBe(false);
  });
});

describe('PS-8: the merge by strength, catalog first, cities in the server order', () => {
  it("'spring' with fabricated cities", () => {
    const cities = [
      city('Springzq', 'Springzq, Illinois', 1),
      city('Zqville', 'Zqville (Springzq), Illinois', 2),
      city('Springzqa', 'Springzqa, Illinois', 3),
      city('Zqtown', 'Zqtown Springs, Illinois', 4),
    ];
    const rows = mergePlaceResults('spring', cities);
    const catalog = searchCatalog('spring');
    const expected = [
      ...catalog.filter((h) => h.strength === 0).map((h) => h.key),
      'city:s:IL:4001:-8901', 'city:s:IL:4003:-8903',
      ...catalog.filter((h) => h.strength === 1).map((h) => h.key),
      'city:s:IL:4002:-8902', 'city:s:IL:4004:-8904',
    ].slice(0, PLACE_SEARCH_MAX_ROWS);
    expect(rows.map((r) => r.key)).toEqual(expected);
    expect(rows.filter((r) => r.type === 'city').map((r) => r.strength)).toEqual([0, 0, 1, 1].slice(0, rows.filter((r) => r.type === 'city').length));
  });
  it('a catalog row comes before a city row of the same strength', () => {
    const rows = mergePlaceResults('fra', [city('Frazq', 'Frazq, Illinois', 1)]);
    expect(rows.map((r) => r.key).slice(0, 2)).toEqual(['country:FR', 'city:s:IL:4001:-8901']);
  });
});

describe('PS-9: the cap comes after the order', () => {
  it('twelve or more catalog hits and eight cities give exactly eight rows, the last ones dropped', () => {
    const q = 'a';
    const catalog = searchCatalog(q);
    expect(catalog.length).toBeGreaterThanOrEqual(12);
    const cities = Array.from({ length: 8 }, (_, i) => city(`Azq${i}`, `Azq${i}, Illinois`, i));
    const rows = mergePlaceResults(q, cities);
    expect(rows).toHaveLength(PLACE_SEARCH_MAX_ROWS);
    expect(PLACE_SEARCH_MAX_ROWS).toBe(8);
    const full = [
      ...catalog.filter((h) => h.strength === 0).map((h) => h.key),
      ...cities.map((c) => `city:${c.key}`),
      ...catalog.filter((h) => h.strength === 1).map((h) => h.key),
    ];
    expect(rows.map((r) => r.key)).toEqual(full.slice(0, 8));
  });
  it('with no city answer only catalog rows appear', () => {
    const rows = mergePlaceResults('a', null);
    expect(rows).toHaveLength(8);
    expect(rows.every((r) => r.type === 'catalog')).toBe(true);
  });
});

describe('PS-10: nothing matches, nothing shows', () => {
  it('no catalog hit and no cities', () => {
    expect(mergePlaceResults('zqzqzq', [])).toEqual([]);
    expect(mergePlaceResults('zqzqzq', null)).toEqual([]);
  });
});

describe('PS-11: arrow keys stop at the ends', () => {
  it('nextActive', () => {
    expect(nextActive(3, 0, 'ArrowUp')).toBe(0);
    expect(nextActive(3, 2, 'ArrowDown')).toBe(2);
    expect(nextActive(3, 0, 'ArrowDown')).toBe(1);
    expect(nextActive(3, 1, 'ArrowUp')).toBe(0);
    expect(nextActive(0, 0, 'ArrowDown')).toBe(0);
    expect(nextActive(1, 0, 'ArrowDown')).toBe(0);
  });
});

describe('PS-12: the module stays small and out of the city list', () => {
  it('imports only the catalogs and types', () => {
    const src = readFileSync(join(WEB, 'lib/places/placeSearch.ts'), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['@b8/contracts/placesCatalog', '@b8/contracts/placesTerritories', '@b8/contracts/travelCities']);
    expect(src).toContain("import type { CitySearchResult } from '@b8/contracts/travelCities';");
    expect(src).not.toMatch(/places\/cityList|places\/geocode|from 'react'|from 'next\//);
  });
});
