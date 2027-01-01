// TR1aj — repositioning a travel item's cover photo through the real handlers and Postgres
// (plan/tasks/TR1aj-cover-reposition/SPEC.md, acceptance #5 and #6, negative controls #1 to #16): the PATCH stores the point
// and answers what the column holds, changes nothing else (version, upload time, bytes, money), is refused with the one 404
// for every "no such photo" and never inserts, refuses out-of-range and non-numeric bodies with a 400, rounds once to two
// decimals, and a replace resets the point while a remove drops it. The list and the detail always carry the same point.
//
// TIER 2, collected by `vitest.integration.config.mts`. A sibling of `tripCover.test.ts` (TR1ag) with the same harness:
// handlers called directly with a `NextRequest`, credentials from `travelTestKit.ts` (`conversionAuth`, no `resetAuth`).
//
// FIXTURE IMAGES ARE THE TINY FABRICATED JPEG AND PNG ARRAYS of `tripCover.test.ts`; the 1 MiB body is zeros behind a JPEG
// prefix. No live network. VERSIONS ARE COMPARED FOR EQUALITY AND INEQUALITY ONLY, never against a clock.
//
// EVERYTHING IS FABRICATED: items named `ZQ1AJ …`, the account `zq1aj_acct`, small figures, no dollar sign before a digit.
// CLEANUP IS OF THIS SUITE'S OWN ROWS; deleting its trips cascades to their covers, lines and charge links.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import {
  TripCoverFocusResponseSchema, TripCoverResponseSchema, TripDetailSchema, TripListResponseSchema,
  type TripCoverFocus, type TripDetail, type TripSummary,
} from '@b8/contracts/trips';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as coverRoute from './[id]/cover/route';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = { bearer: string } | null;
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
interface Answer { status: number; bytes: Uint8Array; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

let auth: ConversionAuth;
const full = (): Who => auth.full;

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string>, body?: Uint8Array | string, contentType?: string): Promise<Answer> {
  const headers: Record<string, string> = { host: 'localhost:3000', ...(who === null ? {} : bearer(who.bearer)) };
  if (contentType) headers['content-type'] = contentType;
  const req = new NextRequest(`${ORIGIN}${path}`, { method, headers, body } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const bytes = new Uint8Array(await r.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* an image, or no body */ }
  return { status: r.status, bytes, text, body: parsed };
}

const cover = {
  put: (id: number | string, bytes: Uint8Array, who: Who = full()) =>
    call(coverRoute.PUT, 'PUT', `/api/v1/trips/${id}/cover`, who, { id: String(id) }, bytes, 'image/jpeg'),
  get: (id: number | string, who: Who = full()) => call(coverRoute.GET, 'GET', `/api/v1/trips/${id}/cover?v=1`, who, { id: String(id) }),
  del: (id: number | string, who: Who = full()) => call(coverRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/cover`, who, { id: String(id) }),
  /** A PATCH with a JSON body; `raw` sends the string as it is (invalid JSON, an empty body). */
  patch: (id: number | string, body: unknown, who: Who = full(), raw = false) =>
    call(coverRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/cover`, who, { id: String(id) }, raw ? (body as string) : JSON.stringify(body), 'application/json'),
};
const api = {
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, full(), {}),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, full(), { id: String(id) }),
  rename: (id: number, name: string) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, full(), { id: String(id) }, JSON.stringify({ name }), 'application/json'),
  create: (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', full(), {}, JSON.stringify(body), 'application/json'),
};

const versionOf = (a: Answer): number | null => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripCoverResponseSchema).parse(a.body).data.coverVersion;
};
const focusOf = (a: Answer): TripCoverFocus => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripCoverFocusResponseSchema).parse(a.body).data.coverFocus;
};
const detailOf = (a: Answer): TripDetail => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const listed = async (id: number): Promise<TripSummary> => {
  const a = await api.list('past');
  expect(a.status, a.text).toBe(200);
  const row = apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips.find((t) => t.id === id);
  expect(row, `trip ${id} in the past list`).toBeDefined();
  return row!;
};
/** The detail's and the list row's point, asserted equal (#13), and returned. */
async function bothFocus(id: number): Promise<TripCoverFocus | null> {
  const d = detailOf(await api.detail(id)).coverFocus;
  const l = (await listed(id)).coverFocus;
  expect(l).toEqual(d);
  return d;
}

// ─── Fixture bytes ─────────────────────────────────────────────────────────────────────────────

const JPEG = (tail = 0) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, tail & 0xff]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
function bigJpeg(n: number): Uint8Array {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff], 0);
  b[n - 1] = 0x5a;
  return b;
}

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zq1aj_acct';
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id LIKE 'zq1aj%')`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1AJ%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq1aj%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1aj%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES
             ($1, 'ZQ1AJ Card', 'credit', 'QMSK', 'zq1aj-secret-access-token', TRUE)`, [ACCT]);
}

/** A Past item (2001, far from any clock). */
const trip = async (name: string): Promise<number> =>
  (await one(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, 'month', '2001-04', '2001-04') RETURNING id`, [`ZQ1AJ ${name}`])).id;
const line = async (tripId: number, estimate: string): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQ1AJ line', $2::numeric) RETURNING id`, [tripId, estimate])).id;
async function charge(tripId: number, lineId: number | null, amount: string): Promise<void> {
  const id = (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
     VALUES ($1, $2, DATE '2001-04-02', $3::numeric, 'ZQ1AJ POS', 'ZQ1AJ Goods', 'Travel') RETURNING id`,
    [`zq1aj-${++seq}-${Math.random()}`, ACCT, amount])).id;
  await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, id]);
}
const coverRows = async (tripId?: number): Promise<number> => Number((await (tripId === undefined
  ? one('SELECT COUNT(*)::int AS n FROM trip_covers')
  : one('SELECT COUNT(*)::int AS n FROM trip_covers WHERE trip_id = $1', [tripId]))).n);
/** The row as stored: the two axes as text, so `20.00` is seen exactly as the column holds it. */
const stored = async (tripId: number) => one(
  `SELECT focus_x::text AS x, focus_y::text AS y, version::text AS version, uploaded_at::text AS uploaded_at, content_type, image
     FROM trip_covers WHERE trip_id = $1`, [tripId]);
const unknownId = async (): Promise<number> => Number((await one('SELECT COALESCE(MAX(id), 0) + 1000 AS n FROM trips')).n);
const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  auth = await conversionAuth('ZQ1AJ');
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1aj%'`);
  await releaseConversionAuth(auth);
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('cover focal point route (TR1aj)', () => {
  it('#1 and #13: a PATCH stores the point, answers it, and the detail, the list and the column all carry it', async () => {
    const id = await trip('store');
    versionOf(await cover.put(id, JPEG()));
    expect(await bothFocus(id)).toEqual({ x: 50, y: 50 });
    expect(focusOf(await cover.patch(id, { x: 20, y: 80 }))).toEqual({ x: 20, y: 80 });
    expect(await bothFocus(id)).toEqual({ x: 20, y: 80 });
    const row = await stored(id);
    expect([row.x, row.y]).toEqual(['20.00', '80.00']);
  });

  it('#2: a PATCH changes nothing else: version, upload time, type, bytes, the served image and the money of 2 lines and 3 charges', async () => {
    const id = await trip('nothing else');
    const a = await line(id, '40.00');
    const b = await line(id, '25.50');
    await charge(id, a, '30.00');
    await charge(id, b, '20.25');
    await charge(id, null, '7.10');
    const v = versionOf(await cover.put(id, PNG));
    const before = await stored(id);
    const imageBefore = await cover.get(id);
    const detailBefore = detailOf(await api.detail(id));
    const listBefore = await listed(id);
    const money = (t: TripSummary | TripDetail) =>
      ({ estimate: t.estimate, actual: t.actual, difference: t.difference, chargeCount: t.chargeCount, budget: t.budget, budgetDifference: t.budgetDifference });

    focusOf(await cover.patch(id, { x: 20, y: 80 }));

    const after = await stored(id);
    expect(after.version).toBe(before.version);
    expect(after.uploaded_at).toBe(before.uploaded_at);
    expect(after.content_type).toBe(before.content_type);
    expect(Buffer.compare(after.image as Buffer, before.image as Buffer)).toBe(0);
    const imageAfter = await cover.get(id);
    expect(imageAfter.status).toBe(200);
    expect(Array.from(imageAfter.bytes)).toEqual(Array.from(imageBefore.bytes));
    const detailAfter = detailOf(await api.detail(id));
    const listAfter = await listed(id);
    expect(detailAfter.coverVersion).toBe(v);
    expect(listAfter.coverVersion).toBe(v);
    expect(money(detailAfter)).toEqual(money(detailBefore));
    expect(detailAfter.lines).toEqual(detailBefore.lines);
    expect(detailAfter.charges).toEqual(detailBefore.charges);
    expect(money(listAfter)).toEqual(money(listBefore));
    expect([listAfter.lineCount, listAfter.chargeCount]).toEqual([2, 3]);
    expect(detailAfter.coverFocus).toEqual({ x: 20, y: 80 });
  });

  it('#3 and #13: a new photo resets the point to the centre, every time, with a new version', async () => {
    const id = await trip('reset');
    let v = versionOf(await cover.put(id, JPEG(1)));
    for (let i = 2; i <= 3; i++) {
      focusOf(await cover.patch(id, { x: 20, y: 80 }));
      expect(await bothFocus(id)).toEqual({ x: 20, y: 80 });
      const next = versionOf(await cover.put(id, JPEG(i)));
      expect(next).not.toBe(v);
      v = next;
      expect(await bothFocus(id)).toEqual({ x: 50, y: 50 });
      expect(detailOf(await api.detail(id)).coverVersion).toBe(v);
    }
  });

  it('#4: removing the photo discards the point; a fresh upload starts at the centre', async () => {
    const id = await trip('remove');
    versionOf(await cover.put(id, JPEG()));
    focusOf(await cover.patch(id, { x: 10, y: 10 }));
    expect(versionOf(await cover.del(id))).toBeNull();
    const d = detailOf(await api.detail(id));
    expect([d.coverVersion, d.coverFocus]).toEqual([null, null]);
    const l = await listed(id);
    expect([l.coverVersion, l.coverFocus]).toEqual([null, null]);
    versionOf(await cover.put(id, JPEG(2)));
    expect(await bothFocus(id)).toEqual({ x: 50, y: 50 });
  });

  it('#5: an unknown item and malformed ids are the one 404, never 500, and insert nothing', async () => {
    const unknown = await unknownId();
    const before = await coverRows();
    for (const bad of [String(unknown), 'abc', '0', '-1', '1.5', '99999999999999999999']) {
      const a = await cover.patch(bad, { x: 20, y: 80 });
      expect(a.status, `${bad}: ${a.text}`).toBe(404);
      expect(a.text).toBe(NOT_FOUND_BODY);
    }
    expect(await coverRows(unknown)).toBe(0);
    expect(await coverRows()).toBe(before);
  });

  it('#6: an existing item with no photo is the same 404 and no row is created', async () => {
    const id = await trip('no photo');
    const before = await coverRows();
    const a = await cover.patch(id, { x: 20, y: 80 });
    expect(a.status).toBe(404);
    expect(a.text).toBe(NOT_FOUND_BODY);
    expect((await cover.patch(await unknownId(), { x: 20, y: 80 })).text).toBe(a.text);
    expect(await coverRows(id)).toBe(0);
    expect(await coverRows()).toBe(before);
    const d = detailOf(await api.detail(id));
    expect([d.coverVersion, d.coverFocus]).toEqual([null, null]);
  });

  it('#7: out of range is 400 INVALID_INPUT with a sentence, and the stored point is unchanged', async () => {
    const id = await trip('range');
    versionOf(await cover.put(id, JPEG()));
    focusOf(await cover.patch(id, { x: 20, y: 80 }));
    for (const body of [{ x: -0.01, y: 50 }, { x: 100.01, y: 50 }, { x: 50, y: -1 }, { x: 50, y: 101 }]) {
      const a = await cover.patch(id, body);
      expect(a.status, JSON.stringify(body)).toBe(400);
      expect(a.body.error?.code).toBe('INVALID_INPUT');
      expect(a.body.error?.message).toMatch(/\w+ \w+/);
    }
    expect(await bothFocus(id)).toEqual({ x: 20, y: 80 });
    expect([(await stored(id)).x, (await stored(id)).y]).toEqual(['20.00', '80.00']);
  });

  it('#8: the boundaries are accepted and read back exactly, 0 included', async () => {
    const id = await trip('edges');
    versionOf(await cover.put(id, JPEG()));
    expect(focusOf(await cover.patch(id, { x: 0, y: 0 }))).toEqual({ x: 0, y: 0 });
    expect(await bothFocus(id)).toEqual({ x: 0, y: 0 });
    expect([(await stored(id)).x, (await stored(id)).y]).toEqual(['0.00', '0.00']);
    expect(focusOf(await cover.patch(id, { x: 100, y: 100 }))).toEqual({ x: 100, y: 100 });
    expect(await bothFocus(id)).toEqual({ x: 100, y: 100 });
  });

  it('#9: non-numbers, partial bodies, wrong shapes, invalid JSON, an empty body and an extra key are 400 and store nothing', async () => {
    const id = await trip('shapes');
    versionOf(await cover.put(id, JPEG()));
    focusOf(await cover.patch(id, { x: 20, y: 80 }));
    const bodies: unknown[] = [{ x: '50', y: 50 }, { x: null, y: 50 }, { x: true, y: 50 }, { x: 50 }, { y: 50 }, {}, [], '50', null, { x: 50, y: 50, z: 1 }];
    for (const body of bodies) {
      const a = await cover.patch(id, body);
      expect(a.status, `${JSON.stringify(body)}: ${a.text}`).toBe(400);
      expect(a.body.error?.code).toBe('INVALID_INPUT');
    }
    for (const raw of ['{x:', '']) {
      const a = await cover.patch(id, raw, full(), true);
      expect(a.status, `raw ${JSON.stringify(raw)}: ${a.text}`).toBe(400);
    }
    expect(await bothFocus(id)).toEqual({ x: 20, y: 80 });
  });

  it('#10 and #13: rounding is once, at storage, and the answer equals every later read', async () => {
    const id = await trip('rounding');
    versionOf(await cover.put(id, JPEG()));
    expect(focusOf(await cover.patch(id, { x: 33.333, y: 66.666 }))).toEqual({ x: 33.33, y: 66.67 });
    expect(await bothFocus(id)).toEqual({ x: 33.33, y: 66.67 });
    expect([(await stored(id)).x, (await stored(id)).y]).toEqual(['33.33', '66.67']);
    expect(focusOf(await cover.patch(id, { x: 0.004, y: 99.996 }))).toEqual({ x: 0, y: 100 });
    expect(await bothFocus(id)).toEqual({ x: 0, y: 100 });
  });

  it('#11: a rename keeps the point; a new item answers null', async () => {
    const id = await trip('rename');
    versionOf(await cover.put(id, JPEG()));
    focusOf(await cover.patch(id, { x: 20, y: 80 }));
    const renamed = detailOf(await api.rename(id, 'ZQ1AJ renamed'));
    expect(renamed.name).toBe('ZQ1AJ renamed');
    expect(renamed.coverFocus).toEqual({ x: 20, y: 80 });
    const created = await api.create({ name: 'ZQ1AJ created', precision: 'month', start: '2001-05', end: '2001-05' });
    expect(created.status, created.text).toBe(201);
    const d = apiSuccessResponseSchema(TripDetailSchema).parse(created.body).data;
    expect([d.coverVersion, d.coverFocus]).toEqual([null, null]);
  });

  it('#12: the list carries the point as a two-key object and never the bytes, with a 1 MiB photo', async () => {
    const id = await trip('list');
    versionOf(await cover.put(id, bigJpeg(1024 * 1024)));
    focusOf(await cover.patch(id, { x: 20, y: 80 }));
    const a = await api.list('past');
    expect(a.status).toBe(200);
    expect(a.text.length).toBeLessThan(20 * 1024);
    const raw = (a.body.data as { trips: Record<string, unknown>[] }).trips.find((t) => t.id === id);
    expect(raw?.coverFocus).toEqual({ x: 20, y: 80 });
    expect(Object.keys(raw?.coverFocus as object).sort()).toEqual(['x', 'y']);
    for (const key of ['image', 'bytes', 'data']) expect(raw).not.toHaveProperty(key);
  });

  it('#14: no credential is 401 and a read-scope token is 403; neither stores anything', async () => {
    const id = await trip('auth');
    versionOf(await cover.put(id, JPEG()));
    focusOf(await cover.patch(id, { x: 20, y: 80 }));
    expect((await cover.patch(id, { x: 1, y: 1 }, null)).status).toBe(401);
    expect((await cover.patch(id, { x: 1, y: 1 }, auth.read)).status).toBe(403);
    // Refused before the body is read: a bad body from a read token is still 403, not 400.
    expect((await cover.patch(id, { x: 'no' }, auth.read)).status).toBe(403);
    expect(await bothFocus(id)).toEqual({ x: 20, y: 80 });
  });

  it('#15: a PATCH after the photo was removed (a concurrent DELETE) is 404 and never inserts an image-less row', async () => {
    const id = await trip('race');
    versionOf(await cover.put(id, JPEG()));
    // The DELETE lands first, as if between the client's menu and its Save.
    await q('DELETE FROM trip_covers WHERE trip_id = $1', [id]);
    const a = await cover.patch(id, { x: 20, y: 80 });
    expect(a.status, a.text).toBe(404);
    expect(a.text).toBe(NOT_FOUND_BODY);
    expect(await coverRows(id)).toBe(0);
  });
});

describe('trip_covers focal-point constraints (#16, acceptance #4)', () => {
  async function attempt(id: number, cols: Record<string, number>): Promise<string> {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const names = Object.keys(cols);
      const r = await client.query(
        `INSERT INTO trip_covers (trip_id, content_type, image${names.map((n) => `, ${n}`).join('')})
         VALUES ($1, 'image/jpeg', $2${names.map((_, i) => `, $${i + 3}`).join('')})
         RETURNING focus_x::text AS x, focus_y::text AS y`,
        [id, Buffer.from(JPEG()), ...Object.values(cols)]);
      return `stored ${r.rows[0].x}/${r.rows[0].y}`;
    } catch (e) {
      return (e as Error).message;
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  it('refuses each axis just outside 0..100 with its named CHECK', async () => {
    const id = await trip('constraints');
    expect(await attempt(id, { focus_x: -0.01 })).toMatch(/violates check constraint "trip_covers_focus_x_range"/);
    expect(await attempt(id, { focus_x: 100.01 })).toMatch(/violates check constraint "trip_covers_focus_x_range"/);
    expect(await attempt(id, { focus_y: -0.01 })).toMatch(/violates check constraint "trip_covers_focus_y_range"/);
    expect(await attempt(id, { focus_y: 100.01 })).toMatch(/violates check constraint "trip_covers_focus_y_range"/);
    expect(await coverRows(id)).toBe(0);
  });

  it('accepts 0 and 100 on each axis, and defaults to 50.00/50.00', async () => {
    const id = await trip('constraints ok');
    expect(await attempt(id, { focus_x: 0 })).toBe('stored 0.00/50.00');
    expect(await attempt(id, { focus_x: 100 })).toBe('stored 100.00/50.00');
    expect(await attempt(id, { focus_y: 0 })).toBe('stored 50.00/0.00');
    expect(await attempt(id, { focus_y: 100 })).toBe('stored 50.00/100.00');
    expect(await attempt(id, {})).toBe('stored 50.00/50.00');
    expect(await coverRows(id)).toBe(0);
  });
});
