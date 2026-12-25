// FW1 — the fare settings route through the real handler, store and Postgres (FW1-I1, FW1-I2): the
// stored home airports, `configured` from the server's key, the database month, the searches counted
// for it, the honoured cap from the environment, refusals that echo nothing, and auth and scope.
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard. The owner signs
// in through the real passkey path and a read-scope token is minted, as in PL2's `plans.test.ts`.
//
// NO JS CLOCK: the expected month is read from SQL. THE ENVIRONMENT IS RESTORED: every test that sets
// the key or the cap puts the previous value back, and the gate shell has neither set (SPEC.md T5).
//
// EVERYTHING IS FABRICATED: the key is the canary `ZQFW1KEYCANARY`, the airports public codes.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { FareSettingsResponseSchema } from '@b8/contracts/fares';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as settingsRoute from './settings/route';

const KEY = 'ZQFW1KEYCANARY';
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success: boolean; data?: unknown; error?: { code: string; message: string } } };

function req(method: string, who: Who, body?: unknown): NextRequest {
  const headers: Record<string, string> = { host: 'localhost:3000', ...auth(who) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new NextRequest(`${ORIGIN}/api/v1/fares/settings`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
}
async function read(r: Response): Promise<Answer> {
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const get = async (who: Who = owner) => read(await settingsRoute.GET(req('GET', who)));
const put = async (body: unknown, who: Who = owner) => read(await settingsRoute.PUT(req('PUT', who, body)));
const settingsRow = async () => (await q('SELECT row_to_json(s)::text AS r FROM fare_settings s')).rows.map((r) => r.r);
const sqlMonth = async () => (await one(`SELECT to_char(CURRENT_DATE, 'YYYY-MM') AS m`)).m as string;

/** Sets or clears one environment variable for the duration of `work`, then restores it. */
async function withEnv<T>(name: string, value: string | undefined, work: () => Promise<T>): Promise<T> {
  const before = process.env[name];
  if (value === undefined) delete process.env[name]; else process.env[name] = value;
  try {
    return await work();
  } finally {
    if (before === undefined) delete process.env[name]; else process.env[name] = before;
  }
}

let owner: EnrolledUser;
let readTok: { bearer: string };

const clear = async () => {
  await q('DELETE FROM fare_settings');
  await q('DELETE FROM fare_search_usage');
};

beforeAll(async () => {
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zqfw1 read', scope: 'read', userId: owner.userId })).token };
});
beforeEach(clear);
afterEach(clear);
afterAll(async () => {
  await clear();
  await resetAuth();
});

describe('fare settings route (FW1-I1, FW1-I2)', () => {
  it('FW1-I1: nothing stored is an empty list, not configured, nothing used, the default cap and the SQL month', async () => {
    expect(process.env.SERPAPI_KEY).toBeUndefined();
    const r = await get();
    expect(r.status).toBe(200);
    expect(FareSettingsResponseSchema.parse(r.body.data)).toEqual({ homeAirports: [], configured: false, month: await sqlMonth(), used: 0, cap: 200 });
  });

  it('FW1-I1: PUT stores trimmed upper-case codes ascending, answers the same shape, and a second PUT replaces', async () => {
    const r = await put({ homeAirports: [' atl', 'JFK'] });
    expect(r.status).toBe(200);
    expect(FareSettingsResponseSchema.parse(r.body.data)).toMatchObject({ homeAirports: ['ATL', 'JFK'], configured: false, used: 0, cap: 200 });
    expect((await one('SELECT array_to_string(home_airports, \',\') AS h FROM fare_settings')).h).toBe('ATL,JFK');
    expect((await get()).body.data).toEqual(r.body.data);
    const again = await put({ homeAirports: ['sea'] });
    expect(again.status).toBe(200);
    expect((again.body.data as { homeAirports: string[] }).homeAirports).toEqual(['SEA']);
    expect(Number((await one('SELECT count(*)::int AS n FROM fare_settings')).n)).toBe(1);
  });

  it('FW1-I1: an empty list, seven codes, duplicates, an extra key, a string or a bad code is 400 with one fixed sentence and changes nothing', async () => {
    await put({ homeAirports: ['ATL'] });
    const before = await settingsRow();
    const bodies: unknown[] = [
      { homeAirports: [] },
      { homeAirports: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG'] },
      { homeAirports: ['atl', 'ATL'] },
      { homeAirports: ['ATL'], zqfw1extra: 1 },
      { homeAirports: 'ATL' },
      { homeAirports: ['ZQ1'] },
      'not json',
    ];
    const messages = new Set<string>();
    for (const body of bodies) {
      const r = await put(body);
      expect(r.status).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      messages.add(r.body.error!.message);
      expect(r.text).not.toMatch(/zqfw1extra|ZQ1|GGG/);
    }
    expect(messages.size).toBe(1);
    expect(await settingsRow()).toEqual(before);
  });

  it('FW1-I1: configured is true with a non-blank key and false with a blank one, and no answer ever holds the key', async () => {
    await withEnv('SERPAPI_KEY', KEY, async () => {
      const r = await get();
      expect((r.body.data as { configured: boolean }).configured).toBe(true);
      expect(r.text).not.toContain(KEY);
      const p = await put({ homeAirports: ['ATL'] });
      expect((p.body.data as { configured: boolean }).configured).toBe(true);
      expect(p.text).not.toContain(KEY);
    });
    await withEnv('SERPAPI_KEY', '   ', async () => {
      expect(((await get()).body.data as { configured: boolean }).configured).toBe(false);
    });
  });

  it('FW1-I1: a read-scope token may GET and is refused on PUT; no credential is 401 on both', async () => {
    expect((await get(readTok)).status).toBe(200);
    const refused = await put({ homeAirports: ['ATL'] }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect(await settingsRow()).toEqual([]);
    expect((await get(null)).status).toBe(401);
    expect((await put({ homeAirports: ['ATL'] }, null)).status).toBe(401);
    expect(await settingsRow()).toEqual([]);
  });

  it('FW1-I2: the cap is 200 for unset, empty, non-numeric and negative values, 0 pauses, 12 is 12 and 9999 is clamped to 5000', async () => {
    const capFor = async (value: string | undefined) =>
      withEnv('FARE_WATCH_MONTHLY_CAP', value, async () => ((await get()).body.data as { cap: number }).cap);
    expect(await capFor(undefined)).toBe(200);
    expect(await capFor('')).toBe(200);
    expect(await capFor('abc')).toBe(200);
    expect(await capFor('-3')).toBe(200);
    expect(await capFor('0')).toBe(0);
    expect(await capFor('12')).toBe(12);
    expect(await capFor('9999')).toBe(5000);
  });

  it('FW1-I2: this month\'s usage row shows in used, last month\'s does not', async () => {
    await q(`INSERT INTO fare_search_usage (month, used) VALUES ((date_trunc('month', CURRENT_DATE) - interval '1 month')::date, 150)`);
    expect(((await get()).body.data as { used: number }).used).toBe(0);
    await q(`INSERT INTO fare_search_usage (month, used) VALUES (date_trunc('month', CURRENT_DATE)::date, 17)`);
    expect(((await get()).body.data as { used: number }).used).toBe(17);
  });
});
