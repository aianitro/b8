import type { NextRequest } from 'next/server';
import { patchRedemption } from '@/lib/loyaltyRedemptionStore';
import { LoyaltyRedemptionPatchRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../loyaltyResponses';

/**
 * `PATCH /api/v1/loyalty/redemptions/[id]` (P8-42e2 D7) — set or clear a redemption's cash price, and
 * link, replace or remove the instrument the person says paid for it, on a LISTED redemption.
 *
 * A WRITE ROUTE: the caller is resolved first (401 with no credential, 403 `INSUFFICIENT_SCOPE` for a
 * read-scope token), then the id, then the strict body, so a refused request changes nothing. Then
 * 404 `NOT_FOUND` for an unknown redemption, and 400 `INVALID_INPUT` for a redemption whose booking is
 * cancelled or no longer an award, or an instrument that is not eligible (SPEC.md D5, checked here
 * whatever the page showed). The price and the link are applied in one transaction or not at all.
 *
 * A typed price is stored with source `typed`; the body has no source key and the strict schema
 * refuses one, so a client never chooses provenance. Error bodies are fixed sentences or a schema's
 * rule and never echo the submitted price.
 *
 * `no-transaction-data`: it writes the redemption and instrument tables alone and reads no ledger row.
 */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, LoyaltyRedemptionPatchRequestSchema);
  if (!body.ok) return body.response;
  return answer(await patchRedemption(id, body.value));
}
