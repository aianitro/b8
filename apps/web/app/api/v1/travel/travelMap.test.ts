// TV1a — `GET /api/v1/travel/map` through the real handler, store and Postgres (TV1-M1 to M8,
// plan/tasks/TV1-travel-unify/SPEC.md acceptance #11): auth, the empty answer, both facts for one place, no parameter, an
// exact key set with no name or figure, no ledger read, the fixed order, and the pin colour as a palette key.
//
// IT WAS WRITTEN TO SHARE TV1a'S CONVERSION DATABASE (whose suite TV1d removed with the old place model), so it seeds its
// own `ZQTVMAP` members and items, asserts only on them (or on what a rolled-back transaction shows), and removes them again.
// Auth comes from `../trips/travelTestKit.ts`, never from `resetAuth` (whose TRUNCATE would cascade through
// household_members into the fixture).
//
// EVERYTHING IS FABRICATED: `ZQTVMAP` names, account `zqtvmap_acct`, small round figures, no currency sign. Dates are
// literals far from any clock (2001 Past, 2099 Upcoming). No clock is read and nothing is logged here (acceptance #22
// greps this directory).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { travelMapFrom } from '@/lib/travelStore';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';
import * as mapRoute from './map/route';

let auth: ConversionAuth;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

async function get(who: { bearer: string } | null, query = ''): Promise<{ status: number; text: string; body: { data?: unknown; error?: { code: string } } }> {
  const headers: Record<string, string> = { host: 'localhost:3000' };
  if (who) headers.authorization = `Bearer ${who.bearer}`;
  const r = await mapRoute.GET(new NextRequest(`${ORIGIN}/api/v1/travel/map${query}`, { headers }));
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const mapOf = async (query = ''): Promise<TravelMapResponse> => {
  const r = await get(auth.read, query);
  expect(r.status, r.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(r.body).data;
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let a: number, b: number, c: number;
const mine = () => new Set([a, b, c]);
const factsOf = async () => (await mapOf()).facts.filter((f) => mine().has(f.memberId));
const membersOf = async () => (await mapOf()).members.filter((m) => mine().has(m.id));

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqtvmap_acct')`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqtvmap_acct')`);
  await q(`DELETE FROM gifts WHERE merchant = 'ZQTVMAPGIFT'`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqtvmap_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqtvmap_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTVMAP%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTVMAP %'`);
}

/** An item named `ZQTVMAP <name>` with its places and members, seeded raw. */
async function item(name: string, o: {
  precision?: string | null; start?: string | null; end?: string | null; went?: boolean; needsConfirm?: boolean;
  places?: [string, string, string?][]; members?: number[]; note?: string; budget?: string;
}): Promise<number> {
  const precision = o.precision === undefined ? 'day' : o.precision;
  const start = o.start === undefined ? '2099-05-01' : o.start;
  const id = (await one(
    `INSERT INTO trips (name, note, precision, start_text, end_text, went, needs_confirm, budget) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric) RETURNING id`,
    [`ZQTVMAP ${name}`, o.note ?? null, precision, start, o.end === undefined ? start : o.end, o.went ?? false, o.needsConfirm ?? false, o.budget ?? null])).id as number;
  for (const [kind, code, placeName] of o.places ?? []) {
    await q('INSERT INTO trip_places (trip_id, place_kind, place_code, place_name) VALUES ($1, $2, $3, $4)', [id, kind, code, placeName ?? null]);
  }
  for (const m of o.members ?? []) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}

beforeAll(async () => {
  auth = await conversionAuth('zqtv map');
}, 60_000);
beforeEach(async () => {
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  a = await member('ZQTVMAP Ann', 'teal');
  b = await member('ZQTVMAP Bob', 'gold');
  c = await member('ZQTVMAP Cy', 'pink');
});
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TV1-M1 auth', () => {
  it('no credential is 401', async () => {
    expect((await get(null)).status).toBe(401);
  });

  it('a read-scope token may read it', async () => {
    expect((await get(auth.read)).status).toBe(200);
  });

  it('a full token may read it, and gets the same answer', async () => {
    const full = await get(auth.full);
    expect(full.status).toBe(200);
    expect(full.text).toBe((await get(auth.read)).text);
  });
});

describe('TV1-M2 nothing to show', () => {
  it('an empty database answers no members and no facts, never an error', async () => {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM trips');
      await client.query('DELETE FROM household_members');
      expect(TravelMapResponseSchema.parse(await travelMapFrom(client))).toEqual({ members: [], facts: [], cityFacts: [] });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('a member with no item has counts of zero, present and not absent, and no fact', async () => {
    expect(await membersOf()).toEqual([
      { id: a, pinColor: 'teal', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
      { id: b, pinColor: 'gold', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
      { id: c, pinColor: 'pink', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
    ]);
    expect(await factsOf()).toEqual([]);
  });
});

describe('TV1-M3 visited and planned', () => {
  it('a past item and an upcoming item for the same place and member give both facts, each with its item and label', async () => {
    const old = await item('Old', { precision: 'year', start: '2001', places: [['country', 'PT']], members: [a] });
    const next = await item('Next', { start: '2099-05-01', places: [['country', 'PT']], members: [a] });
    expect(await factsOf()).toEqual([
      { memberId: a, kind: 'country', code: 'PT', status: 'visited', itemId: old, label: '2001' },
      { memberId: a, kind: 'country', code: 'PT', status: 'planned', itemId: next, label: 'May 1, 2099' },
    ]);
    expect((await membersOf())[0].counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('a member not on the item has no fact; an item with no member, or no place, gives none', async () => {
    await item('Only A', { places: [['state', 'UT']], members: [a] });
    await item('Nobody', { places: [['state', 'NV']] });
    await item('Nowhere', { members: [b] });
    expect((await factsOf()).map((f) => `${f.memberId}:${f.code}`)).toEqual([`${a}:UT`]);
  });

  it('the earliest dated past item wins; an undated one only when no dated one exists, with label null', async () => {
    await item('Undated', { precision: null, start: null, end: null, places: [['country', 'NO']], members: [a, b] });
    const early = await item('Early', { precision: 'year', start: '2001', places: [['country', 'NO']], members: [a] });
    await item('Later', { precision: 'year', start: '2005', places: [['country', 'NO']], members: [a] });
    const facts = await factsOf();
    expect(facts.find((f) => f.memberId === a)).toMatchObject({ itemId: early, label: '2001', status: 'visited' });
    expect(facts.find((f) => f.memberId === b)).toMatchObject({ status: 'visited', label: null });
  });

  it('a went item with a future end is visited, not planned; a pending one with a past date is planned, not visited', async () => {
    await item('Went', { start: '2099-01-01', went: true, places: [['park', 'zion']], members: [a] });
    await item('Pending', { start: '2001-01-01', needsConfirm: true, places: [['park', 'arch']], members: [a] });
    expect((await factsOf()).map((f) => `${f.code}:${f.status}`)).toEqual(['UT:visited', 'UT:planned', 'arch:planned', 'zion:visited']);
    // PL7: zion and arch are single-state parks (UT), so UT is a fact too and counts once visited.
    expect((await membersOf())[0].counts).toEqual({ countries: 0, states: 1, parks: 1, territories: 0, cities: 0 });
  });

  it('a typed place pins and counts as its parent, once', async () => {
    await item('Kyoto', { precision: 'year', start: '2001', places: [['country', 'JP', 'Kyoto'], ['country', 'JP']], members: [c] });
    await item('Osaka', { precision: 'year', start: '2002', places: [['country', 'JP', 'Osaka']], members: [c] });
    expect((await factsOf()).map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['country:JP:visited']);
    expect((await membersOf())[2].counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('an orphan code on an item gives no fact and no count', async () => {
    await item('Orphan', { precision: 'year', start: '2001', places: [['country', 'ZZ']], members: [a] });
    expect(await factsOf()).toEqual([]);
    expect((await membersOf())[0].counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('the same country on three past items counts once', async () => {
    for (const y of ['2001', '2002', '2003']) await item(`Repeat ${y}`, { precision: 'year', start: y, places: [['country', 'IE']], members: [b] });
    expect((await membersOf())[1].counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 0, cities: 0 });
  });
});

describe('TV1-M4 no parameter', () => {
  it('a query string changes nothing, ?who= included', async () => {
    await item('Who', { places: [['country', 'PT']], members: [a, b] });
    const plain = (await get(auth.read)).text;
    expect((await get(auth.read, `?who=${a}`)).text).toBe(plain);
    expect((await get(auth.read, '?map=us&tab=past&x=1')).text).toBe(plain);
  });
});

describe('TV1-M5 nothing but ids, codes and labels', () => {
  it('the answer has exactly the contract\'s keys, at every level', async () => {
    await item('Keys', { places: [['country', 'PT']], members: [a] });
    const r = await get(auth.read);
    const data = r.body.data as TravelMapResponse;
    expect(Object.keys(data).sort()).toEqual(['cityFacts', 'facts', 'members']);
    for (const m of data.members) {
      expect(Object.keys(m).sort()).toEqual(['counts', 'id', 'pinColor']);
      expect(Object.keys(m.counts).sort()).toEqual(['cities', 'countries', 'parks', 'states', 'territories']);
    }
    for (const f of data.facts) expect(Object.keys(f).sort()).toEqual(['code', 'itemId', 'kind', 'label', 'memberId', 'status']);
  });

  it('no item name, note, line label, budget, amount or member name is in the text', async () => {
    const t = await item('Secret Name', { note: 'ZQTVMAPNOTE', budget: '77', places: [['country', 'PT']], members: [a] });
    await q(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQTVMAPLINE', 33)`, [t]);
    const text = (await get(auth.read)).text;
    for (const word of ['ZQTVMAP', 'Secret Name', 'ZQTVMAPNOTE', 'ZQTVMAPLINE', '77.00', '33.00', 'budget', 'estimate', 'actual', 'note', 'name']) {
      expect(text, word).not.toContain(word);
    }
  });
});

describe('TV1-M6 no ledger read', () => {
  it('a gift-masked charge on an item changes nothing in the answer', async () => {
    const t = await item('Gift', { places: [['country', 'PT']], members: [a] });
    const before = (await get(auth.read)).text;
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqtvmap_acct', 'ZQTVMAP Card', 'credit', TRUE)`);
    const row = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqtvmap-gift', 'zqtvmap_acct', DATE '2099-05-01', 12, 'ZQTVMAPGIFT POS', 'ZQTVMAPGIFT Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, NULL, $2)', [t, row]);
    const gift = (await one(
      `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
       VALUES ($1, $2, 'ZQTVMAPGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
      [auth.giverId, auth.ownerId])).id;
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [row, gift]);
    expect((await get(auth.read)).text).toBe(before);
  });
});

describe('TV1-M7 order', () => {
  it('members ascend by id; facts by member, then kind country, state, park, then code in byte order, visited before planned', async () => {
    await item('Mixed', {
      start: '2099-05-01',
      places: [['park', 'yose'], ['state', 'CA'], ['country', 'US'], ['country', 'CA'], ['park', 'acad'], ['state', 'AK']],
      members: [c, a],
    });
    await item('Past CA', { precision: 'year', start: '2001', places: [['country', 'CA']], members: [a] });
    const all = await mapOf();
    const ids = all.members.map((m) => m.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    expect((await factsOf()).map((f) => `${f.memberId === a ? 'a' : 'c'}:${f.kind}:${f.code}:${f.status}`)).toEqual([
      'a:country:CA:visited', 'a:country:CA:planned', 'a:country:US:planned', 'a:state:AK:planned', 'a:state:CA:planned', 'a:state:ME:planned',
      'a:park:acad:planned', 'a:park:yose:planned',
      'c:country:CA:planned', 'c:country:US:planned', 'c:state:AK:planned', 'c:state:CA:planned', 'c:state:ME:planned',
      'c:park:acad:planned', 'c:park:yose:planned',
    ]);
  });
});

describe('TV1-M8 pin colours', () => {
  it('a member\'s pin colour is the palette key as stored, never a hex', async () => {
    await q(`UPDATE household_members SET pin_color = 'violet' WHERE id = $1`, [b]);
    const m = (await membersOf()).find((x) => x.id === b)!;
    expect(m.pinColor).toBe('violet');
    for (const x of (await mapOf()).members) expect(x.pinColor).toMatch(/^[a-z]+$/);
  });
});
