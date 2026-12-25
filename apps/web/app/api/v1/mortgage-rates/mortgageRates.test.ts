// MR1 — GET /api/v1/mortgage-rates through the real handler, auth and Postgres (MR1-I1 to I8), with the
// outside source replaced by a counted stub of the global `fetch`: a call no case expected fails it.
//
// TIER 2, collected by `vitest.integration.config.mts`. The suite seeds one `ZQMR1` user with a passkey
// row, a browser session and a read-scope token of its own, and removes exactly those at the end.
//
// The key, the rates and the 1990s-2001 dates are fabricated. I7 alone uses dates relative to the
// database's own day, because that is what it checks.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } from '@/lib/sessionToken';
import { MortgageRatesResponseSchema, type MortgageRates } from '@b8/contracts/mortgageRates';
import { GET } from './route';

const KEY = 'zqmr1keycanary' + '0'.repeat(18);
const savedKey = process.env.FRED_API_KEY;

type Handler = (url: string) => Response | Promise<Response>;
const payload = (rows: [string, string][]) =>
  new Response(JSON.stringify({ count: rows.length, observations: rows.map(([date, value]) => ({ date, value })) }));
const good: Handler = () => payload([['2001-06-07', '12.222'], ['2001-06-08', '11.111']]);
const isDaily = (url: string) => new URL(url).searchParams.get('series_id') === 'OBMMIC30YF';

let handler: Handler | null;
let asked: string[];
let logged: string[];
let cookie: Record<string, string>;
let bearer: Record<string, string>;
let countsBefore: Record<string, number>;

async function get(headers: Record<string, string> = cookie, query = '') {
  const res = await GET(new NextRequest(`http://localhost:3000/api/v1/mortgage-rates${query}`, { headers: { host: 'localhost:3000', ...headers } }));
  const text = await res.text();
  return { status: res.status, text, headers: [...res.headers].flat().join('\n'), cache: res.headers.get('cache-control'), body: MortgageRatesResponseSchema.parse(JSON.parse(text)) };
}
type Answer = Awaited<ReturnType<typeof get>>;
function dataOf(answer: Answer): MortgageRates {
  if (!answer.body.success) throw new Error(answer.text);
  return answer.body.data;
}
function pairOf(answer: Answer) {
  const data = dataOf(answer);
  if (data.state !== 'loaded') throw new Error(answer.text);
  return data.series;
}

/** The row count of every table in `public`: the whole claim of I6, so no table is left out by name. */
async function tableCounts(): Promise<Record<string, number>> {
  const tables = await db.query<{ t: string }>(`SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`);
  const out: Record<string, number> = {};
  for (const { t } of tables.rows) out[t] = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n;
  return out;
}

async function clear() {
  // The sessions go with their credential (ON DELETE CASCADE).
  await db.query(`DELETE FROM webauthn_credentials WHERE credential_id = 'ZQMR1-cred'`);
  await db.query(`DELETE FROM users WHERE display_name = 'ZQMR1 Reader'`);
}

beforeAll(async () => {
  await clear();
  const user = await db.query<{ id: number }>(`INSERT INTO users (display_name) VALUES ('ZQMR1 Reader') RETURNING id`);
  await db.query(
    `INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
     SELECT 'ZQMR1-cred', decode('00', 'hex'), 0, 'bootstrap', id FROM users WHERE display_name = 'ZQMR1 Reader'`);
  const token = generateSessionToken();
  await db.query(
    `INSERT INTO auth_sessions (token_hash, credential_id, expires_at)
     VALUES ('${hashSessionToken(token)}', 'ZQMR1-cred', NOW() + interval '1 hour')`);
  cookie = { cookie: `${SESSION_COOKIE_NAME}=${token}` };
  bearer = { authorization: `Bearer ${(await createPersonalToken({ label: 'ZQMR1 read', scope: 'read', userId: user.rows[0].id })).token}` };
  countsBefore = await tableCounts();
});

beforeEach(() => {
  handler = null;
  asked = [];
  logged = [];
  process.env.FRED_API_KEY = KEY;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    asked.push(String(input));
    if (handler === null) throw new Error('unexpected outbound call');
    return handler(String(input));
  });
  for (const level of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args.map(String).join(' ')); });
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (savedKey === undefined) delete process.env.FRED_API_KEY;
  else process.env.FRED_API_KEY = savedKey;
});

afterAll(clear);

describe('GET /api/v1/mortgage-rates', () => {
  it('MR1-I1: without a valid credential it is a 401 that asks nothing outside, even with a usable key', async () => {
    for (const headers of [{}, { cookie: `${SESSION_COOKIE_NAME}=nope` }, { ...cookie, authorization: 'Bearer nope' }] as Record<string, string>[]) {
      const r = await get(headers);
      expect(r.status).toBe(401);
      expect(r.cache).toBe('no-store');
      expect(r.body).toMatchObject({ success: false, error: { code: 'UNAUTHENTICATED' } });
    }
    expect(asked).toHaveLength(0);
  });

  it('MR1-I2: a browser session and a read-scope token both read it, uncacheable, and a query string is not forwarded', async () => {
    handler = good;
    for (const headers of [cookie, bearer]) {
      asked = [];
      const r = await get(headers, '?series_id=ZQMR1&limit=1&note=ZQMR1');
      expect(r.status).toBe(200);
      expect(r.cache).toBe('no-store');
      expect(pairOf(r).map((s) => s.status)).toEqual(['ok', 'ok']);
      expect(asked).toHaveLength(2);
      expect(asked.join()).not.toContain('ZQMR1');
    }
  });

  it('MR1-I3: every GET asks again, so the second shows the changed rate', async () => {
    let rate = '11.111';
    handler = () => payload([['2001-06-08', rate]]);
    expect(pairOf(await get())[0]).toMatchObject({ points: [{ rate: '11.111' }] });
    rate = '33.000';
    expect(pairOf(await get())[0]).toMatchObject({ points: [{ rate: '33.000' }] });
    expect(asked).toHaveLength(4);
  });

  it('MR1-I4: an unset, empty or malformed key is `not_configured`, with no outbound call and no date query', async () => {
    const query = vi.spyOn(db, 'query');
    for (const key of [undefined, '', 'abc', KEY.toUpperCase(), ` ${KEY}`, `${KEY}0`]) {
      if (key === undefined) delete process.env.FRED_API_KEY;
      else process.env.FRED_API_KEY = key;
      const r = await get();
      expect(r.status).toBe(200);
      expect(r.cache).toBe('no-store');
      expect(dataOf(r)).toEqual({ state: 'not_configured' });
    }
    expect(asked).toHaveLength(0);
    expect(query.mock.calls.filter(([sql]) => sql.includes('CURRENT_DATE'))).toHaveLength(0);
  });

  it('MR1-I5: a failure whose error holds the URL is a 200 without the key anywhere, and one failure leaves the other series whole', async () => {
    handler = (url) => { throw new TypeError(`fetch failed ${url}`, { cause: new Error(url) }); };
    const r = await get();
    expect(r.status).toBe(200);
    expect(pairOf(r)).toEqual([
      { id: 'OBMMIC30YF', status: 'unavailable', reason: 'network' }, { id: 'MORTGAGE30US', status: 'unavailable', reason: 'network' },
    ]);
    expect(asked.join()).toContain(KEY); // The canary really was in reach.
    expect(logged).toHaveLength(2);
    for (const text of [r.text, r.headers, logged.join('\n')]) expect(text).not.toContain(KEY);

    handler = good;
    const whole = pairOf(await get());
    handler = (url) => (isDaily(url) ? good(url) : new Response('x', { status: 500 }));
    expect(pairOf(await get())).toEqual([whole[0], { id: 'MORTGAGE30US', status: 'unavailable', reason: 'upstream_error' }]);
    handler = (url) => (isDaily(url) ? new Response('x', { status: 500 }) : good(url));
    expect(pairOf(await get())).toEqual([{ id: 'OBMMIC30YF', status: 'unavailable', reason: 'upstream_error' }, whole[1]]);
  });

  it('MR1-I7: today is the database’s: a last reading 8 days back is stale for the daily series only', async () => {
    const day = (await db.query<{ d: string }>(`SELECT to_char(CURRENT_DATE - 8, 'YYYY-MM-DD') AS d`)).rows[0].d;
    handler = () => payload([[day, '11.111']]);
    expect(pairOf(await get()).map((s) => s.status === 'ok' && [s.lastDate, s.staleDays])).toEqual([[day, 8], [day, null]]);
  });

  it('MR1-I8: a failing date query is a 500 with fixed text and no outbound call', async () => {
    const real = db.query.bind(db);
    vi.spyOn(db, 'query').mockImplementation(((sql: string, values?: unknown[]) =>
      sql.includes('CURRENT_DATE') ? Promise.reject(new Error('ZQMR1 canary')) : real(sql, values)) as typeof db.query);
    const r = await get();
    expect(r.status).toBe(500);
    expect(r.cache).toBe('no-store');
    expect(r.body).toMatchObject({ success: false, error: { code: 'INTERNAL_ERROR' } });
    expect(r.text + r.headers + logged.join('\n')).not.toContain('canary');
    expect(asked).toHaveLength(0);
  });

  // Last on purpose: the counts were taken before the first test, so they span every call above.
  it('MR1-I6: no table in the database gained or lost a row over all of the calls above', async () => {
    handler = good;
    expect((await get()).status).toBe(200);
    expect(Object.keys(countsBefore).length).toBeGreaterThan(20);
    expect(await tableCounts()).toEqual(countsBefore);
  });
});
