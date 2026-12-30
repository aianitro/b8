// PL4-G1 to PL4-G20 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"): the geocoder module. Every case runs on an
// injected stub fetch (which counts its calls), an injected timer and, for the gate, an injected clock and sleep, so no
// case waits real time and none reaches a network: the global `fetch` is replaced by a trap that throws, so a request
// that misses its stub fails the test instead of leaving the machine.
//
// FABRICATED TOWNS ONLY: "Zqtown" and "Zqville" (and "Zqürich" for the accent fold). No contact address appears anywhere.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GEOCODE_CALLS_PER_REQUEST, GEOCODE_GAP_MS, GEOCODER_USER_AGENT, acceptGeocodeResult, createGeocodeGate, geocodeCity,
  geocodeRequestUrl, lookupUnlistedCities, outcomeOfBody, roundCoordinate,
  type CachedGeocode, type CityParent, type GeocodeCache, type GeocodeFetch, type GeocodeTimer,
} from './geocode';

const IL: CityParent = { parentKind: 'state', code: 'IL' };
const FR: CityParent = { parentKind: 'country', code: 'FR' };
const ISRAEL: CityParent = { parentKind: 'country', code: 'IL' };

/** A result Nominatim might return for a town in Illinois; `over` changes any part. */
function result(over: Record<string, unknown> = {}, address: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    place_id: 1, lat: '41.5123456', lon: '-87.6123444', category: 'place', type: 'town', name: 'Zqtown',
    address: { town: 'Zqtown', state: 'Illinois', 'ISO3166-2-lvl4': 'US-IL', country: 'United States', country_code: 'us', ...address },
    ...over,
  };
}

interface Call { url: string; init: RequestInit }

/** A counting stub fetch: each call is recorded and answered by `answer`. */
function stub(answer: (call: Call) => Response | Promise<Response>): GeocodeFetch & { calls: Call[] } {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer({ url, init });
  }) as GeocodeFetch & { calls: Call[] };
  f.calls = calls;
  return f;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** A timer that never fires: the timeout is not part of the case. */
const never: GeocodeTimer = () => () => {};

/** An in-memory cache that counts reads and writes. */
function memoryCache(): GeocodeCache & { rows: Map<string, CachedGeocode>; writes: number } {
  const rows = new Map<string, CachedGeocode>();
  const key = (p: CityParent, n: string) => `${p.parentKind} ${p.code} ${n.toLowerCase()}`;
  const cache = {
    rows, writes: 0,
    async read(p: CityParent, n: string) { return rows.get(key(p, n)) ?? null; },
    async write(p: CityParent, n: string, a: CachedGeocode) { cache.writes += 1; if (!rows.has(key(p, n))) rows.set(key(p, n), a); },
  };
  return cache;
}

/** A gate on a fake clock: `sleep` advances the clock instantly and records how long it was asked to wait. */
function fakeGate() {
  const clock = { t: 5000, slept: [] as number[] };
  const gate = createGeocodeGate({ now: () => clock.t, sleep: async (ms) => { clock.slept.push(ms); clock.t += ms; } });
  return { clock, gate };
}

beforeEach(() => {
  // The trap: any request that does not go through a stub throws.
  vi.stubGlobal('fetch', () => { throw new Error('unstubbed network call'); });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PL4-G1: the exact query key set and values', () => {
  it('for a state parent', () => {
    const url = new URL(geocodeRequestUrl(IL, 'Zqtown'));
    expect(`${url.origin}${url.pathname}`).toBe('https://nominatim.openstreetmap.org/search');
    expect([...url.searchParams.keys()].sort()).toEqual(['accept-language', 'addressdetails', 'city', 'countrycodes', 'format', 'limit', 'state']);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      format: 'jsonv2', addressdetails: '1', limit: '5', 'accept-language': 'en', countrycodes: 'us', city: 'Zqtown', state: 'Illinois',
    });
  });
  it('for a country parent (no state key; Israel, not Illinois, for country IL)', () => {
    expect(Object.fromEntries(new URL(geocodeRequestUrl(FR, 'Zqville')).searchParams)).toEqual({
      format: 'jsonv2', addressdetails: '1', limit: '5', 'accept-language': 'en', countrycodes: 'fr', city: 'Zqville',
    });
    expect(Object.fromEntries(new URL(geocodeRequestUrl(ISRAEL, 'Zqtown')).searchParams).countrycodes).toBe('il');
  });
  it('sends one GET with redirects not followed', async () => {
    const f = stub(() => json([]));
    await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].init.method).toBe('GET');
    expect(f.calls[0].init.redirect).toBe('manual');
  });
});

describe('PL4-G2: the User-Agent, and no contact anywhere', () => {
  it('is exactly the application name and version', async () => {
    const f = stub(() => json([]));
    await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never });
    const headers = new Headers(f.calls[0].init.headers);
    expect(headers.get('user-agent')).toBe('b8-travel-geocoder/1.0');
    expect(GEOCODER_USER_AGENT).toBe('b8-travel-geocoder/1.0');
    for (const [, value] of headers) {
      expect(value).not.toMatch(/@|https?:|mailto/i);
    }
    expect([...headers.keys()].sort()).toEqual(['accept', 'user-agent']);
  });
});

describe('PL4-G3: one request start per 1000 ms on the injected clock', () => {
  it('spaces two back-to-back lookups by the gap, start to start', async () => {
    const { clock, gate } = fakeGate();
    const starts: number[] = [];
    const f = stub(() => { starts.push(clock.t); return json([]); });
    const cache = memoryCache();
    await Promise.all([
      lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never }),
      lookupUnlistedCities([{ ...IL, name: 'Zqville' }], { cache, gate, fetch: f, timer: never }),
    ]);
    expect(starts).toHaveLength(2);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(GEOCODE_GAP_MS);
  });
  it('does not wait when the gap has already passed', async () => {
    const { clock, gate } = fakeGate();
    const f = stub(() => json([]));
    const cache = memoryCache();
    await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never });
    clock.t += 1500;
    await lookupUnlistedCities([{ ...IL, name: 'Zqville' }], { cache, gate, fetch: f, timer: never });
    expect(clock.slept).toEqual([]);
  });
  it('measures from the previous START, not from its end', async () => {
    const { clock, gate } = fakeGate();
    const starts: number[] = [];
    // The first response takes 600 ms of clock; the second start may come 400 ms after that end.
    const f = stub(() => { starts.push(clock.t); if (starts.length === 1) clock.t += 600; return json([]); });
    const cache = memoryCache();
    await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }, { ...IL, name: 'Zqville' }], { cache, gate, fetch: f, timer: never });
    expect(starts[1] - starts[0]).toBe(GEOCODE_GAP_MS);
    expect(clock.slept).toEqual([400]);
  });
});

describe('PL4-G4: a valid result is accepted and rounded once to 5 places', () => {
  it('stores latitude first, rounded half away from zero from the text', async () => {
    const f = stub(() => json([result()]));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'found', lat: 41.51235, lon: -87.61234 });
  });
  it('rounds from the decimal text, never a float product', () => {
    expect(roundCoordinate('1.000005')).toBe(1.00001);
    expect(roundCoordinate('-1.000005')).toBe(-1.00001);
    expect(roundCoordinate('41.5')).toBe(41.5);
    expect(roundCoordinate('-0.000004')).toBe(0);
    expect(Object.is(roundCoordinate('-0.000004'), -0)).toBe(false);
  });
});

describe('PL4-G5: a result in another country is refused', () => {
  it('needs the parent country', () => {
    expect(acceptGeocodeResult(result({}, { country_code: 'ca', 'ISO3166-2-lvl4': undefined }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({}, { country_code: 'fr', 'ISO3166-2-lvl4': undefined }), FR, 'Zqtown')).not.toBeNull();
    // Israel, not Illinois: a US answer for the country IL is refused.
    expect(acceptGeocodeResult(result(), ISRAEL, 'Zqtown')).toBeNull();
  });
});

describe('PL4-G6: a result in another US state is refused', () => {
  it('compares the ISO state code', () => {
    expect(acceptGeocodeResult(result({}, { 'ISO3166-2-lvl4': 'US-OH', state: 'Illinois' }), IL, 'Zqtown')).toBeNull();
  });
});

describe('PL4-G7: the state name is the fallback only when the ISO code is absent', () => {
  it('falls back to address.state, ignoring case', () => {
    const noIso = result({}, { 'ISO3166-2-lvl4': undefined });
    delete (noIso.address as Record<string, unknown>)['ISO3166-2-lvl4'];
    expect(acceptGeocodeResult(noIso, IL, 'Zqtown')).not.toBeNull();
    const lower = { ...noIso, address: { ...(noIso.address as object), state: 'illinois' } };
    expect(acceptGeocodeResult(lower, IL, 'Zqtown')).not.toBeNull();
    const other = { ...noIso, address: { ...(noIso.address as object), state: 'Ohio' } };
    expect(acceptGeocodeResult(other, IL, 'Zqtown')).toBeNull();
    const none = { ...noIso, address: { ...(noIso.address as object), state: undefined } };
    expect(acceptGeocodeResult(none, IL, 'Zqtown')).toBeNull();
  });
});

describe('PL4-G8: only a place or a boundary is a town', () => {
  it('refuses a road, a shop, a building', () => {
    for (const category of ['highway', 'shop', 'building', 'amenity', undefined]) {
      expect(acceptGeocodeResult(result({ category }), IL, 'Zqtown')).toBeNull();
    }
    expect(acceptGeocodeResult(result({ category: 'boundary' }), IL, 'Zqtown')).not.toBeNull();
  });
});

describe('PL4-G9: the name must be the town, not contain it', () => {
  it('refuses a different name and a longer one', () => {
    expect(acceptGeocodeResult(result({ name: 'Zqville' }, { town: 'Zqville' }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ name: 'Zqtown Road' }, { town: 'Zqtown Heights' }), IL, 'Zqtown')).toBeNull();
  });
  it('accepts the name in any of the settlement fields', () => {
    for (const field of ['city', 'town', 'village', 'hamlet', 'municipality']) {
      const r = result({ name: 'Something else' }, { town: undefined, [field]: 'Zqtown' });
      expect(acceptGeocodeResult(r, IL, 'Zqtown')).not.toBeNull();
    }
  });
});

describe('PL4-G10: impossible coordinates are refused', () => {
  it('refuses null island, out of range and non-numeric values', () => {
    expect(acceptGeocodeResult(result({ lat: '0', lon: '0' }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ lat: '91', lon: '-87.6' }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ lat: '41.5', lon: '181' }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ lat: 'north', lon: '-87.6' }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ lat: undefined }), IL, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({ lat: '1e3' }), IL, 'Zqtown')).toBeNull();
  });
});

describe('PL4-G11: the first accepting result is used, in the order returned', () => {
  it('skips a failing first result and takes the third, not the later fourth', () => {
    const body = [
      result({ category: 'highway' }),
      result({}, { country_code: 'ca' }),
      result({ lat: '41.1', lon: '-87.1' }),
      result({ lat: '42.2', lon: '-88.2' }),
      result({ lat: '43.3', lon: '-89.3' }),
    ];
    expect(outcomeOfBody(body, IL, 'Zqtown')).toEqual({ outcome: 'found', lat: 41.1, lon: -87.1 });
  });
  it('examines at most five results', () => {
    const body = [...Array.from({ length: 5 }, () => result({ category: 'shop' })), result()];
    expect(outcomeOfBody(body, IL, 'Zqtown')).toEqual({ outcome: 'no_match' });
  });
});

describe('PL4-G12: 429 and 503 are transient, with no retry', () => {
  for (const status of [429, 503, 500, 404]) {
    it(`status ${status}`, async () => {
      const f = stub(() => json({ error: 'busy' }, status));
      expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'http' });
      expect(f.calls).toHaveLength(1);
    });
  }
});

describe('PL4-G13: a redirect is not followed', () => {
  it('is transient after one call, and the location is never requested', async () => {
    const f = stub(() => new Response(null, { status: 302, headers: { location: 'https://elsewhere.invalid/' } }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'redirect' });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).not.toContain('elsewhere');
  });
});

describe('PL4-G14: an oversize body and a stalled one are transient', () => {
  it('stops at the byte cap', async () => {
    const f = stub(() => new Response(`[${'"x",'.repeat(60000)}"x"]`, { status: 200 }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'too_large' });
    const small = stub(() => new Response('[]', { status: 200 }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: small, timer: never, maxBytes: 1 })).toEqual({ outcome: 'transient', failure: 'too_large' });
  });
  it('times out a body that never ends (the timer fires once the body is waited on)', async () => {
    let fire: () => void = () => {};
    const timer: GeocodeTimer = (f) => { fire = f; return () => {}; };
    const stalled = new ReadableStream<Uint8Array>({ pull() { fire(); return new Promise(() => {}); } });
    const f = stub(() => new Response(stalled, { status: 200 }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer })).toEqual({ outcome: 'transient', failure: 'timeout' });
  });
  it('times out a request whose headers never come', async () => {
    const timer: GeocodeTimer = (f) => { queueMicrotask(f); return () => {}; };
    const f = stub(({ init }) => new Promise<Response>((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer })).toEqual({ outcome: 'transient', failure: 'timeout' });
  });
  it('calls a thrown fetch a network failure', async () => {
    const f = stub(() => { throw new TypeError('fetch failed'); });
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'network' });
  });
});

describe('PL4-G15: invalid JSON and a non-array body are transient', () => {
  it('invalid JSON', async () => {
    const f = stub(() => new Response('<html>', { status: 200 }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'bad_body' });
  });
  it('an object instead of an array', async () => {
    const f = stub(() => json({ results: [result()] }));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'transient', failure: 'bad_body' });
  });
});

describe('PL4-G16: an empty array is a definitive no_match', () => {
  it('is no_match, and a lookup caches it', async () => {
    const f = stub(() => json([]));
    expect(await geocodeCity(IL, 'Zqtown', { fetch: f, timer: never })).toEqual({ outcome: 'no_match' });
    const cache = memoryCache();
    const { gate } = fakeGate();
    expect(await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never })).toEqual([{ source: 'unresolved' }]);
    expect([...cache.rows.values()]).toEqual([{ outcome: 'no_match' }]);
    // Asked again: the cache answers, no second call.
    await lookupUnlistedCities([{ ...IL, name: 'ZQTOWN' }], { cache, gate, fetch: f, timer: never });
    expect(f.calls).toHaveLength(2);
  });
  it('a transient failure is never cached', async () => {
    const cache = memoryCache();
    const { gate } = fakeGate();
    const f = stub(() => json({}, 503));
    expect(await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never })).toEqual([{ source: 'unresolved' }]);
    expect(cache.writes).toBe(0);
    await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never });
    expect(f.calls).toHaveLength(2);
  });
});

describe('PL4-G17: accents and case fold in the name check', () => {
  it('matches a plain spelling against an accented result and the reverse', () => {
    expect(acceptGeocodeResult(result({ name: 'Zqürich' }, { town: 'Zqürich' }), IL, 'Zqurich')).not.toBeNull();
    expect(acceptGeocodeResult(result({ name: 'Zqurich' }, { town: 'Zqurich' }), IL, 'ZQÜRICH')).not.toBeNull();
    expect(acceptGeocodeResult(result(), IL, 'zqtown')).not.toBeNull();
  });
});

describe('PL4-G18: at most three calls per request', () => {
  it('calls for the first three uncached towns in order; the rest are unresolved and uncached', async () => {
    const cache = memoryCache();
    const { gate } = fakeGate();
    const f = stub(() => json([]));
    const towns = ['Zqa', 'Zqb', 'Zqc', 'Zqd', 'Zqe'].map((name) => ({ ...IL, name }));
    const out = await lookupUnlistedCities(towns, { cache, gate, fetch: f, timer: never });
    expect(GEOCODE_CALLS_PER_REQUEST).toBe(3);
    expect(f.calls.map((c) => new URL(c.url).searchParams.get('city'))).toEqual(['Zqa', 'Zqb', 'Zqc']);
    expect(out).toEqual(Array.from({ length: 5 }, () => ({ source: 'unresolved' })));
    expect(cache.rows.size).toBe(3);
  });
  it('does not count a cache hit as a call', async () => {
    const cache = memoryCache();
    await cache.write(IL, 'Zqa', { outcome: 'found', lat: 41, lon: -87 });
    await cache.write(IL, 'Zqb', { outcome: 'no_match' });
    const { gate } = fakeGate();
    const f = stub(() => json([]));
    const towns = ['Zqa', 'Zqb', 'Zqc', 'Zqd', 'Zqe'].map((name) => ({ ...IL, name }));
    const out = await lookupUnlistedCities(towns, { cache, gate, fetch: f, timer: never });
    expect(f.calls).toHaveLength(3);
    expect(out[0]).toEqual({ source: 'geocoded', lat: 41, lon: -87 });
  });
  it('makes one call for two concurrent lookups of one new town (the cache is read again inside the gate)', async () => {
    const cache = memoryCache();
    const { gate } = fakeGate();
    const f = stub(() => json([result()]));
    const [a, b] = await Promise.all([
      lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never }),
      lookupUnlistedCities([{ ...IL, name: 'zqtown' }], { cache, gate, fetch: f, timer: never }),
    ]);
    expect(f.calls).toHaveLength(1);
    expect(a).toEqual(b);
  });
});

describe('PL4-G19: nothing about the item, members or note is sent', () => {
  it('sends the parent and the name only', async () => {
    const f = stub(() => json([]));
    const cache = memoryCache();
    const { gate } = fakeGate();
    // The lookup takes a parent and a name and nothing else; an item's name, note or members cannot be passed.
    await lookupUnlistedCities([{ ...IL, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never });
    const sent = `${f.calls[0].url} ${JSON.stringify([...new Headers(f.calls[0].init.headers)])}`;
    for (const secret of ['ZQPL4', 'secret', 'note', 'member']) expect(sent).not.toContain(secret);
    expect(f.calls[0].init.body).toBeUndefined();
  });
});

describe('PL4-G20: the global fetch is read at call time', () => {
  it('uses a global stubbed after the module was imported', async () => {
    const late = stub(() => json([]));
    vi.stubGlobal('fetch', late);
    expect(await geocodeCity(IL, 'Zqtown', { timer: never })).toEqual({ outcome: 'no_match' });
    expect(late.calls).toHaveLength(1);
  });
  it('fails loudly through the trap when no stub is given', async () => {
    expect(await geocodeCity(IL, 'Zqtown', { timer: never })).toEqual({ outcome: 'transient', failure: 'network' });
  });
});

// ─── PL5-G1 to PL5-G3 (plan/tasks/PL5-travel-territories/SPEC.md R11): a territory parent ───────────────────────────────

const PF: CityParent = { parentKind: 'territory', code: 'PF' };
const MONTSERRAT: CityParent = { parentKind: 'territory', code: 'MS' };
/** A result inside French Polynesia for a fabricated town; `address` changes any part of the address. */
const inPolynesia = (address: Record<string, unknown> = {}) => result({ lat: '-17.5401', lon: '-149.5701' }, {
  state: undefined, 'ISO3166-2-lvl4': undefined, country: 'French Polynesia', country_code: 'pf', ...address,
});

describe('PL5-G1: the query keys for a territory parent', () => {
  it('sends countrycodes as the territory code in lower case and no state key', () => {
    const url = new URL(geocodeRequestUrl(PF, 'Zqtown'));
    expect([...url.searchParams.keys()].sort()).toEqual(['accept-language', 'addressdetails', 'city', 'countrycodes', 'format', 'limit']);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      format: 'jsonv2', addressdetails: '1', limit: '5', 'accept-language': 'en', countrycodes: 'pf', city: 'Zqtown',
    });
  });
  it('Montserrat is ms, never Mississippi: no state key, the territory code', () => {
    const url = new URL(geocodeRequestUrl(MONTSERRAT, 'Zqville'));
    expect(url.searchParams.get('countrycodes')).toBe('ms');
    expect(url.searchParams.has('state')).toBe(false);
  });
  it('Kosovo is asked as xk', () => {
    expect(new URL(geocodeRequestUrl({ parentKind: 'territory', code: 'XK' }, 'Zqtown')).searchParams.get('countrycodes')).toBe('xk');
  });
  it('one stubbed request carries exactly those keys', async () => {
    const f = stub(() => json([inPolynesia()]));
    const out = await geocodeCity(PF, 'Zqtown', { fetch: f, timer: never });
    expect(f.calls).toHaveLength(1);
    expect(new URL(f.calls[0].url).searchParams.has('state')).toBe(false);
    expect(out).toMatchObject({ outcome: 'found' });
  });
});

describe('PL5-G2: a result is accepted only when its country_code is the territory code', () => {
  it('accepts pf for French Polynesia', () => {
    expect(acceptGeocodeResult(inPolynesia(), PF, 'Zqtown')).toEqual({ lat: -17.5401, lon: -149.5701 });
  });
  it('refuses the sovereign (fr) and the United States (us)', () => {
    expect(acceptGeocodeResult(inPolynesia({ country_code: 'fr', country: 'France' }), PF, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result(), PF, 'Zqtown')).toBeNull();
  });
  it('a Puerto Rico parent refuses a us answer and accepts pr', () => {
    const PR: CityParent = { parentKind: 'territory', code: 'PR' };
    expect(acceptGeocodeResult(result(), PR, 'Zqtown')).toBeNull();
    expect(acceptGeocodeResult(result({}, { country_code: 'pr', state: undefined, 'ISO3166-2-lvl4': undefined }), PR, 'Zqtown')).not.toBeNull();
  });
});

describe('PL5-G3: the cache key carries the parent kind territory', () => {
  it('writes and reads under (territory, PF, name), never under a country or state of the same code', async () => {
    const cache = memoryCache();
    const { gate } = fakeGate();
    const f = stub(() => json([inPolynesia()]));
    const [first] = await lookupUnlistedCities([{ ...PF, name: 'Zqtown' }], { cache, gate, fetch: f, timer: never });
    expect(first).toEqual({ source: 'geocoded', lat: -17.5401, lon: -149.5701 });
    expect([...cache.rows.keys()]).toEqual(['territory PF zqtown']);
    expect(await cache.read({ parentKind: 'state', code: 'PF' }, 'Zqtown')).toBeNull();
    // A second lookup is answered from the cache: no further request.
    await lookupUnlistedCities([{ ...PF, name: 'ZQTOWN' }], { cache, gate, fetch: f, timer: never });
    expect(f.calls).toHaveLength(1);
  });
});
