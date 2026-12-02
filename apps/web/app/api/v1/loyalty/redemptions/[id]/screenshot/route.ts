import type { NextRequest } from 'next/server';
import { checkReceipt } from '@/lib/receipt';
import { readCashRateScreenshot, readerAvailable } from '@/lib/loyaltyReader';
import { cleanPrintedPrice } from '@/lib/domain/loyaltyRedemptionPrice';
import { redemptionStanding } from '@/lib/loyaltyRedemptionStore';
import type { LoyaltyCashRateRead, LoyaltyReadErrorCode } from '@b8/contracts/loyalty';
import { callerOf, failure, idFrom, invalid, ok } from '../../../loyaltyResponses';

/** The sentence a read of a redemption that is not listed answers. It echoes nothing. */
const NOT_LISTED = 'This redemption cannot be edited while its booking is cancelled or not paid with points.';

/**
 * `POST /api/v1/loyalty/redemptions/[id]/screenshot` (P8-42e2 D12) — read one screenshot of a cash
 * rate as a PROPOSAL for this redemption. Writes nothing: no price, no row, no file, no log of the
 * image. The image is read, sent once, and dropped with this request.
 *
 * THE ORDER IS THE GUARANTEE, exactly as in 42d's read route. The caller is resolved first (401, or
 * 403 for a read-scope token, because a read costs money), then the id and the redemption (400 for a
 * bad id, 404 for an unknown one, 400 for one that is not listed), and only then is the body pulled:
 * a refused or misaimed request never reads an image and never starts a paid call.
 *
 * THE BYTES ARE CHECKED BY THE RECEIPT RULE, imported: the magic number decides, the Content-Type
 * header is not trusted, and an oversize body is 413 with the receipts route's `INVALID_INPUT`.
 *
 * EVERY READ IS HTTP 200: `disabled` with no key (nothing is built or sent), `error` with a classified
 * code, or `read` with the price `cleanPrintedPrice` made of the answer (canonical, or null when the
 * screenshot showed nothing usable). No other field of the answer, and nothing of the image, is
 * returned.
 *
 * `no-transaction-data`: it reads the redemption, stay and segment tables alone.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const standing = await redemptionStanding(id);
  if (standing === 'missing') return failure({ ok: false, code: 'NOT_FOUND' });
  if (standing === 'unlisted') return invalid(NOT_LISTED);

  // A body that fails while streaming is a refusal in a fixed sentence, never an empty image.
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await req.arrayBuffer());
  } catch {
    return invalid('The image could not be received. Try again.');
  }
  const check = checkReceipt(bytes);
  if (!check.ok) {
    // 413 for an oversize image, as the receipts route answers it; the shared helper maps
    // INVALID_INPUT to 400 only, so this one status is set here.
    if (check.code !== 'TOO_LARGE') return invalid(check.message);
    return Response.json({ success: false, error: { code: 'INVALID_INPUT', message: check.message } }, { status: 413 });
  }

  if (!readerAvailable()) return ok(nothingRead('disabled', null));
  // The reader never rejects; a rejection anyway is still an answer, `api_error`, never a 500.
  const result = await readCashRateScreenshot(bytes, check.type).catch((): { ok: false; code: LoyaltyReadErrorCode } => ({ ok: false, code: 'api_error' }));
  if (!result.ok) return ok(nothingRead('error', result.code));
  const answer: LoyaltyCashRateRead = { outcome: 'read', errorCode: null, cashPrice: cleanPrintedPrice(result.reading) };
  return ok(answer);
}

/** A read that produced no reading: no price, and the code only on `error`. */
function nothingRead(outcome: 'disabled' | 'error', errorCode: LoyaltyReadErrorCode | null): LoyaltyCashRateRead {
  return { outcome, errorCode, cashPrice: null };
}
