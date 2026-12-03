import type { NextRequest } from 'next/server';
import { changeTransfer } from '@/lib/loyaltyTransferStore';
import { LoyaltyTransferActionRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../loyaltyResponses';

/**
 * `POST /api/v1/loyalty/transfers/[id]` (P8-42f D12) — one action on one transfer: place an unplaced
 * side on a membership of its program, pair with an offered partner, dismiss an open transfer, or
 * remove one made only of typed sides. The id is a transfer id.
 *
 * A WRITE ROUTE: the caller is resolved first (401, 403 for a read-scope token), then the id (400),
 * then the strict body (400 for an unknown action, a missing or extra key, a side other than `from`
 * or `to`, a string, zero or fractional id), so a refused request changes nothing. Then 404
 * `NOT_FOUND` for an unknown or dismissed transfer, and ONE fixed 400 body for every other refusal
 * (a placed side, another program's membership, another household member's, a partner not offered,
 * the transfer itself, a complete transfer, a transfer with a mail side to remove). Two simultaneous
 * requests on one transfer take turns on the writers' lock: one succeeds and the other is refused.
 *
 * The answer is `{ transfer }`: the entry after the change (after a merge, the departure's id), or
 * null when the transfer is no longer listed (dismissed or removed).
 *
 * `no-transaction-data`: it writes `loyalty_transfers` alone and reads no ledger row.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, LoyaltyTransferActionRequestSchema);
  if (!body.ok) return body.response;
  return answer(await changeTransfer(id, body.value));
}
