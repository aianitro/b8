// MR1 — the fetcher (MR1-F1 to F6) with an injected `fetch`: the request it sends, every failure as a
// reason, one series' failure leaving the other alone, the key in no result and no log line, no request
// without a key, and nothing remembered between calls. No database, and no network but one server of our
// own on 127.0.0.1, for the one case an injected `fetch` cannot prove.
//
// The key, the rates and the dates are fabricated and plainly so.

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MortgageRatesSchema, type MortgageRates, type MortgageSeriesId } from '@b8/contracts/mortgageRates';
import { loadMortgageRates, MORTGAGE_RATES_MAX_BYTES, MORTGAGE_RATES_TIMEOUT_MS } from './mortgageRatesFetch';

const KEY = 'zqmr1keycanary' + '0'.repeat(18);
const TODAY = '2001-06-09';

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;
/** An injected fetch: records each call and answers with `handler`. */
function stub(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = ((input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return handler(String(input), init);
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const seriesOf = (url: string) => new URL(url).searchParams.get('series_id') as MortgageSeriesId;
const payload = (rows: [string, string][], count = rows.length) =>
  JSON.stringify({ count, observations: rows.map(([date, value]) => ({ date, value })) });
const good = (rate = '11.111') => new Response(payload([['2001-06-07', '12.222'], ['2001-06-08', rate]]));

const load = (handler: Handler, over: Partial<Parameters<typeof loadMortgageRates>[0]> = {}) =>
  loadMortgageRates({ apiKey: KEY, fetchImpl: stub(handler).fetchImpl, today: TODAY, ...over });
/** The pair of a loaded result, validated against the contract on the way. */
function pair(rates: MortgageRates) {
  const parsed = MortgageRatesSchema.parse(rates);
  if (parsed.state !== 'loaded') throw new Error('expected a loaded value');
  return parsed.series;
}
const reasons = (rates: MortgageRates) => pair(rates).map((s) => (s.status === 'ok' ? 'ok' : s.reason));

let logged: string[];
beforeEach(() => {
  logged = [];
  for (const level of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args.map(String).join(' ')); });
  }
});
afterEach(() => { vi.restoreAllMocks(); });

describe('mortgage rates fetcher', () => {
  it('MR1-F1: two concurrent GETs to the fixed host with exactly the five parameters, no-store, no redirects, no body', async () => {
    expect(MORTGAGE_RATES_TIMEOUT_MS).toBe(10000);
    expect(MORTGAGE_RATES_MAX_BYTES).toBe(4000000);
    // Neither answers until both were asked, so a sequential version would hang here.
    let release = () => {};
    const both = new Promise<void>((r) => { release = r; });
    const { calls, fetchImpl } = stub(async () => { if (calls.length === 2) release(); await both; return good(); });
    const timeouts = vi.spyOn(AbortSignal, 'timeout');
    expect(reasons(await loadMortgageRates({ apiKey: KEY, fetchImpl, today: TODAY }))).toEqual(['ok', 'ok']);
    expect(timeouts.mock.calls).toEqual([[10000], [10000]]);
    expect(calls.map((c) => seriesOf(c.url)).sort()).toEqual(['MORTGAGE30US', 'OBMMIC30YF']);
    for (const { url, init } of calls) {
      const u = new URL(url);
      expect(u.origin + u.pathname).toBe('https://api.stlouisfed.org/fred/series/observations');
      expect(Object.fromEntries(u.searchParams)).toEqual({ series_id: seriesOf(url), api_key: KEY, file_type: 'json', sort_order: 'asc', limit: '100000' });
      expect([...u.searchParams.keys()]).toHaveLength(5);
      expect(init.method ?? 'GET').toBe('GET');
      expect(init.cache).toBe('no-store');
      expect(init.redirect).toBe('manual');
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(init.body ?? null).toBeNull();
      expect([...new Headers(init.headers).keys()].filter((h) => h !== 'accept')).toEqual([]);
    }
  });

  it('MR1-F2: every upstream status and unusable body has its own reason', async () => {
    const table: [string, () => Response, string][] = [
      ['400', () => new Response('{}', { status: 400 }), 'rejected'],
      ['429', () => new Response('{}', { status: 429 }), 'rate_limited'],
      ...[201, 204, 301, 302, 307, 401, 403, 404, 500, 503].map((status): [string, () => Response, string] =>
        [String(status), () => new Response(null, { status }), 'upstream_error']),
      ['no body', () => new Response(null), 'bad_response'],
      ['html', () => new Response('<html>'), 'bad_response'],
      ['null', () => new Response('null'), 'bad_response'],
      ['array', () => new Response('[]'), 'bad_response'],
      ['no observations', () => new Response('{"count":1}'), 'bad_response'],
      ['no count', () => new Response('{"observations":[]}'), 'bad_response'],
      ['count below the rows', () => new Response(payload([['2001-06-08', '11.111']], 0)), 'bad_response'],
      ['count above the rows', () => new Response(payload([['2001-06-08', '11.111']], 2)), 'truncated'],
      ['no rows', () => new Response(payload([])), 'no_data'],
      ['only unusable rows', () => new Response(payload([['2001-06-08', '.']])), 'no_data'],
    ];
    for (const [name, answer, reason] of table) expect(reasons(await load(answer)), name).toEqual([reason, reason]);
  });

  it('MR1-F2: a timeout before or during the body is `timeout`, any other throw is `network`', async () => {
    const onAbort = (init: RequestInit, act: (reason: unknown) => void) =>
      init.signal!.addEventListener('abort', () => act(init.signal!.reason));
    // `AbortSignal.timeout` does not keep Node alive by itself; the test runner does.
    expect(reasons(await load((_u, init) => new Promise((_ok, no) => onAbort(init, no)), { timeoutMs: 30 }))).toEqual(['timeout', 'timeout']);
    const stalled: Handler = (_u, init) => new Response(new ReadableStream({
      start(c) { c.enqueue(new TextEncoder().encode('{"count":')); onAbort(init, (r) => c.error(r)); },
    }));
    expect(reasons(await load(stalled, { timeoutMs: 30 }))).toEqual(['timeout', 'timeout']);
    expect(reasons(await load(() => { throw new TypeError('refused'); }))).toEqual(['network', 'network']);
    const broken: Handler = () => new Response(new ReadableStream({ pull(c) { c.error(new Error('reset')); } }));
    expect(reasons(await load(broken))).toEqual(['network', 'network']);
  });

  it('MR1-F2: the real fetch gives up on a body that stalls after its headers', async () => {
    // The stubs above obey the signal because the test wrote them to. This is the runtime's own `fetch`, sent
    // to a local server that answers 200, starts a body and never ends it.
    const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"count":'); });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    try {
      const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      let answered = 0;
      const rates = await load(async (_url, init) => { const res = await fetch(local, init); answered += res.status === 200 ? 1 : 0; return res; }, { timeoutMs: 300 });
      expect(reasons(rates)).toEqual(['timeout', 'timeout']);
      expect(answered).toBe(2); // The headers did arrive: it was the body that timed out.
    } finally {
      server.closeAllConnections();
      await new Promise((closed) => server.close(closed));
    }
  });

  it('MR1-F2: the size limit is on bytes received: the limit passes, one more fails, a Content-Length is not believed', async () => {
    const text = payload([['2001-06-08', '11.111']]);
    const sized = (n: number, headers?: HeadersInit) => () => new Response(text + ' '.repeat(n - text.length), { headers });
    expect(reasons(await load(sized(500), { maxBytes: 500 }))).toEqual(['ok', 'ok']);
    expect(reasons(await load(sized(501), { maxBytes: 500 }))).toEqual(['too_large', 'too_large']);
    expect(reasons(await load(sized(501, { 'content-length': '10' }), { maxBytes: 500 }))).toEqual(['too_large', 'too_large']);
    expect(reasons(await load(sized(500, { 'content-length': '999999999' }), { maxBytes: 500 }))).toEqual(['ok', 'ok']);
  });

  it('MR1-F3: one series failing leaves the other exactly as it is when both succeed, in both directions', async () => {
    const whole = pair(await load((u) => good(seriesOf(u) === 'OBMMIC30YF' ? '11.111' : '13.333')));
    const failures: Handler[] = [
      () => new Response('x', { status: 500 }), () => { throw new Error('x'); }, () => Promise.reject(new Error('x')), () => new Response('<html>'),
    ];
    for (const fail of failures) {
      for (const [index, id] of (['OBMMIC30YF', 'MORTGAGE30US'] as const).entries()) {
        const part = pair(await load((u, i) => (seriesOf(u) === id ? fail(u, i) : good(seriesOf(u) === 'OBMMIC30YF' ? '11.111' : '13.333'))));
        expect(part[index]).toMatchObject({ id, status: 'unavailable' });
        expect(Object.keys(part[index]).sort()).toEqual(['id', 'reason', 'status']);
        expect(part[1 - index]).toStrictEqual(whole[1 - index]);
      }
    }
  });

  it('MR1-F4: the key is in no result and no log line, whatever the error or the body carries, and nothing rejects', async () => {
    const urlError = (url: string) => {
      const e = new TypeError(`fetch failed ${url}`, { cause: new Error(url) });
      e.stack = `TypeError: ${url}\n at ${url}`;
      return e;
    };
    const echo = {
      count: 3, api_key: KEY, note: `api_key=${KEY}`,
      observations: [{ date: '2001-06-08', value: '11.111', realtime_start: KEY }, { date: KEY, value: '12.222' }, { date: '2001-06-07', value: KEY }],
    };
    const cases: [string, Handler, string][] = [
      ['rejects', (u) => Promise.reject(urlError(u)), 'network'],
      ['throws synchronously', (u) => { throw urlError(u); }, 'network'],
      ['body stream fails', (u) => new Response(new ReadableStream({ pull(c) { c.error(urlError(u)); } })), 'network'],
      ['400 echo', () => new Response(JSON.stringify({ error_code: 400, error_message: `bad ${KEY}` }), { status: 400, statusText: KEY }), 'rejected'],
      ['200 not JSON', () => new Response(`<p>${KEY}`), 'bad_response'],
      ['200 echo', () => new Response(JSON.stringify(echo)), 'ok'],
    ];
    for (const [name, handler, reason] of cases) {
      logged = [];
      const rates = await load(handler);
      expect(reasons(rates), name).toEqual([reason, reason]);
      expect(JSON.stringify(rates), name).not.toContain(KEY);
      expect(logged.join('\n'), name).not.toContain(KEY);
      expect(logged.join('\n'), name).not.toContain('stlouisfed');
      // One line per unavailable series, with these fields and no other.
      expect(logged, name).toHaveLength(reason === 'ok' ? 0 : 2);
      for (const line of logged) {
        const fields = JSON.parse(line);
        expect(fields).toMatchObject({ level: 'warn', scope: 'mortgage-rates', reason });
        expect(Object.keys(fields).filter((k) => k !== 'status').sort()).toEqual(['level', 'message', 'reason', 'scope', 'series', 'time']);
      }
    }
  });

  it('MR1-F5: without a key of the exact form nothing is requested and nothing is logged', async () => {
    const { calls, fetchImpl } = stub(() => good());
    for (const apiKey of [undefined, '', 'abc', KEY.toUpperCase(), `${KEY}a`, KEY.slice(1), ` ${KEY}`, `${KEY}\n`, `${KEY.slice(1)}-`]) {
      expect(await loadMortgageRates({ apiKey, fetchImpl, today: TODAY }), JSON.stringify(apiKey)).toEqual({ state: 'not_configured' });
    }
    expect(calls).toHaveLength(0);
    expect(logged).toEqual([]);
  });

  it('MR1-F6: a second call asks again and shows what changed', async () => {
    let rate = '11.111';
    const { calls, fetchImpl } = stub(() => good(rate));
    const latest = async () => pair(await loadMortgageRates({ apiKey: KEY, fetchImpl, today: TODAY })).map((s) => s.status === 'ok' && s.points.at(-1)?.rate);
    expect(await latest()).toEqual(['11.111', '11.111']);
    rate = '33.000';
    expect(await latest()).toEqual(['33.000', '33.000']);
    expect(calls).toHaveLength(4);
  });
});
