// TR1ag (plan/tasks/TR1ag-trip-cover-photo/SPEC.md) — a travel item's cover photo from the browser: the size rule, the
// shrink, the URL, and the two requests.
//
// SHRUNK IN THE BROWSER, BEFORE IT LEAVES. A phone photo is several megabytes and twelve megapixels; every byte sent lands
// in the database and so in every nightly backup. Redrawn to at most 2000 px on the long edge (wide enough for the hero
// banner at a 2x desktop screen) and re-encoded as JPEG, a photo comes out at a few hundred kilobytes.
//
// WHY NOT THE RECEIPT'S `shrinkReceipt` (`lib/receiptUpload.ts`). It does the same redraw, but its size rule is written
// inline and the spec asks for the rule as a pure function the unit suite can reach without a canvas (`coverSize`, pinned
// by `coverPhoto.test.ts`), and the receipts feature must not be edited. So the steps below follow it line for line,
// keeping its choices: `createImageBitmap` with the EXIF orientation applied (a portrait shot is not stored on its side),
// white under any transparency (JPEG has no alpha, and a transparent PNG would otherwise turn black), and a lower-quality
// pass when the first lands over about 3 MiB. One more, lower still, is added here before giving up, and a photo that is
// still over the route's 4 MiB bound after it is refused here with a sentence, so no request is sent that would only 413.
//
// RE-ENCODING STRIPS THE METADATA. A canvas carries pixels only, so the photo's EXIF (where it was taken, the device)
// never reaches the server. That is intended (SPEC non-goal).
//
// `coverSize` and `coverUrl` are pure; the rest is browser-only (it needs `createImageBitmap`, a canvas and `fetch`) and
// is never called on import.

import type { ApiResponse } from '@b8/contracts/types';
import type { TripCoverFocus, TripCoverFocusResponse, TripCoverResponse } from '@b8/contracts/trips';

/** The long edge a stored cover may have, in pixels. */
export const COVER_LONG_EDGE = 2000;
/** The route's bound (the table's CHECK), 4 MiB. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Under the bound with room to spare; a first pass over it is encoded again at a lower quality. */
const TARGET_BYTES = 3 * 1024 * 1024;
const QUALITIES = [0.82, 0.6, 0.4] as const;

/** The sentence for a file the browser cannot read as an image (most often a HEIC on a browser that cannot decode one). */
export const UNREADABLE_SENTENCE = 'That file could not be read as an image. Try a JPEG or PNG.';

/**
 * The size a photo of `width` x `height` is redrawn at: scaled by `min(1, 2000 / longEdge)` and rounded to whole pixels,
 * never upscaled (1000x500 stays 1000x500) and never below 1 (10000x1 becomes 2000x1, not 2000x0).
 */
export function coverSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, COVER_LONG_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Where the page asks for the photo. The version makes the URL change whenever the photo does, so a replace shows at once. */
export const coverUrl = (tripId: number, version: number) => `/api/v1/trips/${tripId}/cover?v=${version}`;

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', quality));
}

/** The photo, redrawn small and re-encoded as JPEG. Throws an Error carrying one readable sentence when it cannot be. */
export async function shrinkCover(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(UNREADABLE_SENTENCE);
  }
  const size = coverSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); throw new Error('This browser cannot prepare the image.'); }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let out: Blob | null = null;
  for (const q of QUALITIES) {
    out = await toJpeg(canvas, q);
    if (out.size <= TARGET_BYTES) return out;
  }
  if (out !== null && out.size <= MAX_BYTES) return out;
  throw new Error('That photo is too large even after shrinking. Try another one.');
}

async function send(tripId: number, init: RequestInit, fallback: string): Promise<number | null> {
  const res = await fetch(`/api/v1/trips/${tripId}/cover`, { ...init, cache: 'no-store' });
  const data = (await res.json().catch(() => null)) as ApiResponse<TripCoverResponse> | null;
  if (!data) throw new Error(fallback);
  if (!data.success) throw new Error(data.error.message);
  return data.data.coverVersion;
}

/** Shrink and store a photo, replacing any; the new version. A file that cannot be read throws before any request. */
export async function uploadCover(tripId: number, file: Blob): Promise<number | null> {
  const image = await shrinkCover(file);
  return send(tripId, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: image }, 'Could not save the photo. Try again.');
}

/** Remove the item's photo (the item stays); always `null` on success. */
export const removeCover = (tripId: number) =>
  send(tripId, { method: 'DELETE' }, 'Could not remove the photo. Try again.');

/**
 * TR1aj: store the photo's focal point (`PATCH`, body exactly `{ x, y }`) and answer it as the server stored it (two
 * decimals). It sends JSON and nothing else: no `cache` option and no image header, because a reposition must never make
 * the browser ask for the image again. The bytes, their URL and `coverVersion` do not change, so the cached copy stays
 * right. Throws an Error carrying the route's sentence on a refusal.
 */
export async function saveCoverFocus(tripId: number, point: TripCoverFocus): Promise<TripCoverFocus> {
  const res = await fetch(`/api/v1/trips/${tripId}/cover`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: point.x, y: point.y }),
  });
  const data = (await res.json().catch(() => null)) as ApiResponse<TripCoverFocusResponse> | null;
  if (!data) throw new Error('Could not save the position. Try again.');
  if (!data.success) throw new Error(data.error.message);
  return data.data.coverFocus;
}
