// Redemptions (P8-42e2) — the browser half of "Read the cash rate from a screenshot": shrink the
// picked image, send it to the redemption's read route, and hand back the answer or a sentence.
//
// THE SAME IMAGE PATH AS 42d, IMPORTED, NOT COPIED. `shrinkReceipt` is the one image encoder in the
// app (the one `loyaltyScreenshotClient.ts` uses for a balance screenshot): it redraws the picture at
// most 2000 px on the long edge and re-encodes it as JPEG, which also drops the EXIF block. So the
// bytes that leave the phone are smaller and carry less than the screenshot did, and there is no
// second encoder to drift from it. That file is not edited; this one sits beside it.
//
// NOTHING IS KEPT IN THE BROWSER. The Blob lives in this function's scope for the one request and is
// never stored: no state, no storage API, no cache. The proposal the route answers is shown and, on
// the person's tap, sent to the confirm route; it is never written anywhere else.

import { shrinkReceipt } from '@/lib/receiptUpload';
import type { LoyaltyCashRateRead } from '@b8/contracts/loyalty';

/** The edit route for one redemption. */
export const redemptionPath = (id: number) => `/api/v1/loyalty/redemptions/${id}`;
/** The cash-rate read route for one redemption. */
export const cashRatePath = (id: number) => `${redemptionPath(id)}/screenshot`;
/** The confirm route for one redemption. */
export const cashRateConfirmPath = (id: number) => `${cashRatePath(id)}/confirm`;
/** The elite target route for one membership. */
export const eliteTargetPath = (membershipId: number) => `/api/v1/loyalty/elite-targets/${membershipId}`;

export type CashRateReadResult = { ok: true; read: LoyaltyCashRateRead } | { ok: false; message: string };

/**
 * Shrinks `file` and asks the server to read its cash rate. Never throws: an image the browser cannot
 * decode, a refusal (with the server's own sentence, which never echoes what was sent) and a network
 * failure all come back as a message, and the price can still be typed by hand.
 */
export async function readCashRate(id: number, file: File): Promise<CashRateReadResult> {
  let image: Blob;
  try {
    image = await shrinkReceipt(file);
  } catch {
    return { ok: false, message: 'That file could not be read as an image. Try a JPEG or PNG.' };
  }
  try {
    const res = await fetch(cashRatePath(id), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: image });
    const data = await res.json().catch(() => null);
    if (data?.success === true && data.data) return { ok: true, read: data.data as LoyaltyCashRateRead };
    return { ok: false, message: data?.error?.message ?? 'The screenshot could not be sent. Try again.' };
  } catch {
    return { ok: false, message: 'The server could not be reached. Try again.' };
  }
}

export type WriteResult = { ok: true } | { ok: false; message: string };

/**
 * A JSON write to one of this task's routes (PATCH a redemption, confirm a price, PUT a target). The
 * shared `send` in `components/LoyaltyRequest.tsx` knows POST and PATCH only, and the target route is
 * a PUT, so the three writes go through here instead, the same way: the server's refusal message,
 * never the submitted values.
 */
export async function write(method: 'POST' | 'PATCH' | 'PUT', path: string, body: unknown): Promise<WriteResult> {
  try {
    const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (data?.success === true) return { ok: true };
    return { ok: false, message: data?.error?.message ?? 'That did not work. Try again.' };
  } catch {
    return { ok: false, message: 'The server could not be reached. Try again.' };
  }
}
