// TV1d — the Travel record after the old place model is gone (TV1d-R1 to R9, plan/tasks/TV1-travel-unify/SPEC-TV1d.md,
// "Named test cases"): the five old tables and their function are absent while the pin-colour column and trigger
// survive; the six old route files and their registry rows are gone while the members route stays; an item's whole
// lifecycle, the map, "Did you go?" and "We already went", the fare watch, the transaction-sheet picker and badge, and
// the home airports all work; and the Travel pages' sources name nothing of the old model.
//
// THIS SUITE IS ONLY MEANINGFUL ON A DATABASE WITH NO OLD TABLE: it runs on the throwaway database migrated to HEAD
// (acceptance #14 to #16), where a stray query against a dropped table fails the case instead of passing quietly. R1
// asserts that precondition first.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey path, a second user
// is enrolled (the gift giver of R7 and a peer), a read-scope token is minted, and each handler is called directly with a
// `NextRequest`, in the style of `../trips/travelItems.test.ts`.
//
// DATES ARE LITERALS FAR FROM ANY CLOCK (2001 for Past, 2099 for Upcoming); the fare watch's "upcoming day" is produced by
// SQL from CURRENT_DATE. No JS clock is read.
//
// EVERYTHING IS FABRICATED: items `ZQTV …`, members `ZQTV Ann`, `ZQTV Bob`, accounts `zqtvr_…`, merchant tokens
// `ZQTVRPLAIN` and `ZQTVRGIFT`, small round figures, and no currency sign before a digit. Cleanup removes this suite's
// own rows only, and puts the home airports back as it found them.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { visibleTransactions } from '@/lib/giftReadPath';
import { tripBadgeSql } from '@/lib/transactionTripBadge';
import { tripInitial } from '@/lib/domain/tripBadge';
import { ROUTES } from '@/lib/giftSurfaceRegistry';
import { PinColorSchema } from '@b8/contracts/places';
import {
  TRIP_UNDATED_LABEL, TripDetailSchema, TripLinkReadResponseSchema, type TripDetail,
} from '@b8/contracts/trips';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { FareSettingsResponseSchema, FareWatchDetailResponseSchema, FareWatchResponseSchema } from '@b8/contracts/fares';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as tripsRoute from '../trips/route';
import * as tripRoute from '../trips/[id]/route';
import * as watchRoute from '../trips/[id]/fare-watch/route';
import * as linkRoute from '../transactions/[id]/trip/route';
import * as settingsRoute from '../fares/settings/route';
import * as mapRoute from './map/route';

// The palette keys in palette order, read through the schema the column's values are checked against. The old suite
// imported the key list itself; Block X of SPEC-TV1d.md may leave that list unexported (its only non-test reader is the
// schema in its own file), and `.options` is the same list in the same order.
const PIN_PALETTE_KEYS = PinColorSchema.options;

const WEB = fileURLToPath(new URL('../../../../', import.meta.url));

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string> = {}, body?: unknown): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth(who) },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}

let owner: EnrolledUser;
let two: EnrolledUser;
let readTok: { bearer: string };

const id$ = (id: number) => ({ id: String(id) });
const api = {
  create: (body: unknown, who: Who = owner) => call(tripsRoute.POST, 'POST', '/api/v1/trips', who, {}, body),
  detail: (id: number, who: Who = owner) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, id$(id)),
  patch: (id: number, body: unknown, who: Who = owner) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, who, id$(id), body),
  remove: (id: number, who: Who = owner) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, id$(id)),
  map: (who: Who = owner) => call(mapRoute.GET, 'GET', '/api/v1/travel/map', who),
  putWatch: (id: number, body: unknown, who: Who = owner) => call(watchRoute.PUT, 'PUT', `/api/v1/trips/${id}/fare-watch`, who, id$(id), body),
  getWatch: (id: number, who: Who = owner) => call(watchRoute.GET, 'GET', `/api/v1/trips/${id}/fare-watch`, who, id$(id)),
  delWatch: (id: number, who: Who = owner) => call(watchRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/fare-watch`, who, id$(id)),
  readLink: (txn: number, who: Who = owner) => call(linkRoute.GET, 'GET', `/api/v1/transactions/${txn}/trip`, who, id$(txn)),
  getSettings: (who: Who = owner) => call(settingsRoute.GET, 'GET', '/api/v1/fares/settings', who),
  putSettings: (homeAirports: unknown, who: Who = owner) => call(settingsRoute.PUT, 'PUT', '/api/v1/fares/settings', who, {}, { homeAirports }),
};

const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const mapOf = async (): Promise<TravelMapResponse> => {
  const a = await api.map();
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(a.body).data;
};
const created = async (body: Record<string, unknown>): Promise<TripDetail> => detailOf(await api.create(body), 201);

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zqtvr_acct';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id = '${ACCT}'`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
let ann: number, bob: number;
let homeBefore: string[] | null = null;

/** The six route files TV1d removed (SPEC-TV1d.md Q4), relative to apps/web. */
const REMOVED_ROUTES = [
  'app/api/v1/places/route.ts',
  'app/api/v1/places/visits/[memberId]/[kind]/[code]/route.ts',
  'app/api/v1/places/plans/route.ts',
  'app/api/v1/places/plans/[id]/route.ts',
  'app/api/v1/places/plans/[id]/visited/route.ts',
  'app/api/v1/places/plans/[id]/trip/route.ts',
];
/** The five dropped tables (SPEC-TV1d.md Q1). */
const OLD_TABLES = ['place_visits', 'place_plans', 'place_plan_members', 'trip_conversion_origins', 'trip_fare_watch_origins'];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTV R%'`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQTVR%'`);
  await q(`DELETE FROM transactions WHERE account_id = $1`, [ACCT]);
  await q(`DELETE FROM accounts WHERE id = $1`, [ACCT]);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ($1, 'ZQTV Retire Card', 'credit', TRUE)`, [ACCT]);
  const member = async (name: string) => (await one('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [name])).id as number;
  ann = await member('ZQTV Ann');
  bob = await member('ZQTV Bob');
}

async function txn(amount: string, token = 'ZQTVRPLAIN'): Promise<number> {
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
     VALUES ($1, $2, DATE '2099-04-02', $3::numeric, $4, $5, 'Travel') RETURNING id`,
    [`zqtvr-${++seq}`, ACCT, amount, `${token} POS`, `${token} Goods`])).id;
}
const rawTrip = async (name: string, precision: string | null, start: string | null, end = start): Promise<number> =>
  (await one('INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, $3, $4) RETURNING id', [`ZQTV ${name}`, precision, start, end])).id;
const linkRaw = (tripId: number, transactionId: number) =>
  q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, NULL, $2)', [tripId, transactionId]);
const sqlDay = async (expr: string): Promise<string> => (await one(`SELECT to_char(${expr}, 'YYYY-MM-DD') AS d`)).d;

async function seedGift(rows: number[]): Promise<void> {
  const id = (await one(
    `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
     VALUES ($1, $2, 'ZQTVRGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [two.userId, owner.userId])).id as number;
  for (const r of rows) {
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, id]);
  }
}

/** Every non-test .ts/.tsx file under the given apps/web directories, relative to apps/web. */
function sources(dirs: string[]): string[] {
  const out: string[] = [];
  const scan = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) scan(p);
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(relative(WEB, p));
    }
  };
  for (const d of dirs) scan(join(WEB, d));
  return out;
}

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqtv retire read', scope: 'read', userId: owner.userId })).token };
  const settings = await api.getSettings();
  homeBefore = FareSettingsResponseSchema.parse(settings.body.data).homeAirports;
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id = $1`, [ACCT]);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  // The home airports as found: an empty list cannot be PUT (one to six), so "none" is restored by removing the row.
  if (homeBefore && homeBefore.length > 0) await api.putSettings(homeBefore);
  else await q('DELETE FROM fare_settings');
  await resetAuth();
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TV1d-R1 old tables gone', () => {
  it('to_regclass is null for each of the five old tables and the memberless function is absent', async () => {
    for (const t of OLD_TABLES) {
      expect((await one('SELECT to_regclass($1) AS r', [`public.${t}`])).r, t).toBeNull();
    }
    expect((await one(`SELECT to_regprocedure('place_plan_members_drop_memberless()') AS r`)).r).toBeNull();
    expect(Number((await one(`SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'place_plan_members_drop_memberless'`)).n)).toBe(0);
  });

  it('no index or sequence named after an old table remains', async () => {
    const left = await q(`SELECT relname FROM pg_class WHERE relkind IN ('i', 'S') AND relname ~ '^(place_visits|place_plans|place_plan_members|trip_conversion_origins|trip_fare_watch_origins)'`);
    expect(left.rows).toEqual([]);
  });

  it('household_members.pin_color survives, and a member inserted without a colour gets a palette key (the trigger survived)', async () => {
    expect(Number((await one(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'household_members' AND column_name = 'pin_color'`)).n)).toBe(1);
    expect(Number((await one(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = 'household_members_pin_color_default' AND NOT tgisinternal`)).n)).toBe(1);
    const colour = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQTV Cy') RETURNING pin_color`)).pin_color as string;
    expect(PIN_PALETTE_KEYS).toContain(colour);
  });
});

describe('TV1d-R2 old routes gone', () => {
  it('none of the six removed route files exists, and the members route file does', () => {
    for (const f of REMOVED_ROUTES) expect(existsSync(join(WEB, f)), f).toBe(false);
    expect(existsSync(join(WEB, 'app/api/v1/places/members/[id]/route.ts'))).toBe(true);
    expect(existsSync(join(WEB, 'app/api/v1/places/placesResponses.ts'))).toBe(true);
  });

  it('the ROUTES registry has no entry for them and keeps the members route as no-transaction-data', () => {
    const files = ROUTES.map((r) => r.file);
    for (const f of REMOVED_ROUTES) expect(files, f).not.toContain(f);
    expect(ROUTES.find((r) => r.file === 'app/api/v1/places/members/[id]/route.ts')?.classes).toEqual(['no-transaction-data']);
  });
});

describe('TV1d-R3 item lifecycle without the old model', () => {
  it('create with two places (one typed inside a country), two members and a day period; read the same', async () => {
    const d = await created({
      name: 'ZQTV R3 Trip', precision: 'day', start: '2099-07-01', end: '2099-07-05',
      places: [{ kind: 'country', code: 'JP', name: 'Kyoto' }, { kind: 'country', code: 'IT' }], memberIds: [bob, ann],
    });
    expect([d.precision, d.start, d.end, d.tab]).toEqual(['day', '2099-07-01', '2099-07-05', 'upcoming']);
    expect(d.places).toEqual([{ kind: 'country', code: 'IT', visitedOn: null, visitedUntil: null }, { kind: 'country', code: 'JP', name: 'Kyoto', visitedOn: null, visitedUntil: null }]);
    expect(d.memberIds).toEqual([ann, bob].sort((x, y) => x - y));
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });

  it('a PATCH replaces places and members wholesale, and a DELETE removes the item with its places and members', async () => {
    const d = await created({ name: 'ZQTV R3 Patch', precision: 'month', start: '2099-05', end: '2099-05', places: [{ kind: 'country', code: 'JP' }], memberIds: [ann] });
    const p = detailOf(await api.patch(d.id, { places: [{ kind: 'state', code: 'CA' }], memberIds: [bob] }));
    expect([p.places, p.memberIds]).toEqual([[{ kind: 'state', code: 'CA', visitedOn: null, visitedUntil: null }], [bob]]);
    expect((await api.remove(d.id)).status).toBe(200);
    expect((await api.detail(d.id)).status).toBe(404);
    expect(Number((await one('SELECT (SELECT count(*) FROM trip_places WHERE trip_id = $1) + (SELECT count(*) FROM trip_members WHERE trip_id = $1) AS n', [d.id])).n)).toBe(0);
  });

  it('a read-scope token is refused create, patch and delete with INSUFFICIENT_SCOPE, and the item is unchanged', async () => {
    const d = await created({ name: 'ZQTV R3 Read', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    for (const r of [await api.create({ name: 'ZQTV R3 No' }, readTok), await api.patch(d.id, { memberIds: [] }, readTok), await api.remove(d.id, readTok)]) {
      expect([r.status, r.body.error?.code], r.text).toEqual([403, 'INSUFFICIENT_SCOPE']);
    }
    expect(detailOf(await api.detail(d.id, readTok))).toEqual(d);
  });

  it('a typed name on a park is still refused, and nothing is stored', async () => {
    const before = Number((await one(`SELECT count(*)::int AS n FROM trips WHERE name LIKE 'ZQTV R3%'`)).n);
    const r = await api.create({ name: 'ZQTV R3 Bad', places: [{ kind: 'park', code: 'yose', name: 'Valley' }] });
    expect([r.status, r.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect(Number((await one(`SELECT count(*)::int AS n FROM trips WHERE name LIKE 'ZQTV R3%'`)).n)).toBe(before);
  });
});

describe('TV1d-R4 map', () => {
  it('a past item answers a visited fact and an upcoming item a planned fact, with per-member counts, members by id', async () => {
    const past = await created({ name: 'ZQTV R4 Past', precision: 'year', start: '2001', end: '2001', places: [{ kind: 'country', code: 'JP' }], memberIds: [ann] });
    const up = await created({ name: 'ZQTV R4 Up', precision: 'month', start: '2099-05', end: '2099-05', places: [{ kind: 'country', code: 'IT' }], memberIds: [ann, bob] });
    const map = await mapOf();
    const ids = map.members.map((m) => m.id);
    expect([...ids].sort((x, y) => x - y)).toEqual(ids);
    const mine = map.facts.filter((f) => f.memberId === ann || f.memberId === bob).map((f) => `${f.memberId === ann ? 'ann' : 'bob'} ${f.code} ${f.status} ${f.itemId}`);
    expect(mine).toEqual([`ann IT planned ${up.id}`, `ann JP visited ${past.id}`, `bob IT planned ${up.id}`]);
    expect(map.members.find((m) => m.id === ann)?.counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 0, cities: 0 });
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });
});

describe('TV1d-R4 map access', () => {
  it('no credential is 401 on the map; a read-scope token reads it', async () => {
    expect((await api.map(null)).status).toBe(401);
    const r = await api.map(readTok);
    expect(r.status).toBe(200);
    TravelMapResponseSchema.parse((r.body as { data: unknown }).data);
  });
});

describe('TV1d-R5 pending and went', () => {
  it('an item made pending by direct insert is upcoming and planned on the map; went true clears it and the map shows visited', async () => {
    const t = await rawTrip('R5 Pending', 'day', '2001-03-01');
    await q('UPDATE trips SET needs_confirm = TRUE WHERE id = $1', [t]);
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'DE')`, [t]);
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [t, bob]);
    const d = detailOf(await api.detail(t));
    expect([d.tab, d.needsConfirm, d.went]).toEqual(['upcoming', true, false]);
    expect((await mapOf()).facts.filter((f) => f.memberId === bob && f.code === 'DE').map((f) => f.status)).toEqual(['planned']);
    const yes = detailOf(await api.patch(t, { went: true }));
    expect([yes.tab, yes.needsConfirm, yes.went]).toEqual(['past', false, true]);
    expect((await mapOf()).facts.filter((f) => f.memberId === bob && f.code === 'DE').map((f) => f.status)).toEqual(['visited']);
  });
});

describe('TV1d-R5 "We already went" and the question', () => {
  it('needsConfirm false alone clears the question; the ended item is then past by its date and visited', async () => {
    const t = await rawTrip('R5 Clear', 'day', '2001-03-01');
    await q('UPDATE trips SET needs_confirm = TRUE WHERE id = $1', [t]);
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'PE')`, [t]);
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [t, ann]);
    const d = detailOf(await api.patch(t, { needsConfirm: false }));
    expect([d.tab, d.needsConfirm, d.went]).toEqual(['past', false, false]);
    expect((await mapOf()).facts.filter((f) => f.memberId === ann && f.code === 'PE').map((f) => f.status)).toEqual(['visited']);
  });
});

describe('TV1d-R6 fare watch', () => {
  it('PUT on a dated upcoming item, re-PUT (an upsert that keeps checks and deals), GET, DELETE', async () => {
    const t = await rawTrip('R6 Watched', 'day', await sqlDay('CURRENT_DATE + 30'));
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [t, ann]);
    const first = await api.putWatch(t, { destinations: ['HND'], nights: 7 });
    expect(first.status, first.text).toBe(200);
    expect(FareWatchResponseSchema.parse(first.body.data).watch).toEqual({ tripId: t, destinations: ['HND'], nights: 7, targetPrice: null });
    const created0 = (await one('SELECT created_at::text AS c FROM trip_fare_watches WHERE trip_id = $1', [t])).c;
    // One check and one open deal, as the daily job would write them (fabricated round price).
    const check = Number((await one(
      `INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_at, checked_on, status, price)
       VALUES ($1, 'zqtvr-key', CURRENT_DATE + 30, CURRENT_DATE + 37, 1, 'ATL', 'HND', NOW(), CURRENT_DATE, 'ok', 400) RETURNING id`, [t])).id);
    await q(`INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, 'target', 'zqtvr-key', $2, 400)`, [t, check]);
    const again = await api.putWatch(t, { destinations: ['NRT'], nights: 5 });
    expect(again.status, again.text).toBe(200);
    expect((await one('SELECT created_at::text AS c FROM trip_fare_watches WHERE trip_id = $1', [t])).c).toBe(created0);
    expect(Number((await one('SELECT count(*)::int AS n FROM fare_checks WHERE trip_id = $1', [t])).n)).toBe(1);
    expect(Number((await one('SELECT count(*)::int AS n FROM fare_deals WHERE trip_id = $1', [t])).n)).toBe(1);
    const got = await api.getWatch(t);
    expect(got.status).toBe(200);
    expect(FareWatchDetailResponseSchema.parse(got.body.data).watch).toEqual({ tripId: t, destinations: ['NRT'], nights: 5, targetPrice: null });
    const gone = await api.delWatch(t);
    expect([gone.status, gone.body.data]).toEqual([200, { removed: true }]);
    expect(Number((await one('SELECT count(*)::int AS n FROM trip_fare_watches WHERE trip_id = $1', [t])).n)).toBe(0);
  });

  it('a watch on an undated item is refused with the TV1c sentence, and nothing is stored', async () => {
    const t = await rawTrip('R6 Undated', null, null);
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [t, ann]);
    const r = await api.putWatch(t, { destinations: ['HND'] });
    expect([r.status, r.body.error?.code, r.body.error?.message]).toEqual([400, 'INVALID_INPUT', 'Fare watching needs a trip with a day or a month.']);
    expect(Number((await one('SELECT count(*)::int AS n FROM trip_fare_watches WHERE trip_id = $1', [t])).n)).toBe(0);
  });
});

describe('TV1d-R7 picker and badge', () => {
  it('the transaction-sheet picker lists a dated item before an undated one', async () => {
    const dated = await rawTrip('R7 Dated', 'month', '2099-04');
    const undated = (await created({ name: 'ZQTV R7 Undated' })).id;
    const row = await txn('3');
    const options = apiSuccessResponseSchema(TripLinkReadResponseSchema).parse((await api.readLink(row)).body).data.options;
    const mine = options.filter((o) => o.name.startsWith('ZQTV R7'));
    expect(mine.map((o) => o.id)).toEqual([dated, undated]);
    expect(mine[1]).toMatchObject({ tab: 'past', periodLabel: TRIP_UNDATED_LABEL });
  });

  it('the badge SQL returns the item and its first letter for a linked Travel charge', async () => {
    const t = await rawTrip('R7 Badge', 'month', '2099-04');
    const row = await txn('4');
    await linkRaw(t, row);
    const r = await one(`SELECT ${tripBadgeSql('t')} AS trip FROM ${visibleTransactions(owner.userId)} t WHERE t.id = $1`, [row]);
    expect(r.trip).toEqual({ id: t, name: 'ZQTV R7 Badge' });
    expect(tripInitial(r.trip.name)).toBe('Z');
  });

  it('a gift-masked charge stays out of the item\'s figures for the recipient (negative control for eligibility)', async () => {
    const t = await rawTrip('R7 Figures', 'month', '2099-04');
    const plain = await txn('7');
    const gift = await txn('11', 'ZQTVRGIFT');
    await linkRaw(t, plain);
    await linkRaw(t, gift);
    await seedGift([gift]);
    const masked = await api.detail(t, owner);
    expect(detailOf(masked)).toMatchObject({ actual: '7.00', chargeCount: 1 });
    expect(masked.text).not.toContain('ZQTVRGIFT');
    expect(detailOf(await api.detail(t, two))).toMatchObject({ actual: '18.00', chargeCount: 2 });
  });
});

describe('TV1d-R8 home airports', () => {
  it('the caller rules of placesResponses still hold: no credential 401, a read token reads and is refused the PUT', async () => {
    expect((await api.getSettings(null)).status).toBe(401);
    expect((await api.putSettings(['ATL'], null)).status).toBe(401);
    expect((await api.getSettings(readTok)).status).toBe(200);
    const refused = await api.putSettings(['ATL'], readTok);
    expect([refused.status, refused.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
  });

  it('PUT stores the home airports upper-cased and GET reads them for either person; a duplicate is refused', async () => {
    const put = await api.putSettings(['atl', 'JFK']);
    expect(put.status, put.text).toBe(200);
    expect(FareSettingsResponseSchema.parse((await api.getSettings(two)).body.data).homeAirports).toEqual(['ATL', 'JFK']);
    const bad = await api.putSettings(['ATL', 'ATL']);
    expect([bad.status, bad.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
  });
});

describe('TV1d-R9 no old surface in the page loads', () => {
  it('the /travel and /travel/[id] modules and lib/travel import and name none of the removed stores or components', () => {
    const NAMES = /(^|[^A-Za-z0-9_])(PlanWriteRequestSchema|PlansResponseSchema|PlanCreateResponseSchema|PlanDeleteResponseSchema|PlanVisitedResponseSchema|PlanTripWriteRequestSchema|PlanTripOptionSchema|TripPlacesSchema|PlanSchema|PlacePlan|PlanIdSchema|orderTripOptions|orderPlansForTrip|comparePlans|yearForMarkedVisit|PLAN_TRIP_OPTIONS_CAP|PlaceVisitPutRequestSchema|PlaceVisitPutResponseSchema|PlaceVisitDeleteResponseSchema|PlacesResponseSchema|plansForWho|groupPlans|hollowPins|visitPath|loadPlaces|loadPlans|loadTripOptions|loadTripPlaces|createPlan|replacePlan|deletePlan|markPlanVisited|setPlanTrip|putVisit|deleteVisit|PlacesBucketTabs|PlacesList|PlacesVisitCell|PlacePlans|PlacePlanForm|PlacePlanRow|TripPlaces|TripHeader|TripAddControl|TripForm|placePlansStore)([^A-Za-z0-9_]|$)/;
    const files = sources(['app/travel', 'lib/travel']);
    expect(files).toEqual(expect.arrayContaining(['app/travel/page.tsx', 'app/travel/[id]/page.tsx', 'lib/travel/travelPage.ts']));
    expect(files.filter((f) => NAMES.test(readFileSync(join(WEB, f), 'utf8')))).toEqual([]);
    // The scan is not vacuous: it catches a removed name and leaves a retained look-alike alone.
    expect(NAMES.test("import { loadPlans } from '@/lib/placePlansStore';")).toBe(true);
    expect(NAMES.test("import PlacePlanPlace from './PlacePlanPlace';")).toBe(false);
  });

  it('the kept map helpers import nothing from the place-plan contract (the planPins trap, CONTRACT.md TV1d)', () => {
    for (const f of ['lib/places/planPins.ts', 'lib/places/pinTips.ts', 'components/PlacesMap.tsx', 'lib/travel/travelMap.ts']) {
      expect(readFileSync(join(WEB, f), 'utf8'), f).not.toMatch(/@b8\/contracts\/placePlans|planIsPast/);
    }
  });
});
