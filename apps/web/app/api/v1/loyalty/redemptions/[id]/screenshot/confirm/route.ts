import type { NextRequest } from 'next/server';
import { confirmScreenshotPrice } from '@/lib/loyaltyRedemptionStore';
import { LoyaltyRedemptionScreenshotConfirmRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../../../loyaltyResponses';

/**
 * `POST /api/v1/loyalty/redemptions/[id]/screenshot/confirm` (P8-42e2 D12) — the one tap that saves
 * the cash price a screenshot read proposed, after the person has seen it. The store sets the source
 * to `screenshot` and replaces whatever price was there; the strict body is `{ cashPrice }` with a
 * canonical price and nothing else, so it has no source key and cannot clear a price (clearing is
 * the PATCH route's).
 *
 * STATELESS ON PURPOSE, as 42d's confirm is: nothing of the read was kept, so there is nothing to
 * compare the body with, and this route never reads an image or calls the reader.
 *
 * The caller is resolved first, then the id, then the body, so a refused request writes nothing.
 * Refusals are the PATCH route's: 404 for an unknown redemption, 400 for one that is not listed or a
 * price that is not canonical. Error bodies never echo the price.
 *
 * `no-transaction-data`: it writes the redemption table alone and reads no ledger row.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, LoyaltyRedemptionScreenshotConfirmRequestSchema);
  if (!body.ok) return body.response;
  return answer(await confirmScreenshotPrice(id, body.value.cashPrice));
}
