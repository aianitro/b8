// PL1 — the member pin-colour route through the real handler, store and Postgres. Carried over from
// the old `places.test.ts` by TV1d (SPEC-TV1d.md, Named test cases), which deleted that file with the
// visit and plan routes it mostly tested. Every case here keeps its PL1 id and its assertions about the
// colour; what was dropped is only what read the old visited-places table or the removed GET, and each
// such line is listed with its reason in EVIDENCE-TV1d.md:
//   PL1-I8   PATCH sets a palette colour, refuses one another member holds, changes nothing else.
//   PL1-I9   A member inserted with no colour gets the first free key, and still a key when all 8 are held.
//   PL1-I10  The database itself refuses an unknown colour (the colour CHECK; the visit CHECKs went with
//            their table).
//   PL1-I6   An unknown member is 404 with the one fixed body (the PATCH part of I6).
//   PL1-I12  No credential is 401; a read-scope token is 403 INSUFFICIENT_SCOPE; the peer may write.
//   PL1-I13  A PATCH, success or refusal, leaves the ledger, budget, trip and loyalty rows as seeded.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../../auth/secondUserTestKit.ts`), a second user is enrolled as the peer, a read-scope token
// is minted with `createPersonalToken`, and the handler is called directly with a `NextRequest`.
// `resetAuth` truncates the users (and, by cascade, every household member) of this scratch database,
// so the members are exactly the ones seeded here, which PL1-I9's palette arithmetic depends on.
//
// EVERYTHING IS FABRICATED: members named `ZQPL1 …`. CLEANUP IS OF THIS SUITE'S OWN ROWS, in
// foreign-key order. The database this runs on has no old place table (TV1d), so nothing here may
// name one.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { PinColorSchema } from '@b8/contracts/places';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../../auth/secondUserTestKit';
import * as memberRoute from './[id]/route';

// The palette keys in palette order, read through the schema the column's values are checked against. The old suite
// imported the key list itself; Block X of SPEC-TV1d.md may leave that list unexported (its only non-test reader is the
// schema in its own file), and `.options` is the same list in the same order.
const PIN_PALETTE_KEYS = PinColorSchema.options;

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
const patch = async (id: number | string, body: unknown, who: Who = owner) =>
  read(await memberRoute.PATCH(req('PATCH', `/places/members/${id}`, who, body), { params: Promise.resolve({ id: String(id) }) }));

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number, c: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQPL1 %'`;

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL1 Program'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL1 %'`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl1_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl1_acct'`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL1 Category'`);
  await q(`DELETE FROM trips WHERE name = 'ZQPL1 Trip'`);
}

/** The tables the colour route must never touch, this suite's rows of each, as JSON text (I13). */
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
/** `household_members` in full, as JSON text: "the table is byte-identical". */
const membersTable = async () => (await q('SELECT row_to_json(x)::text AS r FROM household_members x ORDER BY 1')).rows.map((r) => r.r);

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
  // One row in each table the colour route must not touch (I13).
  await q(`INSERT INTO accounts (id, name, type, access_token) VALUES ('zqpl1_acct', 'ZQPL1 Card', 'credit', 'zqpl1-access')`);
  await q(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ('zqpl1-t1', 'zqpl1_acct', DATE '2001-01-02', 4, 'ZQPL1 Shop')`);
  await q(`INSERT INTO budget_categories (name, annual_budget) VALUES ('ZQPL1 Category', 4)`);
  await q(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQPL1 Trip', 'year', '2001', '2001')`);
  const program = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQPL1 Program', 'hotel', 'points') RETURNING id`)).id;
  await q(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, 'ZQPL1N1')`, [a, program]);
  others = await otherTables();
}, 60_000);

beforeEach(async () => {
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

describe('places members route (PL1, carried over by TV1d)', () => {
  it('PL1-I8: PATCH sets a palette colour, refuses one another member holds, and changes nothing else', async () => {
    const names = async () => (await q(`SELECT id, display_name, user_id, created_at::text FROM household_members WHERE id IN ($1, $2, $3) ORDER BY id`, [a, b, c])).rows;
    const before = await names();
    const set = await patch(a, { pinColor: 'violet' });
    expect(set.status).toBe(200);
    expect(set.body.data).toEqual({ id: a, pinColor: 'violet' });
    // Was read back through the removed GET /api/v1/places; the stored column is the same fact.
    expect((await one('SELECT pin_color FROM household_members WHERE id = $1', [a])).pin_color).toBe('violet');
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

  it('PL1-I10: the database itself refuses an unknown colour', async () => {
    const refuse = async (sql: string, values: unknown[]) => {
      try { await q(sql, values); return 'stored'; } catch (e) { return (e as { code?: string }).code; }
    };
    expect(await refuse(`UPDATE household_members SET pin_color = 'chartreuse' WHERE id = $1`, [a])).toBe('23514');
    expect((await one('SELECT pin_color FROM household_members WHERE id = $1', [a])).pin_color).toBe('blue');
  });

  it('PL1-I6: an unknown member is 404 with the one fixed body, and a malformed id is 400; nothing is written', async () => {
    const before = await membersTable();
    const m404 = await patch(2 ** 30, { pinColor: 'pink' });
    expect(m404.status).toBe(404);
    expect(m404.body.error!.code).toBe('NOT_FOUND');
    // The one 404 body, byte for byte (I6 compared it with the removed visit routes' 404; the sentence is the same).
    expect(m404.text).toBe(JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'No such record.' } }));
    for (const id of ['abc', '0', '-1', '01', '1.5']) {
      const r = await patch(id, { pinColor: 'pink' });
      expect(r.status, id).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await membersTable()).toEqual(before);
  });

  it('PL1-I12: no credential is 401; a read token is refused the write; the peer writes a member with no login', async () => {
    const before = await membersTable();
    expect((await patch(a, { pinColor: 'pink' }, null)).status).toBe(401);
    const refused = await patch(a, { pinColor: 'pink' }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error!.code).toBe('INSUFFICIENT_SCOPE');
    expect(await membersTable()).toEqual(before);
    // The peer: the owner's household, a member with no login, written.
    expect((await one('SELECT user_id FROM household_members WHERE id = $1', [c])).user_id).toBeNull();
    expect((await patch(c, { pinColor: 'teal' }, peer)).status).toBe(200);
    expect((await one('SELECT pin_color FROM household_members WHERE id = $1', [c])).pin_color).toBe('teal');
  });

  it('PL1-I13: every PATCH, success and refusal, leaves the ledger, budget, trip and loyalty rows exactly as seeded', async () => {
    expect(Object.values(others).every((rows) => rows.length === 1)).toBe(true);
    await patch(a, { pinColor: 'red' });
    await patch(b, { pinColor: 'red' });
    await patch(2 ** 30, { pinColor: 'red' });
    await patch(a, { pinColor: 'gold' }, readTok);
    await patch(a, { pinColor: 'gold' }, null);
    expect(await otherTables()).toEqual(others);
  });
});
