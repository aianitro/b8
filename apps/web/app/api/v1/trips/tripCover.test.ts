// TR1ag — a travel item's cover photo through the real handlers and Postgres (plan/tasks/TR1ag-trip-cover-photo/SPEC.md,
// acceptance #4 and #5, negative controls #1 to #14c): the magic number deciding the stored type, the 4 MiB bound, empty
// bodies, unknown and malformed ids, replace-not-add with a fresh version every time, the serve headers, DELETE, the
// cascade from the item, the list and detail carrying the version and never the bytes, the money figures untouched by a
// photo, a rename keeping the version, the table's own constraints, and auth.
//
// TIER 2, collected by `vitest.integration.config.mts`. Handlers are called directly with a `NextRequest`, as in
// `trips.test.ts`. The credentials come from `travelTestKit.ts` (`conversionAuth`): a full and a read token for the owner,
// made WITHOUT `resetAuth`, so this suite can share a scratch database with others and leaves the auth tables as found.
//
// FIXTURE IMAGES ARE TINY FABRICATED BYTE ARRAYS starting with the right magic number (the pattern of
// `transactions/[id]/receipt/receipt.test.ts`); the two 4 MiB bodies are zeros behind a JPEG prefix. No live network.
// VERSIONS ARE COMPARED FOR EQUALITY AND INEQUALITY ONLY, never against a clock.
//
// EVERYTHING IS FABRICATED: items named `ZQ1AG …`, the account `zq1ag_acct`, small figures, no dollar sign before a digit.
// CLEANUP IS OF THIS SUITE'S OWN ROWS; deleting its trips cascades to their covers, lines and charge links.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import {
  TripCoverResponseSchema, TripDetailSchema, TripListResponseSchema, type TripDetail, type TripSummary,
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
interface Answer { status: number; headers: Headers; bytes: Uint8Array; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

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
  return { status: r.status, headers: r.headers, bytes, text, body: parsed };
}

const cover = {
  put: (id: number | string, bytes: Uint8Array | string, contentType = 'image/jpeg', who: Who = full()) =>
    call(coverRoute.PUT, 'PUT', `/api/v1/trips/${id}/cover`, who, { id: String(id) }, bytes, contentType),
  get: (id: number | string, who: Who = full()) => call(coverRoute.GET, 'GET', `/api/v1/trips/${id}/cover?v=1`, who, { id: String(id) }),
  del: (id: number | string, who: Who = full()) => call(coverRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/cover`, who, { id: String(id) }),
};
const api = {
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, full(), {}),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, full(), { id: String(id) }),
  patch: (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, full(), { id: String(id) }, JSON.stringify(body), 'application/json'),
  create: (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', full(), {}, JSON.stringify(body), 'application/json'),
  remove: (id: number) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, full(), { id: String(id) }),
};

const versionOf = (a: Answer): number | null => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripCoverResponseSchema).parse(a.body).data.coverVersion;
};
const detailOf = (a: Answer): TripDetail => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const listed = async (id: number, tab = 'past'): Promise<TripSummary | undefined> => {
  const a = await api.list(tab);
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips.find((t) => t.id === id);
};

// ─── Fixture bytes ─────────────────────────────────────────────────────────────────────────────

const JPEG = (tail = 0) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, tail & 0xff]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const MiB4 = 4 * 1024 * 1024;
/** `n` bytes: a JPEG magic number, then zeros, then a marker byte at the end so a truncated copy would differ. */
function bigJpeg(n: number): Uint8Array {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff], 0);
  b[n - 1] = 0x5a;
  return b;
}

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zq1ag_acct';
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id LIKE 'zq1ag%')`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1AG%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq1ag%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1ag%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES
             ($1, 'ZQ1AG Card', 'credit', 'QMSK', 'zq1ag-secret-access-token', TRUE)`, [ACCT]);
}

/** A Past item (2001, far from any clock). */
const trip = async (name: string): Promise<number> =>
  (await one(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, 'month', '2001-04', '2001-04') RETURNING id`, [`ZQ1AG ${name}`])).id;
const line = async (tripId: number, estimate: string): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQ1AG line', $2::numeric) RETURNING id`, [tripId, estimate])).id;
async function charge(tripId: number, lineId: number | null, amount: string): Promise<void> {
  const id = (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
     VALUES ($1, $2, DATE '2001-04-02', $3::numeric, 'ZQ1AG POS', 'ZQ1AG Goods', 'Travel') RETURNING id`,
    [`zq1ag-${++seq}-${Math.random()}`, ACCT, amount])).id;
  await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, id]);
}
const coverRows = async (tripId: number): Promise<number> =>
  Number((await one('SELECT COUNT(*)::int AS n FROM trip_covers WHERE trip_id = $1', [tripId])).n);
const unknownId = async (): Promise<number> => Number((await one('SELECT COALESCE(MAX(id), 0) + 1000 AS n FROM trips')).n);

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  auth = await conversionAuth('ZQ1AG');
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1ag%'`);
  await releaseConversionAuth(auth);
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('cover photo route (TR1ag)', () => {
  it('#1: an HTML body labelled image/jpeg is refused with a sentence and stores nothing', async () => {
    const id = await trip('html');
    const a = await cover.put(id, '<html><body>ZQ1AG</body></html>', 'image/jpeg');
    expect(a.status).toBe(400);
    expect(a.body.error?.message).toMatch(/\w+ \w+.*\./);
    expect(await coverRows(id)).toBe(0);
  });

  it('#2: PNG bytes labelled image/jpeg are stored and served as image/png', async () => {
    const id = await trip('png');
    versionOf(await cover.put(id, PNG, 'image/jpeg'));
    expect((await one('SELECT content_type FROM trip_covers WHERE trip_id = $1', [id])).content_type).toBe('image/png');
    const g = await cover.get(id);
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/png');
    expect(Array.from(g.bytes)).toEqual(Array.from(PNG));
  });

  it('#3: SVG is refused and stores nothing', async () => {
    const id = await trip('svg');
    const a = await cover.put(id, '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', 'image/svg+xml');
    expect(a.status).toBe(400);
    expect(await coverRows(id)).toBe(0);
  });

  it('#4: exactly 4 MiB is stored whole; one byte more is 413 with a sentence and stores nothing', async () => {
    const id = await trip('size');
    const exact = bigJpeg(MiB4);
    versionOf(await cover.put(id, exact));
    const stored = await one('SELECT octet_length(image) AS n, image FROM trip_covers WHERE trip_id = $1', [id]);
    expect(Number(stored.n)).toBe(MiB4);
    expect(Buffer.compare(stored.image as Buffer, Buffer.from(exact))).toBe(0);

    const other = await trip('size over');
    const over = await cover.put(other, bigJpeg(MiB4 + 1));
    expect(over.status).toBe(413);
    expect(over.body.error?.message).toMatch(/too large.*\./i);
    expect(await coverRows(other)).toBe(0);
    // And a 413 on an item that already has a photo leaves that photo as it was.
    const before = await cover.get(id);
    expect((await cover.put(id, bigJpeg(MiB4 + 1))).status).toBe(413);
    expect(Buffer.compare(Buffer.from((await cover.get(id)).bytes), Buffer.from(before.bytes))).toBe(0);
  });

  it('#5: an empty body is refused with a sentence and stores nothing', async () => {
    const id = await trip('empty');
    const a = await cover.put(id, new Uint8Array(0));
    expect(a.status).toBe(400);
    expect(a.body.error?.message).toMatch(/\w+ \w+.*\./);
    expect(await coverRows(id)).toBe(0);
  });

  it('#6: an unknown item is 404 NOT_FOUND on PUT, GET and DELETE, and nothing is inserted', async () => {
    const id = await unknownId();
    const before = Number((await one('SELECT COUNT(*)::int AS n FROM trip_covers')).n);
    for (const a of [await cover.put(id, JPEG()), await cover.get(id), await cover.del(id)]) {
      expect(a.status, a.text).toBe(404);
      expect(a.body.error?.code).toBe('NOT_FOUND');
    }
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_covers')).n)).toBe(before);
  });

  it('#7: malformed ids are 404 on PUT, GET and DELETE, never 500', async () => {
    for (const bad of ['abc', '0', '-1', '1.5', '99999999999999999999', '01', '']) {
      for (const a of [await cover.put(bad, JPEG()), await cover.get(bad), await cover.del(bad)]) {
        expect(a.status, `${bad}: ${a.text}`).toBe(404);
        expect(a.body.error?.code).toBe('NOT_FOUND');
      }
    }
  });

  it('#8: an existing item with no photo is 404 with the same body as an unknown item', async () => {
    const id = await trip('none');
    const mine = await cover.get(id);
    const unknown = await cover.get(await unknownId());
    expect(mine.status).toBe(404);
    expect(mine.text).toBe(unknown.text);
  });

  it('#9: a second PUT replaces (one row, the second bytes), and every version is new; six in a row are pairwise distinct', async () => {
    const id = await trip('replace');
    const first = versionOf(await cover.put(id, JPEG(1)));
    const second = versionOf(await cover.put(id, JPEG(2)));
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(await coverRows(id)).toBe(1);
    expect(Array.from((await cover.get(id)).bytes)).toEqual(Array.from(JPEG(2)));

    const versions = [second];
    for (let i = 3; i <= 7; i++) versions.push(versionOf(await cover.put(id, JPEG(i))));
    expect(versions).toHaveLength(6);
    expect(new Set(versions).size).toBe(6);
    expect(await coverRows(id)).toBe(1);
    expect(Array.from((await cover.get(id)).bytes)).toEqual(Array.from(JPEG(7)));
    // Stable across reads: the detail and the list both carry the last one, and reading does not move it.
    expect(detailOf(await api.detail(id)).coverVersion).toBe(versions[5]);
    expect((await listed(id))?.coverVersion).toBe(versions[5]);
    expect(detailOf(await api.detail(id)).coverVersion).toBe(versions[5]);
    // Remove then add again: the new token is still one no earlier photo had (no `?v=` is ever reused).
    versionOf(await cover.del(id));
    const again = versionOf(await cover.put(id, JPEG(1)));
    expect(versions).not.toContain(again);
    expect(again).not.toBe(first);
  });

  it('#10: GET carries the stored type, the exact length, nosniff, the sandbox CSP and a private (never public) cache', async () => {
    const id = await trip('headers');
    const bytes = JPEG(9);
    versionOf(await cover.put(id, bytes, 'application/octet-stream'));
    const g = await cover.get(id);
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/jpeg');
    expect(g.headers.get('content-length')).toBe(String(bytes.length));
    expect(g.bytes.length).toBe(bytes.length);
    expect(g.headers.get('x-content-type-options')).toBe('nosniff');
    expect(g.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    const cache = g.headers.get('cache-control') ?? '';
    expect(cache).toContain('private');
    expect(cache).not.toContain('public');
  });

  it('#11: DELETE removes the photo (row gone, GET 404, version null) and keeps the item; a second DELETE is 200', async () => {
    const id = await trip('delete');
    versionOf(await cover.put(id, JPEG()));
    expect(versionOf(await cover.del(id))).toBeNull();
    expect(await coverRows(id)).toBe(0);
    expect((await cover.get(id)).status).toBe(404);
    expect(detailOf(await api.detail(id)).coverVersion).toBeNull();
    expect((await listed(id))?.coverVersion).toBeNull();
    expect(versionOf(await cover.del(id))).toBeNull();
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trips WHERE id = $1', [id])).n)).toBe(1);
  });

  it('#12: deleting the item through DELETE /api/v1/trips/[id] leaves no cover row for it', async () => {
    const id = await trip('cascade');
    versionOf(await cover.put(id, JPEG()));
    expect(await coverRows(id)).toBe(1);
    expect((await api.remove(id)).status).toBe(200);
    expect(await coverRows(id)).toBe(0);
  });

  it('#13: the list carries a numeric version and never the bytes, with a 1 MiB photo stored', async () => {
    const id = await trip('list');
    const v = versionOf(await cover.put(id, bigJpeg(1024 * 1024)));
    const a = await api.list('past');
    expect(a.status).toBe(200);
    expect(a.text.length).toBeLessThan(20 * 1024);
    const raw = (a.body.data as { trips: Record<string, unknown>[] }).trips.find((t) => t.id === id);
    expect(raw).toBeDefined();
    expect(typeof raw?.coverVersion).toBe('number');
    expect(raw?.coverVersion).toBe(v);
    for (const key of ['image', 'bytes', 'data']) expect(raw).not.toHaveProperty(key);
    // The detail likewise.
    const d = await api.detail(id);
    expect(d.text.length).toBeLessThan(20 * 1024);
    for (const key of ['image', 'bytes', 'data']) expect(d.body.data).not.toHaveProperty(key);
  });

  it('#14: a photo changes no figure of an item with 2 lines and 3 charges, in the list or the detail', async () => {
    const id = await trip('figures');
    const a = await line(id, '40.00');
    const b = await line(id, '25.50');
    await charge(id, a, '30.00');
    await charge(id, b, '20.25');
    await charge(id, null, '7.10');
    const pick = (t: TripSummary | TripDetail) =>
      ({ estimate: t.estimate, actual: t.actual, difference: t.difference, chargeCount: t.chargeCount, budget: t.budget, budgetDifference: t.budgetDifference });
    const beforeDetail = detailOf(await api.detail(id));
    const beforeList = (await listed(id))!;
    expect(beforeDetail.coverVersion).toBeNull();
    expect(beforeList.lineCount).toBe(2);
    expect(beforeList.chargeCount).toBe(3);

    versionOf(await cover.put(id, JPEG()));
    const afterDetail = detailOf(await api.detail(id));
    const afterList = (await listed(id))!;
    expect(afterDetail.coverVersion).not.toBeNull();
    expect(pick(afterDetail)).toEqual(pick(beforeDetail));
    expect(afterDetail.lines).toEqual(beforeDetail.lines);
    expect(afterDetail.unplaced).toEqual(beforeDetail.unplaced);
    expect(afterDetail.charges).toEqual(beforeDetail.charges);
    expect(pick(afterList)).toEqual(pick(beforeList));
    expect(afterList.lineCount).toBe(2);
    expect(afterList.chargeCount).toBe(3);
    expect(afterList.coverVersion).toBe(afterDetail.coverVersion);
  });

  it('#14b: a rename answers the current version, not null; a new item answers null', async () => {
    const id = await trip('rename');
    const v = versionOf(await cover.put(id, JPEG()));
    const renamed = detailOf(await api.patch(id, { name: 'ZQ1AG renamed' }));
    expect(renamed.name).toBe('ZQ1AG renamed');
    expect(renamed.coverVersion).toBe(v);
    const created = await api.create({ name: 'ZQ1AG created', precision: 'month', start: '2001-05', end: '2001-05' });
    expect(created.status, created.text).toBe(201);
    expect(apiSuccessResponseSchema(TripDetailSchema).parse(created.body).data.coverVersion).toBeNull();
  });

  it('#14c: with no credential every method is 401, and a read-scope token may read but not write', async () => {
    const id = await trip('auth');
    versionOf(await cover.put(id, JPEG()));
    for (const a of [await cover.put(id, JPEG(), 'image/jpeg', null), await cover.get(id, null), await cover.del(id, null)]) expect(a.status).toBe(401);
    expect((await cover.put(id, JPEG(3), 'image/jpeg', auth.read)).status).toBe(403);
    expect((await cover.del(id, auth.read)).status).toBe(403);
    expect((await cover.get(id, auth.read)).status).toBe(200);
    expect(await coverRows(id)).toBe(1);
    expect(Array.from((await cover.get(id)).bytes)).toEqual(Array.from(JPEG()));
  });
});

describe('trip_covers constraints (acceptance #4)', () => {
  it('has exactly the primary key, the foreign key, the content-type CHECK and the size CHECK', async () => {
    const r = await q(`SELECT conname, contype FROM pg_constraint WHERE conrelid = 'trip_covers'::regclass AND contype <> 'n' ORDER BY 1`);
    expect(r.rows.map((x) => `${x.contype}:${x.conname}`)).toEqual([
      // TR1aj (migration 1795700000000_trip_cover_focus) adds the two focal-point range CHECKs; the TR1ag four are unchanged.
      'c:trip_covers_content_type', 'c:trip_covers_focus_x_range', 'c:trip_covers_focus_y_range', 'c:trip_covers_image_size',
      'p:trip_covers_pkey', 'f:trip_covers_trip_id_fkey',
    ]);
  });

  it('refuses an SVG type, an empty image and one byte over 4 MiB (each in a rolled-back transaction)', async () => {
    const id = await trip('constraints');
    const attempt = async (type: string, image: Buffer): Promise<string> => {
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        await client.query('INSERT INTO trip_covers (trip_id, content_type, image) VALUES ($1, $2, $3)', [id, type, image]);
        return 'stored';
      } catch (e) {
        return (e as Error).message;
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    };
    expect(await attempt('image/svg+xml', Buffer.from([0]))).toMatch(/violates check constraint "trip_covers_content_type"/);
    expect(await attempt('image/jpeg', Buffer.alloc(0))).toMatch(/violates check constraint "trip_covers_image_size"/);
    expect(await attempt('image/jpeg', Buffer.from(bigJpeg(MiB4 + 1)))).toMatch(/violates check constraint "trip_covers_image_size"/);
    expect(await coverRows(id)).toBe(0);
  });
});
