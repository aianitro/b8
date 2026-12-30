// Travel cities (PL4) — THE ONLY NETWORK CODE OF THE FEATURE. When a travel item names a typed town that the bundled
// city list does not hold, the item store asks this module for its coordinates, once, at save, before the item's write
// transaction begins (plan/tasks/PL4-travel-cities/SPEC.md R7 to R11). No page, route handler for reading or client
// component imports it (acceptance #18), and the search route never calls it: the search is over the bundled list only.
//
// ─── WHAT THE REQUEST CARRIES ─────────────────────────────────────────────────────────────────
//
// `GET https://nominatim.openstreetmap.org/search` with exactly these query keys (R7): `format=jsonv2`, `addressdetails=1`,
// `limit=5`, `accept-language=en`, `countrycodes=<the parent country, lower case; us for a US state>`, `city=<the
// normalised typed name>`, and for a state parent `state=<the catalog state name>`. The only header is the User-Agent,
// `b8-travel-geocoder/1.0`: an application name and a version, with no contact address, no URL, no person or household
// name and no host name (owner decision A0a 5). The arguments are a parent and a name and nothing else, so nothing about
// the item (its name, note, members, dates or money) can reach the geocoder: there is no parameter through which it could
// be passed. The host is a constant here and nowhere else (acceptance #17), and it is not configurable.
//
// A TERRITORY PARENT (PL5, plan/tasks/PL5-travel-territories/SPEC.md R11) is asked exactly as a country is: `countrycodes`
// is the territory's own code in lower case (`pf`, `pr`, `xk`), no `state` key is sent, and a result counts only when its
// `address.country_code` is that same code. So a result in the sovereign country (`fr` for French Polynesia, `us` for
// Puerto Rico) is refused: the town would pin far from the territory the person chose.
//
// ─── WHAT CAN GO WRONG, AND WHAT IS KEPT OF IT ─────────────────────────────────────────────────
//
// One request per lookup, never a retry. A redirect is not followed (`redirect: 'manual'`, and any non-200 is a failure),
// the whole exchange has one 3000 ms timer, and the body is read with a 200000-byte cap. Every one of those, a network
// error, a status other than 200 (429 and 5xx included) and a body that is not a JSON array is TRANSIENT: the caller saves
// the city unresolved and writes no cache row, so the next save that includes the town asks again. Only two answers are
// DEFINITIVE and cached for good (R9): a result that passes every check of R10 (`found`), and an array in which none does
// (`no_match`, owner decision A0a 4: a different spelling is a different question). A caught error is never read beyond
// "did the timer fire", never logged and never rethrown; the one log line is a fixed sentence with a reason word.
//
// ─── THE RATE GATE (R8) ───────────────────────────────────────────────────────────────────────
//
// Nominatim's policy allows one request a second. `createGeocodeGate` serialises every lookup of the process behind one
// gate and spaces request STARTS at least `GEOCODE_GAP_MS` apart on its clock (measured from start to start, not from a
// response's end). Inside the gate the cache is read AGAIN before calling, so two saves of one new town that arrive
// together make one call: the second finds the first one's answer. The gate is process-wide (`defaultGeocodeGate`); a
// test builds its own with an injected clock and sleep, so no unit test waits real time.
//
// ─── THE SEAMS ────────────────────────────────────────────────────────────────────────────────
//
// `fetch` is read at CALL time (`deps.fetch ?? globalThis.fetch`), never captured at module load, so a test that stubs
// the global after importing this module still catches every request (G20); the timer is injectable for the same reason.

import { CITY_PARENT_KINDS, type CityParentKind } from '@b8/contracts/travelCities';
import { placeLookup } from '@b8/contracts/places';
import { createLogger } from '../logger';
import { foldCityName } from './cityList';

/** The geocoder's search endpoint. Stated once, here only (acceptance #17); not configurable. */
const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
/** The one identifying header: application name and version, nothing else (R7, A0a 5). */
export const GEOCODER_USER_AGENT = 'b8-travel-geocoder/1.0';
/** One lookup's whole exchange, headers and body together. */
export const GEOCODE_TIMEOUT_MS = 3000;
/** The largest body read; one more byte is a transient failure. */
export const GEOCODE_MAX_BYTES = 200000;
/** The least time between two request starts of this process. */
export const GEOCODE_GAP_MS = 1000;
/** At most this many outbound calls per create or patch request (R8). */
export const GEOCODE_CALLS_PER_REQUEST = 3;
/** Results examined per answer, in the order returned (R10). */
const GEOCODE_RESULTS_EXAMINED = 5;

const log = createLogger('geocode');

/** The parent a city is looked up in. */
export interface CityParent {
  parentKind: CityParentKind;
  code: string;
}

/** Why a lookup failed transiently. A word, never the error's text. */
export type GeocodeFailure = 'http' | 'redirect' | 'timeout' | 'network' | 'too_large' | 'bad_body';

/** One lookup's answer: a definitive `found` or `no_match`, or a transient failure that is never cached. */
export type GeocodeOutcome =
  | { outcome: 'found'; lat: number; lon: number }
  | { outcome: 'no_match' }
  | { outcome: 'transient'; failure: GeocodeFailure };

/** The narrow fetch this module needs; the platform's satisfies it. */
export type GeocodeFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Starts the timeout: calls `fire` after `ms`, returns its cancel. `setTimeout` unless a test injects its own. */
export type GeocodeTimer = (fire: () => void, ms: number) => () => void;

const realTimer: GeocodeTimer = (fire, ms) => {
  const t = setTimeout(fire, ms);
  return () => clearTimeout(t);
};

/** The catalog name of a US state parent ('Illinois'), or null for a country parent. */
function stateNameOf(parent: CityParent): string | null {
  return parent.parentKind === 'state' ? placeLookup('state', parent.code)?.name ?? null : null;
}

/** `countrycodes`: the parent country's or (PL5) territory's code in lower case, `us` for a US state. */
function countryCodeOf(parent: CityParent): string {
  return parent.parentKind === 'state' ? 'us' : parent.code.toLowerCase();
}

/**
 * The request URL for one lookup: the fixed key set of R7 and nothing else. Exported for the tests that pin it. `name` is
 * the contract's normalised typed name.
 */
export function geocodeRequestUrl(parent: CityParent, name: string): string {
  const url = new URL(ENDPOINT);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('limit', String(GEOCODE_RESULTS_EXAMINED));
  url.searchParams.set('accept-language', 'en');
  url.searchParams.set('countrycodes', countryCodeOf(parent));
  url.searchParams.set('city', name);
  const state = stateNameOf(parent);
  if (state !== null) url.searchParams.set('state', state);
  return url.toString();
}

// ─── Reading an answer (R10) ───────────────────────────────────────────────────────────────────

const DECIMAL = /^(-?)([0-9]+)(?:\.([0-9]+))?$/;

/** A coordinate as text, from the string Nominatim sends (or a plain number); null when it is not a decimal number. */
function coordinateText(v: unknown): string | null {
  if (typeof v === 'string') return DECIMAL.test(v) ? v : null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/**
 * A coordinate rounded ONCE, from its source text, to at most 5 decimal places, half away from zero (Conventions,
 * "Rounding"). Integer arithmetic on the digits, so no float product can round the wrong way; a number already printed in
 * exponent form (only a magnitude far below a metre) falls back to plain rounding.
 */
export function roundCoordinate(text: string): number {
  const m = DECIMAL.exec(text);
  if (m === null) return Math.round(Number(text) * 1e5) / 1e5;
  const negative = m[1] === '-';
  const whole = m[2] as string;
  const fraction = m[3] ?? '';
  if (fraction.length <= 5) {
    const n = Number(`${whole}.${fraction || '0'}`);
    return negative && n !== 0 ? -n : n;
  }
  let digits = Number(`${whole}${fraction.slice(0, 5)}`);
  if (fraction.charAt(5) >= '5') digits += 1;
  const n = digits / 1e5;
  return negative && n !== 0 ? -n : n;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The coordinates of one result when it passes every check of R10 for (parent, name); null otherwise. */
export function acceptGeocodeResult(result: unknown, parent: CityParent, name: string): { lat: number; lon: number } | null {
  if (!isRecord(result)) return null;
  // (a) Finite, in range, and not exactly null island. Latitude first, always.
  const latText = coordinateText(result.lat);
  const lonText = coordinateText(result.lon);
  if (latText === null || lonText === null) return null;
  const lat = Number(latText);
  const lon = Number(lonText);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (lat === 0 && lon === 0) return null;
  const address = isRecord(result.address) ? result.address : {};
  // (b) The parent's country.
  const country = typeof address.country_code === 'string' ? address.country_code.toLowerCase() : null;
  if (country !== countryCodeOf(parent)) return null;
  // (c) For a state parent, the state: the ISO code when present (a different one fails), else the state's name.
  if (parent.parentKind === 'state') {
    const iso = address['ISO3166-2-lvl4'];
    if (iso !== undefined) {
      if (iso !== `US-${parent.code}`) return null;
    } else {
      const state = stateNameOf(parent);
      if (state === null || typeof address.state !== 'string' || address.state.toLowerCase() !== state.toLowerCase()) return null;
    }
  }
  // (d) A settlement or an administrative area, never a road, a shop, a building or a stop.
  if (result.category !== 'place' && result.category !== 'boundary') return null;
  // (e) The typed name IS the result's name or its settlement name, after folding (never a substring of one).
  const wanted = foldCityName(name);
  const names = [result.name, address.city, address.town, address.village, address.hamlet, address.municipality];
  if (!names.some((n) => typeof n === 'string' && foldCityName(n) === wanted)) return null;
  return { lat: roundCoordinate(latText), lon: roundCoordinate(lonText) };
}

/**
 * A parsed body's outcome: the FIRST of at most five results, in the order returned, that passes R10 (`found`), or
 * `no_match` when none does (an empty array included). A body that is not an array is transient (`bad_body`).
 */
export function outcomeOfBody(body: unknown, parent: CityParent, name: string): GeocodeOutcome {
  if (!Array.isArray(body)) return { outcome: 'transient', failure: 'bad_body' };
  for (const result of body.slice(0, GEOCODE_RESULTS_EXAMINED)) {
    const hit = acceptGeocodeResult(result, parent, name);
    if (hit !== null) return { outcome: 'found', lat: hit.lat, lon: hit.lon };
  }
  return { outcome: 'no_match' };
}

// ─── One request ───────────────────────────────────────────────────────────────────────────────

/**
 * The body as text, or null once it passes `maxBytes`; abandoned when `signal` aborts (a stalled body is a timeout). Each
 * read is RACED against the abort, so a body whose source never answers cannot hold the lookup past the timer, whatever
 * the stream does with the cancel.
 */
async function readBounded(res: Response, maxBytes: number, signal: AbortSignal): Promise<string | null> {
  if (res.body === null) return '';
  const reader = res.body.getReader();
  let onAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new Error('aborted'));
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
  aborted.catch(() => {});
  try {
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) return null;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
    void reader.cancel().catch(() => {});
  }
}

export interface GeocodeRequestDeps {
  /** Defaults to the global `fetch`, read at call time. */
  fetch?: GeocodeFetch;
  timer?: GeocodeTimer;
  timeoutMs?: number;
  maxBytes?: number;
}

function transient(failure: GeocodeFailure): GeocodeOutcome {
  log.warn('city lookup failed', { failure });
  return { outcome: 'transient', failure };
}

/**
 * One lookup, one request, no retry. Resolves on every path (never rejects) with a definitive answer or a transient
 * failure. Called only through `lookupUnlistedCities`, inside the gate.
 */
export async function geocodeCity(parent: CityParent, name: string, deps: GeocodeRequestDeps = {}): Promise<GeocodeOutcome> {
  const doFetch = deps.fetch ?? (globalThis.fetch as GeocodeFetch);
  const controller = new AbortController();
  const cancel = (deps.timer ?? realTimer)(() => controller.abort(), deps.timeoutMs ?? GEOCODE_TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await doFetch(geocodeRequestUrl(parent, name), {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: { 'User-Agent': GEOCODER_USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch {
      // The error is not looked at: its message can quote the URL, and with it the town.
      return transient(controller.signal.aborted ? 'timeout' : 'network');
    }
    if (res.status !== 200) {
      void res.body?.cancel().catch(() => {});
      // `redirect: 'manual'` answers a redirect with a 3xx (or an opaque status 0): never followed.
      return transient(res.status === 0 || (res.status >= 300 && res.status < 400) ? 'redirect' : 'http');
    }
    let text: string | null;
    try {
      text = await readBounded(res, deps.maxBytes ?? GEOCODE_MAX_BYTES, controller.signal);
    } catch {
      return transient(controller.signal.aborted ? 'timeout' : 'network');
    }
    if (text === null) return transient('too_large');
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return transient('bad_body');
    }
    const outcome = outcomeOfBody(body, parent, name);
    if (outcome.outcome === 'transient') return transient(outcome.failure);
    return outcome;
  } finally {
    cancel();
  }
}

// ─── The gate (R8) ────────────────────────────────────────────────────────────────────────────

/** The gate's clock: the time in ms and a way to wait. Real time in production; injected in the unit tests. */
export interface GeocodeClock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export interface GeocodeGate {
  /**
   * Runs `work` alone: no other work of this gate starts until it settles. `work` calls `slot()` right before it sends a
   * request; `slot` waits until `GEOCODE_GAP_MS` have passed since the previous request START and marks this start.
   */
  exclusive<T>(work: (slot: () => Promise<void>) => Promise<T>): Promise<T>;
}

export function createGeocodeGate(clock: GeocodeClock, gapMs: number = GEOCODE_GAP_MS): GeocodeGate {
  let tail: Promise<void> = Promise.resolve();
  let lastStart: number | null = null;
  const slot = async () => {
    if (lastStart !== null) {
      const wait = lastStart + gapMs - clock.now();
      if (wait > 0) await clock.sleep(wait);
    }
    lastStart = clock.now();
  };
  return {
    async exclusive<T>(work: (s: () => Promise<void>) => Promise<T>): Promise<T> {
      const before = tail;
      let release: () => void = () => {};
      tail = new Promise<void>((resolve) => { release = resolve; });
      await before;
      try {
        return await work(slot);
      } finally {
        release();
      }
    },
  };
}

/** The process-wide gate every save goes through. */
export const defaultGeocodeGate: GeocodeGate = createGeocodeGate({
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

// ─── Resolving a request's unlisted cities ────────────────────────────────────────────────────

/** A definitive cached answer, or null for "never asked" (a transient failure is never stored). */
export type CachedGeocode = { outcome: 'found'; lat: number; lon: number } | { outcome: 'no_match' };

/** The cache as the lookup needs it (`lib/geocodeCacheStore.ts` in production, a Map in the unit tests). */
export interface GeocodeCache {
  read(parent: CityParent, name: string): Promise<CachedGeocode | null>;
  write(parent: CityParent, name: string, answer: CachedGeocode): Promise<void>;
}

export interface CityLookupDeps extends GeocodeRequestDeps {
  cache: GeocodeCache;
  gate?: GeocodeGate;
  /** Defaults to `GEOCODE_CALLS_PER_REQUEST`. */
  maxCalls?: number;
}

/** Where an unlisted city ends up: at validated coordinates, or unresolved (pinned on its parent). */
export type CityLookup = { source: 'geocoded'; lat: number; lon: number } | { source: 'unresolved' };

const answerOf = (c: CachedGeocode): CityLookup =>
  c.outcome === 'found' ? { source: 'geocoded', lat: c.lat, lon: c.lon } : { source: 'unresolved' };

/**
 * The positions of one request's unlisted typed cities, in request order (R8, R9). Each is read from the cache first; a hit
 * of either kind makes no call. A miss goes through the gate, which reads the cache again and only then calls. Only calls
 * actually sent count toward the per-request cap; a miss beyond it is unresolved without a call and without a cache row,
 * so a later save may resolve it. A definitive answer is written to the cache; a transient failure is not.
 */
export async function lookupUnlistedCities(cities: readonly (CityParent & { name: string })[], deps: CityLookupDeps): Promise<CityLookup[]> {
  const gate = deps.gate ?? defaultGeocodeGate;
  const maxCalls = deps.maxCalls ?? GEOCODE_CALLS_PER_REQUEST;
  let calls = 0;
  const out: CityLookup[] = [];
  for (const city of cities) {
    if (!CITY_PARENT_KINDS.includes(city.parentKind)) {
      out.push({ source: 'unresolved' });
      continue;
    }
    const parent: CityParent = { parentKind: city.parentKind, code: city.code };
    const cached = await deps.cache.read(parent, city.name);
    if (cached !== null) {
      out.push(answerOf(cached));
      continue;
    }
    if (calls >= maxCalls) {
      out.push({ source: 'unresolved' });
      continue;
    }
    const result = await gate.exclusive(async (slot): Promise<CityLookup> => {
      // Read again inside the gate: a concurrent save of the same town may have answered it while this one queued.
      const again = await deps.cache.read(parent, city.name);
      if (again !== null) return answerOf(again);
      await slot();
      calls += 1;
      const outcome = await geocodeCity(parent, city.name, deps);
      if (outcome.outcome === 'transient') return { source: 'unresolved' };
      await deps.cache.write(parent, city.name, outcome);
      return answerOf(outcome);
    });
    out.push(result);
  }
  return out;
}
