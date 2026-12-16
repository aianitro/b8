// PL1 — the places routes through the real handlers, store and Postgres (PL1-I1 to I14): the read's
// shape and order, the upsert and its null year, delete, counts that overlapping members cannot
// multiply, orphans, every refusal, the year ceiling on Postgres's calendar, pin colours, the insert
// rule for a member with no colour, the database's own invariants, member deletion, auth and scope,
// no side effects on any other table, and the page loader agreeing with the API.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`), a second user is enrolled as the peer, a read-scope token is
// minted with `createPersonalToken`, and each handler is called directly with a `NextRequest`.
// `resetAuth` truncates the users (and, by cascade, every household member and visit) of this scratch
// database, so the members the routes report are exactly the ones seeded here.
//
// "NOTHING CHANGED" IS A WHOLE SNAPSHOT: every row of the tables in question, as JSON, before and
// after. The ledger, budget, trip and loyalty tables each get one fabricated row so the no-side-effect
// check (I13) is not vacuous.
//
// EVERYTHING IS FABRICATED: members named `ZQPL1 …`, codes from the public catalogs, and fixed years
// (2001 valid; 1899 and 2099 refused), which holds while the current year is between 2001 and 2098.
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadPlaces } from '@/lib/placesStore';
import { resolvePlacesParams } from '@/lib/places/params';
import { PIN_PALETTE_KEYS, PlacesResponseSchema, PlaceVisitPutResponseSchema, PlaceVisitDeleteResponseSchema } from '@b8/contracts/places';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as placesRoute from './route';
import * as visitRoute from './visits/[memberId]/[kind]/[code]/route';
import * as memberRoute from './members/[id]/route';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success: boolean; data?: unknown; error?: { code: string; message: string } } };

function req(method: string, path: string, who: Who, body?: unknown): NextRequest {
  const headers: Record<string, string> = { host: 'localhost:3000', ...auth(who) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new NextRequest(`${ORIGIN}/api/v1${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
}
async function read(r: Response): Promise<Answer> {
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const get = async (who: Who = owner) => read(await placesRoute.GET(req('GET', '/places', who)));
const put = async (memberId: number | string, kind: string, code: string, body: unknown, who: Who = owner) =>
  read(await visitRoute.PUT(req('PUT', `/places/visits/${memberId}/${kind}/${code}`, who, body),
    { params: Promise.resolve({ memberId: String(memberId), kind, code }) }));
const del = async (memberId: number | string, kind: string, code: string, who: Who = owner) =>
  read(await visitRoute.DELETE(req('DELETE', `/places/visits/${memberId}/${kind}/${code}`, who),
    { params: Promise.resolve({ memberId: String(memberId), kind, code }) }));
const patch = async (id: number | string, body: unknown, who: Who = owner) =>
  read(await memberRoute.PATCH(req('PATCH', `/places/members/${id}`, who, body), { params: Promise.resolve({ id: String(id) }) }));

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number, c: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQPL1 %'`;

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL1 Program'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL1 %'`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl1_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl1_acct'`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL1 Category'`);
  await q(`DELETE FROM trips WHERE name = 'ZQPL1 Trip'`);
}

/** The tables places code must never touch, this suite's rows of each, as JSON text (I13). */
async function otherTables(): Promise<Record<string, string[]>> {
  const tables: [string, string][] = [
    ['transactions', `account_id = 'zqpl1_acct'`],
    ['accounts', `id = 'zqpl1_acct'`],
    ['budget_categories', `name = 'ZQPL1 Category'`],
    ['trips', `name = 'ZQPL1 Trip'`],
    ['loyalty_memberships', `member_id IN (${MEMBERS})`],
  ];
  const out: Record<string, string[]> = {};
  for (const [t, where] of tables) out[t] = (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x WHERE ${where} ORDER BY 1`)).rows.map((r) => r.r);
  return out;
}
/** `place_visits` and `household_members` in full, as JSON text: "the tables are byte-identical". */
async function placesTables(): Promise<{ visits: string[]; members: string[] }> {
  const all = async (t: string) => (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x ORDER BY 1`)).rows.map((r) => r.r);
  return { visits: await all('place_visits'), members: await all('household_members') };
}
const rowCount = async (member: number, kind: string, code: string) =>
  Number((await one('SELECT count(*)::int AS n FROM place_visits WHERE member_id = $1 AND place_kind = $2 AND place_code = $3', [member, kind, code])).n);
const pgYear = async () => Number((await one('SELECT EXTRACT(YEAR FROM CURRENT_DATE)::int AS y')).y);
const seedVisit = (member: number, kind: string, code: string, year: number | null = null) =>
  q('INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES ($1, $2, $3, $4)', [member, kind, code, year]);

let others: Record<string, string[]>;

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqpl1 read', scope: 'read', userId: owner.userId })).token };
  // Members inserted in this order, with no colour: the trigger hands out blue, orange, green.
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL1 Alice') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL1 Bob') RETURNING id`)).id;
  c = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL1 Cleo') RETURNING id`)).id;
  // One row in each table places code must not touch (I13).
  await q(`INSERT INTO accounts (id, name, type, access_token) VALUES ('zqpl1_acct', 'ZQPL1 Card', 'credit', 'zqpl1-access')`);
  await q(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ('zqpl1-t1', 'zqpl1_acct', DATE '2001-01-02', 4, 'ZQPL1 Shop')`);
  await q(`INSERT INTO budget_categories (name, annual_budget) VALUES ('ZQPL1 Category', 4)`);
  await q(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQPL1 Trip', 'year', '2001', '2001')`);
  const program = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQPL1 Program', 'hotel', 'points') RETURNING id`)).id;
  await q(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, 'ZQPL1N1')`, [a, program]);
  others = await otherTables();
}, 60_000);

beforeEach(async () => {
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`UPDATE household_members SET pin_color = CASE id WHEN $1 THEN 'blue' WHEN $2 THEN 'orange' ELSE 'green' END WHERE id IN ($1, $2, $3)`, [a, b, c]);
});

// I13: after every test, the other domains' rows are exactly as seeded.
afterEach(async () => {
  expect(await otherTables()).toEqual(others);
});

afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

// ─── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('places routes', () => {
  it('PL1-I1: GET returns the members in id order with palette colours and integer zero counts, no visits, and nothing about logins', async () => {
    const r = await get();
    expect(r.status).toBe(200);
    const data = PlacesResponseSchema.parse(r.body.data);
    expect(data.members.map((m) => m.id)).toEqual([a, b, c]);
    expect(a < b && b < c).toBe(true);
    expect(data.members.map((m) => m.displayName)).toEqual(['ZQPL1 Alice', 'ZQPL1 Bob', 'ZQPL1 Cleo']);
    expect(data.members.map((m) => m.pinColor)).toEqual(['blue', 'orange', 'green']);
    for (const m of data.members) expect(m.counts).toStrictEqual({ countries: 0, states: 0, parks: 0 });
    expect(data.visits).toEqual([]);
    expect(r.text).not.toMatch(/user_?id|userId|token|session/i);
    expect(r.text).not.toContain(owner.token);
  });

  it('PL1-I2: PUT stores a visit, is idempotent, and PUT null clears the year but keeps the row', async () => {
    const first = await put(a, 'country', 'FR', { year: 2001 });
    expect(first.status).toBe(200);
    expect(PlaceVisitPutResponseSchema.parse(first.body.data)).toEqual({
      visit: { memberId: a, kind: 'country', code: 'FR', year: 2001 }, counts: { countries: 1, states: 0, parks: 0 },
    });
    const stamp = (await one('SELECT updated_at::text AS u FROM place_visits WHERE member_id = $1', [a])).u;
    const again = await put(a, 'country', 'FR', { year: 2001 });
    expect(again.status).toBe(200);
    expect(again.text).toBe(first.text);
    expect(await rowCount(a, 'country', 'FR')).toBe(1);
    expect((await one('SELECT updated_at::text AS u FROM place_visits WHERE member_id = $1', [a])).u).toBe(stamp);
    const cleared = await put(a, 'country', 'FR', { year: null });
    expect(cleared.status).toBe(200);
    expect((cleared.body.data as { visit: { year: unknown } }).visit.year).toBeNull();
    expect(await rowCount(a, 'country', 'FR')).toBe(1);
    expect((await one('SELECT first_year FROM place_visits WHERE member_id = $1', [a])).first_year).toBeNull();
    const after = PlacesResponseSchema.parse((await get()).body.data);
    expect(after.visits).toEqual([{ memberId: a, kind: 'country', code: 'FR', year: null }]);
  });

  it('PL1-I3: DELETE removes the visit; a second DELETE is 200 with removed: false', async () => {
    await put(a, 'country', 'FR', { year: 2001 });
    const gone = await del(a, 'country', 'FR');
    expect(gone.status).toBe(200);
    expect(PlaceVisitDeleteResponseSchema.parse(gone.body.data)).toEqual({ removed: true, counts: { countries: 0, states: 0, parks: 0 } });
    const twice = await del(a, 'country', 'FR');
    expect(twice.status).toBe(200);
    expect(twice.body.data).toEqual({ removed: false, counts: { countries: 0, states: 0, parks: 0 } });
    expect(await rowCount(a, 'country', 'FR')).toBe(0);
  });

  it('PL1-I4: counts are per member and kind, never multiplied by members sharing a place; visits in the S11 order', async () => {
    for (const [m, k, code] of [[b, 'park', 'yose'], [a, 'park', 'yell'], [b, 'state', 'NY'], [a, 'country', 'FR'], [b, 'state', 'CA'],
      [a, 'state', 'CA'], [b, 'country', 'FR'], [a, 'country', 'DE'], [b, 'park', 'yell']] as const) {
      expect((await put(m, k, code, { year: null })).status).toBe(200);
    }
    const data = PlacesResponseSchema.parse((await get()).body.data);
    expect(data.members.map((m) => m.counts)).toEqual([
      { countries: 2, states: 1, parks: 1 }, { countries: 1, states: 2, parks: 2 }, { countries: 0, states: 0, parks: 0 },
    ]);
    expect(data.visits.map((v) => `${v.memberId === a ? 1 : 2} ${v.kind} ${v.code}`)).toEqual([
      '1 country DE', '1 country FR', '1 state CA', '1 park yell',
      '2 country FR', '2 state CA', '2 state NY', '2 park yell', '2 park yose',
    ]);
  });

  it('PL1-I5: an orphan row is neither listed nor counted, DELETE cleans it up, and PUT refuses its code', async () => {
    await seedVisit(c, 'country', 'ZZ', 2001);
    await put(c, 'country', 'JP', { year: null });
    const data = PlacesResponseSchema.parse((await get()).body.data);
    expect(data.visits).toEqual([{ memberId: c, kind: 'country', code: 'JP', year: null }]);
    expect(data.members.find((m) => m.id === c)!.counts).toEqual({ countries: 1, states: 0, parks: 0 });
    const refused = await put(c, 'country', 'ZZ', { year: null });
    expect(refused.status).toBe(400);
    expect(refused.body.error!.code).toBe('INVALID_INPUT');
    const gone = await del(c, 'country', 'ZZ');
    expect(gone.status).toBe(200);
    expect(gone.body.data).toEqual({ removed: true, counts: { countries: 1, states: 0, parks: 0 } });
    expect(await rowCount(c, 'country', 'ZZ')).toBe(0);
  });

  it('PL1-I6: every malformed request is 400 and writes nothing; an unknown member is 404 with one body', async () => {
    await put(a, 'country', 'FR', { year: 2001 });
    const before = await placesTables();
    const bad: [number | string, string, string, unknown][] = [
      [a, 'country', 'DE', { year: 0 }], [a, 'country', 'DE', { year: 1899 }], [a, 'country', 'DE', { year: 2099 }],
      [a, 'country', 'DE', { year: 2001.5 }], [a, 'country', 'DE', { year: '2001' }], [a, 'country', 'DE', {}],
      [a, 'country', 'DE', undefined], [a, 'country', 'DE', 'not json'], [a, 'country', 'DE', { year: 2001, extra: 1 }],
      [a, 'city', 'FR', { year: null }], [a, 'country', 'fr', { year: null }], [a, 'country', 'FRA', { year: null }],
      [a, 'state', 'PR', { year: null }], [a, 'park', 'muwo', { year: null }], [a, 'park', 'YELL', { year: null }],
      ['abc', 'country', 'FR', { year: null }], ['0', 'country', 'FR', { year: null }], ['-1', 'country', 'FR', { year: null }],
      ['01', 'country', 'FR', { year: null }], ['1.5', 'country', 'FR', { year: null }],
    ];
    for (const [m, k, code, body] of bad) {
      const r = await put(m, k, code, body);
      expect(r.status, `${m} ${k} ${code} ${JSON.stringify(body)}`).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    for (const [m, k, code] of [['abc', 'country', 'FR'], ['0', 'country', 'FR'], ['01', 'country', 'FR'], [a, 'city', 'FR'], [a, 'country', 'fr'], [a, 'park', 'YELL']] as const) {
      expect((await del(m, k, code)).status, `${m} ${k} ${code}`).toBe(400);
    }
    expect(await placesTables()).toEqual(before);
    const missing = 2 ** 30;
    const p404 = await put(missing, 'country', 'FR', { year: null });
    const d404 = await del(missing, 'country', 'FR');
    const m404 = await patch(missing, { pinColor: 'pink' });
    expect([p404.status, d404.status, m404.status]).toEqual([404, 404, 404]);
    expect(p404.body.error!.code).toBe('NOT_FOUND');
    expect(d404.text).toBe(p404.text);
    expect(m404.text).toBe(p404.text);
    expect(await placesTables()).toEqual(before);
  });

  it('PL1-I7: this year on Postgres\'s calendar is accepted, next year is not', async () => {
    const y = await pgYear();
    expect((await put(a, 'country', 'FR', { year: y })).status).toBe(200);
    const next = await put(a, 'country', 'FR', { year: y + 1 });
    expect(next.status).toBe(400);
    expect((await one('SELECT first_year FROM place_visits WHERE member_id = $1', [a])).first_year).toBe(y);
  });

  it('PL1-I8: PATCH sets a palette colour, refuses one another member holds, and changes nothing else', async () => {
    await put(b, 'state', 'CA', { year: 2001 });
    const visits = (await placesTables()).visits;
    const names = async () => (await q(`SELECT id, display_name, user_id, created_at::text FROM household_members WHERE id IN ($1, $2, $3) ORDER BY id`, [a, b, c])).rows;
    const before = await names();
    const set = await patch(a, { pinColor: 'violet' });
    expect(set.status).toBe(200);
    expect(set.body.data).toEqual({ id: a, pinColor: 'violet' });
    expect(PlacesResponseSchema.parse((await get()).body.data).members.find((m) => m.id === a)!.pinColor).toBe('violet');
    const taken = await patch(b, { pinColor: 'violet' });
    expect(taken.status).toBe(400);
    expect(taken.body.error!.code).toBe('INVALID_INPUT');
    expect((await one('SELECT pin_color FROM household_members WHERE id = $1', [b])).pin_color).toBe('orange');
    expect((await patch(a, { pinColor: 'violet' })).status).toBe(200);
    for (const body of [{ pinColor: 'chartreuse' }, { pinColor: 'Blue' }, { pinColor: '' }, {}, { pinColor: 'teal', extra: 1 }]) {
      expect((await patch(a, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await patch(2 ** 30, { pinColor: 'teal' })).status).toBe(404);
    expect(await names()).toEqual(before);
    expect((await placesTables()).visits).toEqual(visits);
    expect((await one('SELECT pin_color FROM household_members WHERE id = $1', [a])).pin_color).toBe('violet');
  });

  it('PL1-I9: a member inserted with no colour gets the first free key, and still a key (never NULL, never an error) when all 8 are held', async () => {
    const held = async () => (await q('SELECT pin_color FROM household_members')).rows.map((r) => r.pin_color as string);
    const extra: number[] = [];
    const insert = async (n: number) => {
      const r = await one(`INSERT INTO household_members (display_name) VALUES ($1) RETURNING id, pin_color`, [`ZQPL1 Extra ${n}`]);
      extra.push(r.id);
      return r.pin_color as string;
    };
    try {
      // After resetAuth only this suite's three members exist: blue, orange and green are held.
      expect((await held()).sort()).toEqual(['blue', 'green', 'orange']);
      expect(await insert(1)).toBe('violet');
      // Hold every key, then insert one more member: the key at (member count mod 8).
      for (let n = 2; new Set(await held()).size < 8; n++) await insert(n);
      const count = (await held()).length;
      const next = await insert(99);
      expect(PIN_PALETTE_KEYS).toContain(next);
      expect(next).toBe(PIN_PALETTE_KEYS[count % 8]);
      expect(Number((await one('SELECT count(*)::int AS n FROM household_members WHERE pin_color IS NULL')).n)).toBe(0);
    } finally {
      if (extra.length) await q('DELETE FROM household_members WHERE id = ANY($1)', [extra]);
    }
  });

  it('PL1-I10: the database itself refuses a duplicate visit, a year out of range, an unknown kind, a bad park code and an unknown colour', async () => {
    await seedVisit(a, 'country', 'FR', 2001);
    const refuse = async (sql: string, values: unknown[]) => {
      try { await q(sql, values); return 'stored'; } catch (e) { return (e as { code?: string }).code; }
    };
    expect(await refuse('INSERT INTO place_visits (member_id, place_kind, place_code) VALUES ($1, $2, $3)', [a, 'country', 'FR'])).toBe('23505');
    expect(await refuse('INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES ($1, $2, $3, 1899)', [a, 'country', 'DE'])).toBe('23514');
    expect(await refuse('INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES ($1, $2, $3, 2101)', [a, 'country', 'DE'])).toBe('23514');
    expect(await refuse('INSERT INTO place_visits (member_id, place_kind, place_code) VALUES ($1, $2, $3)', [a, 'city', 'FR'])).toBe('23514');
    expect(await refuse('INSERT INTO place_visits (member_id, place_kind, place_code) VALUES ($1, $2, $3)', [a, 'park', 'YELL'])).toBe('23514');
    expect(await refuse(`UPDATE household_members SET pin_color = 'chartreuse' WHERE id = $1`, [a])).toBe('23514');
    expect(await rowCount(a, 'country', 'FR')).toBe(1);
  });

  it('PL1-I12: no credential is 401 everywhere; a read token reads and is refused every write; the peer reads and writes', async () => {
    for (const r of [await get(null), await put(a, 'country', 'FR', { year: null }, null), await del(a, 'country', 'FR', null), await patch(a, { pinColor: 'pink' }, null)]) {
      expect(r.status).toBe(401);
    }
    await put(a, 'country', 'FR', { year: 2001 });
    const before = await placesTables();
    expect((await get(readTok)).status).toBe(200);
    for (const r of [await put(a, 'country', 'DE', { year: null }, readTok), await del(a, 'country', 'FR', readTok), await patch(a, { pinColor: 'pink' }, readTok)]) {
      expect(r.status).toBe(403);
      expect(r.body.error!.code).toBe('INSUFFICIENT_SCOPE');
    }
    expect(await placesTables()).toEqual(before);
    // The peer: the owner's household, a member with no login, read and written.
    expect((await one('SELECT user_id FROM household_members WHERE id = $1', [c])).user_id).toBeNull();
    const seen = await get(peer);
    expect(seen.status).toBe(200);
    expect(PlacesResponseSchema.parse(seen.body.data).visits).toEqual([{ memberId: a, kind: 'country', code: 'FR', year: 2001 }]);
    expect((await put(c, 'park', 'acad', { year: 2001 }, peer)).status).toBe(200);
    expect((await patch(c, { pinColor: 'teal' }, peer)).status).toBe(200);
    expect((await del(a, 'country', 'FR', peer)).body.data).toEqual({ removed: true, counts: { countries: 0, states: 0, parks: 0 } });
  });

  it('PL1-I13: every route and method, success and refusal, leaves the ledger, budget, trip and loyalty rows exactly as seeded', async () => {
    expect(Object.values(others).every((rows) => rows.length === 1)).toBe(true);
    await get();
    await put(a, 'country', 'FR', { year: 2001 });
    await put(a, 'country', 'FR', { year: null });
    await put(a, 'park', 'muwo', { year: null });
    await patch(a, { pinColor: 'red' });
    await patch(b, { pinColor: 'red' });
    await del(a, 'country', 'FR');
    await del(2 ** 30, 'country', 'FR');
    await get(readTok);
    await put(a, 'state', 'CA', { year: null }, readTok);
    expect(await otherTables()).toEqual(others);
  });

  it('PL1-I14: the page loader returns exactly the GET body, and bad URL values resolve to world and countries', async () => {
    await put(a, 'country', 'FR', { year: 2001 });
    await put(b, 'park', 'yose', { year: null });
    expect(await loadPlaces()).toEqual((await get()).body.data);
    expect(resolvePlacesParams({ map: 'nonsense', bucket: 'nonsense' })).toEqual({ map: 'world', bucket: 'countries', kind: 'country' });
    expect(resolvePlacesParams({})).toEqual({ map: 'world', bucket: 'countries', kind: 'country' });
  });

  // Last, because it deletes a member the others use.
  it('PL1-I11: deleting a member removes exactly that member\'s visits and no other row', async () => {
    await put(b, 'country', 'FR', { year: null });
    await put(b, 'state', 'CA', { year: null });
    await put(c, 'country', 'FR', { year: 2001 });
    await put(c, 'park', 'zion', { year: null });
    const bobs = (await q('SELECT row_to_json(v)::text AS r FROM place_visits v WHERE member_id = $1 ORDER BY 1', [b])).rows;
    const membersBefore = Number((await one('SELECT count(*)::int AS n FROM household_members')).n);
    await q('DELETE FROM household_members WHERE id = $1', [c]);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_visits WHERE member_id = $1', [c])).n)).toBe(0);
    expect((await q('SELECT row_to_json(v)::text AS r FROM place_visits v WHERE member_id = $1 ORDER BY 1', [b])).rows).toEqual(bobs);
    expect(Number((await one('SELECT count(*)::int AS n FROM household_members')).n)).toBe(membersBefore - 1);
  });
});
