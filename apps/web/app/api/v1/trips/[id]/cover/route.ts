import type { NextRequest } from 'next/server';
import db from '@/lib/db';
import { checkReceipt } from '@/lib/receipt';
import type { TripCoverResponse } from '@b8/contracts/trips';
import { callerOf, failure, idFrom, ok } from '../../tripResponses';

// A travel item's cover photo (TR1ag, plan/tasks/TR1ag-trip-cover-photo/SPEC.md): PUT a new one (replacing any), GET the
// image, DELETE it. One photo per item, keyed by the item in `trip_covers`.
//
// THE BODY IS THE IMAGE ITSELF, not a multipart form, as for a transaction's receipt (`../../../transactions/[id]/receipt`).
// The browser has already shrunk and re-encoded the photo (`lib/travel/coverPhoto.ts`), so there is exactly one file and
// nothing to name. The bytes' own magic number decides the stored type and the request's Content-Type is ignored, because
// the stored type is served back verbatim: a body that claimed `image/jpeg` and was HTML would otherwise be kept and later
// rendered as a page on this origin. The check is the receipt's `checkReceipt`, reused unchanged: the same three inert
// image types (no SVG, which can carry script), the same empty-body refusal, and the same 4 MiB bound the table's CHECK
// enforces, so the route answers 413 with a sentence before the database would answer with a constraint error.
//
// NOT A LEDGER READ. Nothing here touches a transactions row, so the gift lock and gift masking do not apply and the
// registry classes the route `no-transaction-data`. WHO may ask is the boundary's: every handler calls `callerOf` first,
// as every trip handler does, so a handler reached directly refuses exactly what the proxy would (401, and 403 for a
// read-scope token trying a write). It adds no rule of its own on top of that.
//
// EVERY REFUSAL ABOUT THE ITEM IS ONE 404. A malformed id (`abc`, `0`, `-1`, `1.5`, twenty digits), an item that does
// not exist, and an existing item with no photo all answer the trips' one NOT_FOUND body, byte for byte, so a probe
// cannot tell which. The other trip routes answer a malformed id with 400; the spec fixes 404 for this one because its
// GET is an image URL, where "there is no picture here" is the only useful answer.
//
// THE VERSION. `trip_covers.version` comes from the sequence `trip_cover_version_seq`: the column default on insert, and
// `nextval` again in the upsert's DO UPDATE branch, so every successful PUT, even two in one millisecond, gets a token no
// earlier photo of any item ever had (CONTRACT.md explains why not a timestamp and not `version + 1`). It is BIGINT, so
// `pg` returns it as text; it is a sequence value far below 2^53 and `Number` is exact.

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => failure({ ok: false, code: 'NOT_FOUND' });

const refusal = (status: number, message: string) =>
  Response.json({ success: false, error: { code: 'INVALID_INPUT', message } }, { status });

/**
 * `GET /api/v1/trips/[id]/cover` — the stored bytes with the stored Content-Type. The page asks for
 * `?v=<coverVersion>`; the query is not read here (the row is the one photo), it only makes the URL change whenever the
 * photo does, which is what lets the browser keep a copy.
 */
export async function GET(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return notFound();
  const { rows } = await db.query<{ content_type: string; image: Buffer }>(
    'SELECT content_type, image FROM trip_covers WHERE trip_id = $1', [id]);
  if (rows.length === 0) return notFound();
  const { content_type, image } = rows[0];
  return new Response(new Uint8Array(image), {
    headers: {
      'Content-Type': content_type,
      'Content-Length': String(image.length),
      // Never sniffed into anything but the image type it was stored as, and inert if opened on its own.
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      // Private: a household's holiday photo is kept by this browser only, never by a shared cache. Unlike a receipt
      // (`no-store`, asked again each time its sheet opens) it may be kept for long, because the page's URL carries the
      // version: a replaced photo has a new URL, and a removed one is no longer asked for at all. The service worker
      // already leaves every /api/ response alone.
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}

/**
 * `PUT /api/v1/trips/[id]/cover` — the raw image bytes as the body; stores or replaces the item's photo and answers
 * `{ coverVersion }`, the new token. An unknown item is 404 and stores nothing.
 */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return notFound();

  const bytes = new Uint8Array(await req.arrayBuffer());
  const check = checkReceipt(bytes);
  if (!check.ok) return refusal(check.code === 'TOO_LARGE' ? 413 : 400, check.message);

  // Written only when the item exists: the INSERT selects from `trips`, so an unknown id inserts no row and answers 404
  // rather than raising the foreign-key error. An item deleted between that read and the write can still raise it
  // (23503); that is the same "no such item", never a 500.
  try {
    const written = await db.query<{ version: string }>(
      `INSERT INTO trip_covers (trip_id, content_type, image)
       SELECT tr.id, $2, $3 FROM trips tr WHERE tr.id = $1
       ON CONFLICT (trip_id) DO UPDATE
         SET content_type = EXCLUDED.content_type, image = EXCLUDED.image, uploaded_at = NOW(),
             version = nextval('trip_cover_version_seq')
       RETURNING version::text AS version`,
      [id, check.type, Buffer.from(bytes)]
    );
    if (written.rowCount === 0) return notFound();
    return ok({ coverVersion: Number(written.rows[0].version) } satisfies TripCoverResponse);
  } catch (err) {
    if ((err as { code?: string })?.code === '23503') return notFound();
    throw err;
  }
}

/**
 * `DELETE /api/v1/trips/[id]/cover` — removes the item's photo and answers `{ coverVersion: null }`. Removing a photo that
 * is not there succeeds (the intent, "no photo", already holds); an unknown item is 404. The item itself is never touched.
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return notFound();
  const exists = await db.query('SELECT 1 FROM trips WHERE id = $1', [id]);
  if (exists.rowCount === 0) return notFound();
  await db.query('DELETE FROM trip_covers WHERE trip_id = $1', [id]);
  return ok({ coverVersion: null } satisfies TripCoverResponse);
}
