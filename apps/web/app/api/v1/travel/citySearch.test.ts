// PL4 — `GET /api/v1/travel/cities/search` through the real handler (PL4-S1 to S8, plan/tasks/PL4-travel-cities/SPEC.md
// acceptance #12): auth, the length rule on `q`, the exact reply keys with no coordinates, two Springfields, prefix before
// contains, an empty answer, and metacharacters as plain text. The route reads the bundled list only, never the database's
// trips and never the geocoder; the global fetch is a trap that fails any case that would reach a network.
//
// Auth comes from `../trips/travelTestKit.ts`. Assertions about the list use famous generic cities only.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { CitySearchResponseSchema, type CitySearchResponse } from '@b8/contracts/travelCities';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';
import * as searchRoute from './cities/search/route';

let auth: ConversionAuth;
let fetched = 0;

beforeAll(async () => {
  vi.stubGlobal('fetch', () => { fetched += 1; throw new Error('unstubbed network call'); });
  auth = await conversionAuth('zqpl4 search');
}, 60_000);
afterAll(async () => {
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
  expect(fetched).toBe(0);
});

async function get(q: string | null, who: { bearer: string } | null): Promise<{ status: number; text: string; body: { data?: unknown; error?: { code: string } } }> {
  const query = q === null ? '' : `?q=${encodeURIComponent(q)}`;
  const headers: Record<string, string> = { host: 'localhost:3000', ...(who === null ? {} : bearer(who.bearer)) };
  const r = await searchRoute.GET(new NextRequest(`${ORIGIN}/api/v1/travel/cities/search${query}`, { headers }));
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const search = async (q: string): Promise<CitySearchResponse> => {
  const r = await get(q, auth.read);
  expect(r.status, r.text).toBe(200);
  return apiSuccessResponseSchema(CitySearchResponseSchema).parse(r.body).data;
};

describe('PL4-S1: no credential', () => {
  it('is 401', async () => {
    expect((await get('Chicago', null)).status).toBe(401);
  });
});

describe('PL4-S2: a read-scope token', () => {
  it('may search, and a full token gets the same answer', async () => {
    const read = await get('Chicago', auth.read);
    expect(read.status).toBe(200);
    expect((await get('Chicago', auth.full)).text).toBe(read.text);
  });
});

describe('PL4-S3: q must be 2 to 60 characters after trimming', () => {
  it('refuses 0, 1 and 61 characters, and a 1-character q padded with spaces', async () => {
    for (const q of [null, '', 'C', '  C  ', 'C'.repeat(61)]) {
      const r = await get(q, auth.read);
      expect(r.status, String(q)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
    }
  });
  it('accepts 2 and 60', async () => {
    expect((await get('Ch', auth.read)).status).toBe(200);
    expect((await get('C'.repeat(60), auth.read)).status).toBe(200);
  });
});

describe('PL4-S4: the reply keys, and no coordinates or population', () => {
  it('has exactly key, name, parentKind, code, label', async () => {
    const r = await get('Springfield', auth.read);
    expect(r.text).not.toMatch(/"lat"|"lon"|"pop"|"population"/);
    const data = apiSuccessResponseSchema(CitySearchResponseSchema).parse(r.body).data;
    expect(Object.keys(data)).toEqual(['cities']);
    for (const c of data.cities) expect(Object.keys(c).sort()).toEqual(['code', 'key', 'label', 'name', 'parentKind']);
  });
});

describe('PL4-S5: two Springfields', () => {
  it('returns at least two with distinct labels', async () => {
    const { cities } = await search('Springfield');
    expect(cities.length).toBeGreaterThanOrEqual(2);
    expect(new Set(cities.map((c) => c.label)).size).toBe(cities.length);
    expect(cities.map((c) => c.label)).toContain('Springfield, Illinois');
  });
});

describe('PL4-S6: prefix before contains', () => {
  it('ranks Chicago first for "chi" and keeps every prefix match ahead of any inner match', async () => {
    const { cities } = await search('chi');
    expect(cities[0].name).toBe('Chicago');
    const prefix = cities.map((c) => c.name.toLowerCase().startsWith('chi'));
    const firstInner = prefix.indexOf(false);
    if (firstInner >= 0) expect(prefix.slice(firstInner).every((p) => !p)).toBe(true);
    expect(cities.length).toBeLessThanOrEqual(8);
  });
});

describe('PL4-S7: no match', () => {
  it('is 200 with an empty list', async () => {
    expect(await search('Zqtownzz')).toEqual({ cities: [] });
  });
});

describe('PL4-S8: metacharacters are literal', () => {
  it('treats %, \\ and ( as text', async () => {
    for (const q of ['%%', '\\\\', '((', 'a%', '_%']) {
      expect(await search(q)).toEqual({ cities: [] });
    }
  });
});
