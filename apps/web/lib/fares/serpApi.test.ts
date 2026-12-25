// FW1 — the fare source client (FW1-U1 to FW1-U6): the exact request, the failure classes, the
// 20-second timer, the secrets, the single request per search, and the network guard.
//
// TIER 1: no database and NO NETWORK. `globalThis.fetch` is replaced by a throwing guard for the whole
// file, and every call passes its own stub `fetch` fed from the fabricated fixtures in `./fixtures/`, so a
// stub forgotten anywhere fails loudly instead of reaching the source.
//
// EVERYTHING IS FABRICATED: the key is the canary `ZQFW1KEYCANARY`, the airports are `ATL`, `JFK`, `HND`
// and `NRT`, the airlines `ZQFW1 Air` and `ZQFW1 Wings`, and the prices round numbers.

import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FareSearchParts } from '@b8/contracts/fares';
import { FARE_TIMEOUT_MS, fareRequestUrl, searchFares, type FareFetch } from './serpApi';

const KEY = 'ZQFW1KEYCANARY';
const SEARCH: FareSearchParts = { outboundDate: '2031-05-03', returnDate: '2031-05-10', adults: 2, departureIds: 'ATL,JFK', arrivalIds: 'HND,NRT' };
const fixture = (name: string) => readFileSync(new URL(`./fixtures/google-flights-${name}.json`, import.meta.url), 'utf8');
const FIXTURES = ['ok', 'no-insights', 'odd-prices', 'empty', 'error'] as const;

// ─── The network guard and the log capture ────────────────────────────────────────────────────

const LOGS: string[] = [];
const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal('fetch', () => { throw new Error('ZQFW1 network guard: a test reached the global fetch'); });
  for (const s of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, s).mockImplementation((...args: unknown[]) => { LOGS.push(args.map(String).join(' ')); });
  }
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(globalThis.fetch).toBe(realFetch);
});
afterEach(() => vi.useRealTimers());

interface Call { url: string; signal: AbortSignal }
/** A stub fetch answering `respond()`, recording each call. */
function stub(respond: () => Promise<Response> | Response): { calls: Call[]; fetch: FareFetch } {
  const calls: Call[] = [];
  return {
    calls,
    fetch: async (url, init) => {
      calls.push({ url, signal: init.signal });
      return respond();
    },
  };
}
const json = (body: string, status = 200) => () => new Response(body, { status, headers: { 'content-type': 'application/json' } });

describe('fare source client (FW1-U1 to FW1-U6)', () => {
  it('FW1-U1: one GET to the endpoint with exactly the eleven query keys, the codes comma-joined and nothing personal', async () => {
    const s = stub(json(fixture('ok')));
    await searchFares({ fetch: s.fetch, apiKey: KEY, search: SEARCH });
    expect(s.calls).toHaveLength(1);
    const url = new URL(s.calls[0].url);
    expect(`${url.origin}${url.pathname}`).toBe('https://serpapi.com/search');
    expect([...url.searchParams.keys()].sort()).toEqual(
      ['adults', 'api_key', 'arrival_id', 'currency', 'departure_id', 'engine', 'gl', 'hl', 'outbound_date', 'return_date', 'type']);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      engine: 'google_flights', departure_id: 'ATL,JFK', arrival_id: 'HND,NRT', outbound_date: '2031-05-03', return_date: '2031-05-10',
      type: '1', adults: '2', currency: 'USD', hl: 'en', gl: 'us', api_key: KEY,
    });
    for (const canary of ['ZQFW1 Name', 'ZQFW1 Town', 'zqfw1member', 'ZQFW1%20Name', 'ZQFW1+Town']) expect(s.calls[0].url).not.toContain(canary);
    // The builder has no parameter through which a name could pass: its output is a function of the parts and the key only.
    expect(fareRequestUrl(SEARCH, KEY)).toBe(s.calls[0].url);
  });

  it('FW1-U2: every failure is its fixed class word, each fixture its parsed outcome, and nothing carries the key or an error text', async () => {
    const outcomes: unknown[] = [];
    const run = async (f: FareFetch) => { const o = await searchFares({ fetch: f, apiKey: KEY, search: SEARCH }); outcomes.push(o); return o; };
    for (const status of [429, 500, 403]) {
      expect(await run(stub(json('{}', status)).fetch)).toEqual({ status: 'failed', failure: 'http' });
    }
    const abort = Object.assign(new Error('ZQFW1 aborted'), { name: 'AbortError' });
    const timeout = Object.assign(new Error('ZQFW1 timed out'), { name: 'TimeoutError' });
    expect(await run(async () => { throw abort; })).toEqual({ status: 'failed', failure: 'timeout' });
    expect(await run(async () => { throw timeout; })).toEqual({ status: 'failed', failure: 'timeout' });
    expect(await run(async () => { throw new Error(fareRequestUrl(SEARCH, KEY)); })).toEqual({ status: 'failed', failure: 'network' });
    expect(await run(stub(json('{ not json')).fetch)).toEqual({ status: 'failed', failure: 'bad_body' });
    expect(await run(stub(json('"a string"')).fetch)).toEqual({ status: 'failed', failure: 'bad_body' });
    expect(await run(stub(json(fixture('error'))).fetch)).toEqual({ status: 'failed', failure: 'api_error' });
    expect(await run(stub(json(fixture('empty'))).fetch)).toEqual({ status: 'empty' });
    expect(await run(stub(json(fixture('ok'))).fetch)).toEqual({
      status: 'ok', price: 700, airlines: 'ZQFW1 Air, ZQFW1 Wings', stops: 1, priceLevel: 'low', typicalLow: 800, typicalHigh: 1200,
    });
    const noInsights = await run(stub(json(fixture('no-insights'))).fetch);
    expect(noInsights).toMatchObject({ status: 'ok', priceLevel: null, typicalLow: null, typicalHigh: null });
    const odd = await run(stub(json(fixture('odd-prices'))).fetch);
    expect(odd.status === 'empty' || (odd.status === 'ok' && Number.isInteger(odd.price))).toBe(true);
    const text = JSON.stringify(outcomes);
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('ZQFW1 fabricated source error text');
    expect(text).not.toMatch(/aborted|timed out|serpapi/i);
  });

  it('FW1-U1b: the request mirrors the search parts exactly, a one-airport search included, and one passenger is adults=1', async () => {
    const s = stub(json(fixture('empty')));
    await searchFares({ fetch: s.fetch, apiKey: KEY, search: { outboundDate: '2028-02-26', returnDate: '2028-03-04', adults: 1, departureIds: 'ATL', arrivalIds: 'NRT' } });
    const url = new URL(s.calls[0].url);
    expect(url.searchParams.get('departure_id')).toBe('ATL');
    expect(url.searchParams.get('arrival_id')).toBe('NRT');
    expect(url.searchParams.get('adults')).toBe('1');
    expect(url.searchParams.get('outbound_date')).toBe('2028-02-26');
    expect(url.searchParams.get('return_date')).toBe('2028-03-04');
    expect([...url.searchParams.keys()]).toHaveLength(11);
  });

  it('FW1-U2b: a 200 whose body cannot be read is network, an aborted body read is timeout, and neither rejects', async () => {
    const broken = () => new Response(new ReadableStream({ start(c) { c.error(new Error(`ZQFW1 ${KEY}`)); } }), { status: 200 });
    expect(await searchFares({ fetch: stub(broken).fetch, apiKey: KEY, search: SEARCH })).toEqual({ status: 'failed', failure: 'network' });
    const aborted = () => new Response(new ReadableStream({ start(c) { c.error(Object.assign(new Error('ZQFW1'), { name: 'AbortError' })); } }), { status: 200 });
    expect(await searchFares({ fetch: stub(aborted).fetch, apiKey: KEY, search: SEARCH })).toEqual({ status: 'failed', failure: 'timeout' });
  });

  it('FW1-U3: the request carries an abort signal that fires after 20 seconds of fake time, and a hung request becomes timeout', async () => {
    vi.useFakeTimers();
    let seen: AbortSignal | null = null;
    const hung: FareFetch = (_url, init) => new Promise<Response>((_resolve, reject) => {
      seen = init.signal;
      init.signal.addEventListener('abort', () => reject(Object.assign(new Error('ZQFW1 aborted'), { name: 'AbortError' })));
    });
    const pending = searchFares({ fetch: hung, apiKey: KEY, search: SEARCH });
    await vi.advanceTimersByTimeAsync(FARE_TIMEOUT_MS - 1);
    expect(seen).not.toBeNull();
    expect(seen!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(seen!.aborted).toBe(true);
    expect(await pending).toEqual({ status: 'failed', failure: 'timeout' });
    expect(FARE_TIMEOUT_MS).toBe(20 * 1000);
    // A request that answers in time clears its timer: nothing is left pending.
    const s = stub(json(fixture('ok')));
    await searchFares({ fetch: s.fetch, apiKey: KEY, search: SEARCH });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('FW1-U4: every log line written above is a fixed sentence with no key and no URL', () => {
    expect(LOGS.length).toBeGreaterThan(0);
    for (const line of LOGS) {
      expect(line).not.toContain(KEY);
      expect(line).not.toMatch(/https?:\/\//);
      const parsed = JSON.parse(line) as { message: string; failure?: string };
      expect(parsed.message).toBe('fare search failed');
      expect(['http', 'timeout', 'network', 'api_error', 'bad_body']).toContain(parsed.failure);
      expect(Object.keys(parsed).sort()).toEqual(['failure', 'level', 'message', 'scope', 'time']);
    }
  });

  it('FW1-U5: every fixture costs exactly one request, and no request ever asks for the return leg', async () => {
    for (const name of FIXTURES) {
      const s = stub(json(fixture(name)));
      await searchFares({ fetch: s.fetch, apiKey: KEY, search: SEARCH });
      expect(s.calls).toHaveLength(1);
      expect(s.calls[0].url).not.toContain('departure_token');
      expect(s.calls[0].url).not.toContain('ZQFW1TOKEN');
    }
    // The OK fixture really does carry the marker the code must ignore.
    expect(fixture('ok')).toContain('ZQFW1TOKEN');
  });

  it('FW1-U6: with no stub, the guarded global fetch fails the call loudly instead of reaching the network', async () => {
    expect(() => globalThis.fetch('https://example.invalid/')).toThrow(/network guard/);
    // Handing the client the guarded global stands in for a forgotten stub: the guard throws, so the
    // attempt is a failure and nothing was sent anywhere.
    const outcome = await searchFares({ fetch: (url, init) => globalThis.fetch(url, init), apiKey: KEY, search: SEARCH });
    expect(outcome).toEqual({ status: 'failed', failure: 'network' });
  });
});
