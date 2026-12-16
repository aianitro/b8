// PL1 contract tests, cases PL1-C1 to PL1-C7 (plan/tasks/PL1-visited-places/SPEC.md). Pure: no
// database, no clock, no network.

import { describe, expect, it } from 'vitest';
import {
  PIN_PALETTE,
  PIN_PALETTE_KEYS,
  PLACE_COUNTRY_COUNT,
  PLACE_PARK_COUNT,
  PLACE_STATE_COUNT,
  PlaceCodeSchema,
  PlaceCountsSchema,
  PlaceMemberPatchRequestSchema,
  PlaceMemberPatchResponseSchema,
  PlaceMemberSchema,
  PlaceVisitDeleteResponseSchema,
  PlaceVisitPutRequestSchema,
  PlaceVisitPutResponseSchema,
  PlaceVisitSchema,
  PlacesResponseSchema,
  isPlaceInCatalog,
  pinInitial,
  placeLookup,
  placeYearProblem,
} from './places';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from './placesCatalog';

const has = (list: readonly { code: string }[], code: string) => list.some((e) => e.code === code);
const collator = new Intl.Collator('en');

describe('PL1-C1 catalog sizes and shapes', () => {
  it('countries: 195 unique upper-case codes, names unique ignoring case, coordinates in range', () => {
    expect(PLACE_COUNTRIES).toHaveLength(195);
    expect(PLACE_COUNTRIES).toHaveLength(PLACE_COUNTRY_COUNT);
    expect(new Set(PLACE_COUNTRIES.map((e) => e.code)).size).toBe(195);
    for (const e of PLACE_COUNTRIES) {
      expect(e.code).toMatch(/^[A-Z]{2}$/);
      expect(e.name.length).toBeGreaterThan(0);
      expect(e.lat).toBeGreaterThanOrEqual(-90);
      expect(e.lat).toBeLessThanOrEqual(90);
      expect(e.lon).toBeGreaterThanOrEqual(-180);
      expect(e.lon).toBeLessThanOrEqual(180);
    }
    expect(new Set(PLACE_COUNTRIES.map((e) => e.name.toLowerCase())).size).toBe(195);
  });

  it('states: 51 unique codes, DC in, territories out', () => {
    expect(PLACE_STATES).toHaveLength(51);
    expect(PLACE_STATES).toHaveLength(PLACE_STATE_COUNT);
    expect(new Set(PLACE_STATES.map((e) => e.code)).size).toBe(51);
    expect(has(PLACE_STATES, 'DC')).toBe(true);
    for (const t of ['PR', 'GU', 'AS', 'VI', 'MP']) expect(has(PLACE_STATES, t)).toBe(false);
    for (const e of PLACE_STATES) {
      expect(e.code).toMatch(/^[A-Z]{2}$/);
      expect(Math.abs(e.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(e.lon)).toBeLessThanOrEqual(180);
    }
  });

  it('parks: 63 unique lower-case codes, each with non-empty valid states', () => {
    expect(PLACE_PARKS).toHaveLength(63);
    expect(PLACE_PARKS).toHaveLength(PLACE_PARK_COUNT);
    expect(new Set(PLACE_PARKS.map((e) => e.code)).size).toBe(63);
    const stateCodes = new Set(PLACE_STATES.map((s) => s.code));
    for (const p of PLACE_PARKS) {
      expect(p.code).toMatch(/^[a-z]{4}$/);
      expect(p.states.length).toBeGreaterThan(0);
      for (const s of p.states) expect(stateCodes.has(s) || s === 'AS' || s === 'VI').toBe(true);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
  });

  it('every coordinate has at most 4 decimals', () => {
    const decimals = (n: number) => (String(n).split('.')[1] ?? '').length;
    for (const e of [...PLACE_COUNTRIES, ...PLACE_STATES, ...PLACE_PARKS]) {
      expect(decimals(e.lat)).toBeLessThanOrEqual(4);
      expect(decimals(e.lon)).toBeLessThanOrEqual(4);
    }
  });
});

describe('PL1-C2 negative catalog membership', () => {
  it('countries contain the required codes and none of the excluded ones', () => {
    for (const c of ['GB', 'VA', 'PS', 'SS', 'MK']) expect(has(PLACE_COUNTRIES, c)).toBe(true);
    for (const c of ['UK', 'EU', 'AN', 'CS', 'SU', 'YU', 'XX', 'XK', 'TW', 'PR', 'HK', 'GL', 'AQ']) {
      expect(has(PLACE_COUNTRIES, c)).toBe(false);
    }
  });
  it('states exclude PR; parks exclude monuments, preserves, seashores and the like', () => {
    expect(has(PLACE_STATES, 'PR')).toBe(false);
    for (const c of ['muwo', 'stli', 'goga', 'bicy', 'moru', 'gett']) expect(has(PLACE_PARKS, c)).toBe(false);
  });
});

describe('PL1-C3 anchor data (1.5 degrees on each coordinate)', () => {
  // The spec's anchor list names `gaar` for Gateway Arch at 38.62, -90.19. That is a spec slip: the NPS
  // code for Gates of the Arctic is gaar, and Gateway Arch National Park is jeff. The anchor is applied to
  // jeff here, and gaar is anchored on its own location in Alaska below.
  const anchors: [string, string, number, number][] = [
    ['yell', 'WY', 44.6, -110.5],
    ['yose', 'CA', 37.85, -119.55],
    ['acad', 'ME', 44.35, -68.21],
    ['dena', 'AK', 63.33, -150.5],
    ['hale', 'HI', 20.72, -156.17],
    ['npsa', 'AS', -14.25, -170.68],
    ['viis', 'VI', 18.34, -64.74],
    ['neri', 'WV', 37.9, -81.0],
    ['jeff', 'MO', 38.62, -90.19],
    ['gaar', 'AK', 67.78, -153.3],
  ];
  for (const [code, state, lat, lon] of anchors) {
    it(`${code} is in ${state} near ${lat}, ${lon}`, () => {
      const p = placeLookup('park', code);
      expect(p).toBeDefined();
      expect(p!.states).toContain(state);
      expect(Math.abs(p!.lat - lat)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(p!.lon - lon)).toBeLessThanOrEqual(1.5);
    });
  }
  it('yellowstone lists WY first, then MT and ID', () => {
    expect(placeLookup('park', 'yell')!.states).toEqual(['WY', 'MT', 'ID']);
  });
});

describe('PL1-C4 ordering', () => {
  for (const [name, list] of [
    ['countries', PLACE_COUNTRIES],
    ['states', PLACE_STATES],
    ['parks', PLACE_PARKS],
  ] as const) {
    it(`${name} are non-decreasing by name under Intl.Collator('en')`, () => {
      for (let i = 1; i < list.length; i++) {
        expect(
          collator.compare(list[i - 1].name, list[i].name),
          `${list[i - 1].name} before ${list[i].name}`,
        ).toBeLessThanOrEqual(0);
      }
    });
  }
});

describe('PL1-C5 requests', () => {
  it('put request accepts null and the year bounds', () => {
    for (const year of [null, 1900, 2001, 2100]) {
      expect(PlaceVisitPutRequestSchema.safeParse({ year }).success).toBe(true);
    }
  });
  it('put request refuses everything else', () => {
    const bad: unknown[] = [
      {},
      { year: 0 },
      { year: 1899 },
      { year: 2101 },
      { year: 2001.5 },
      { year: '2001' },
      { year: 2001, extra: 1 },
      { year: undefined },
    ];
    for (const body of bad) expect(PlaceVisitPutRequestSchema.safeParse(body).success).toBe(false);
  });
  it('patch request accepts each palette key and refuses the rest', () => {
    for (const k of PIN_PALETTE_KEYS) {
      expect(PlaceMemberPatchRequestSchema.safeParse({ pinColor: k }).success).toBe(true);
    }
    const bad: unknown[] = [
      { pinColor: 'chartreuse' },
      { pinColor: 'Blue' },
      { pinColor: '' },
      {},
      { pinColor: 'blue', extra: 1 },
    ];
    for (const body of bad) expect(PlaceMemberPatchRequestSchema.safeParse(body).success).toBe(false);
  });
  it('placeYearProblem takes the current year as a parameter', () => {
    expect(placeYearProblem(2030, 2030)).toBeNull();
    expect(placeYearProblem(2031, 2030)).not.toBeNull();
    expect(placeYearProblem(null, 2030)).toBeNull();
    expect(placeYearProblem(0, 2030)).not.toBeNull();
    expect(placeYearProblem(1900, 2030)).toBeNull();
    expect(placeYearProblem(1899, 2030)).not.toBeNull();
    expect(placeYearProblem(2099, 2099)).toBeNull();
    expect(placeYearProblem(2001.5, 2030)).not.toBeNull();
    expect(placeYearProblem(2101, 2200)).not.toBeNull();
  });
});

describe('PL1-C6 code check', () => {
  it('country', () => {
    const s = PlaceCodeSchema('country');
    expect(s.safeParse('FR').success).toBe(true);
    for (const c of ['fr', 'FRA', 'ZZ', '']) expect(s.safeParse(c).success).toBe(false);
  });
  it('state', () => {
    const s = PlaceCodeSchema('state');
    expect(s.safeParse('DC').success).toBe(true);
    expect(s.safeParse('PR').success).toBe(false);
  });
  it('park', () => {
    const s = PlaceCodeSchema('park');
    expect(s.safeParse('yell').success).toBe(true);
    for (const c of ['YELL', 'muwo']) expect(s.safeParse(c).success).toBe(false);
  });
  it('a kind outside the three is refused', () => {
    expect(isPlaceInCatalog('city', 'FR')).toBe(false);
    expect(isPlaceInCatalog('country', 'FR')).toBe(true);
  });
  it('lookup returns the entry or undefined', () => {
    expect(placeLookup('country', 'FR')?.name).toBe('France');
    expect(placeLookup('country', 'fr')).toBeUndefined();
    expect(placeLookup('state', 'PR')).toBeUndefined();
  });
});

describe('PL1-C7 responses are strict', () => {
  const counts = { countries: 1, states: 0, parks: 2 };
  const member = { id: 1, displayName: 'ZQPL1 Alice', pinColor: 'blue', counts };
  const visit = { memberId: 1, kind: 'country', code: 'FR', year: null };

  it('accepts well-formed payloads', () => {
    expect(PlaceCountsSchema.safeParse(counts).success).toBe(true);
    expect(PlaceMemberSchema.safeParse(member).success).toBe(true);
    expect(PlaceVisitSchema.safeParse(visit).success).toBe(true);
    expect(PlaceVisitSchema.safeParse({ ...visit, year: 2001 }).success).toBe(true);
    expect(PlacesResponseSchema.safeParse({ members: [member], visits: [visit] }).success).toBe(true);
    expect(PlaceVisitPutResponseSchema.safeParse({ visit, counts }).success).toBe(true);
    expect(PlaceVisitDeleteResponseSchema.safeParse({ removed: false, counts }).success).toBe(true);
    expect(PlaceMemberPatchResponseSchema.safeParse({ id: 1, pinColor: 'pink' }).success).toBe(true);
  });
  it('refuses an extra key on a member, visit or counts object', () => {
    expect(PlaceCountsSchema.safeParse({ ...counts, cities: 0 }).success).toBe(false);
    expect(PlaceMemberSchema.safeParse({ ...member, userId: 7 }).success).toBe(false);
    expect(PlaceVisitSchema.safeParse({ ...visit, note: 'x' }).success).toBe(false);
    expect(PlaceMemberPatchResponseSchema.safeParse({ id: 1, pinColor: 'pink', name: 'x' }).success).toBe(false);
    expect(PlaceVisitDeleteResponseSchema.safeParse({ removed: true, counts, extra: 1 }).success).toBe(false);
  });
  it('counts are non-negative integers, never null or text', () => {
    for (const bad of [null, '1', -1, 1.5]) {
      expect(PlaceCountsSchema.safeParse({ ...counts, parks: bad }).success).toBe(false);
    }
    expect(PlaceCountsSchema.safeParse({ countries: 0, states: 0, parks: 0 }).success).toBe(true);
  });
  it('pinColor is a palette key and year is an integer or null', () => {
    expect(PlaceMemberSchema.safeParse({ ...member, pinColor: 'chartreuse' }).success).toBe(false);
    expect(PlaceMemberSchema.safeParse({ ...member, pinColor: null }).success).toBe(false);
    for (const bad of [0, 1899, 2.5, '2001', undefined]) {
      expect(PlaceVisitSchema.safeParse({ ...visit, year: bad }).success).toBe(false);
    }
  });
  it('a visit whose code is not in its catalog is not a valid response visit', () => {
    expect(PlaceVisitSchema.safeParse({ ...visit, code: 'ZZ' }).success).toBe(false);
    expect(PlaceVisitSchema.safeParse({ ...visit, kind: 'state', code: 'PR' }).success).toBe(false);
  });
  it('the palette has 8 entries in the S7 order with unique keys and hexes', () => {
    expect(PIN_PALETTE.map((p) => p.key)).toEqual(['blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink']);
    expect(PIN_PALETTE.map((p) => p.key)).toEqual([...PIN_PALETTE_KEYS]);
    expect(new Set(PIN_PALETTE.map((p) => p.hex)).size).toBe(8);
    for (const p of PIN_PALETTE) {
      expect(p.hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(p.ink).toMatch(/^#[0-9a-f]{6}$/);
      expect(p.label.length).toBeGreaterThan(0);
    }
  });
});

describe('pinInitial', () => {
  it('takes the first code point, upper-cased, never half a surrogate pair', () => {
    expect(pinInitial('Daniil')).toBe('D');
    expect(pinInitial('élodie')).toBe('É');
    expect(pinInitial('ZQPL1 Alice')).toBe('Z');
    expect(pinInitial('😀 Sam')).toBe('😀');
    expect(pinInitial('')).toBe('?');
  });
});
