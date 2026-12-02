import type { NextRequest } from 'next/server';
import { changeStayCharge } from '@/lib/loyaltyChargeStore';
import { LoyaltyStayChargeRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../../loyaltyResponses';

/**
 * `POST /api/v1/loyalty/stays/[id]/charge` (P8-42e2c D7) — confirm an offered charge for a stay, say
 * "not this one" about it, or unlink the stay's matched charge. The id is a stay id.
 *
 * A WRITE ROUTE: the caller is resolved first (401 with no credential, 403 `INSUFFICIENT_SCOPE` for a
 * read-scope token), then the id (400), then the strict body (400 for an unknown action, a missing,
 * string, zero, negative or fractional row id, a row id with `unlink`, or any other key), so a refused
 * request changes nothing. Then 404 `NOT_FOUND` for an unknown stay, and for every other refusal ONE
 * fixed 400 body that does not say why: a row a gift holds, a row that does not exist, another stay's
 * row, a capital account's row, a rejected pair and a row outside the window are indistinguishable,
 * so no answer discloses that a held row exists. A lost race is that same refusal.
 *
 * The answer is `{ charge }`: the stay's entry after the change, or null when it then has none.
 *
 * `numeric-only` (SPEC.md D9): the entry carries a ledger row's posted date, its amount as decimal text
 * and its account's name, which the masked projection keeps for every viewer, and never the row's text.
 * Gift-held rows are excluded for everyone, so both users get byte-identical answers.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, LoyaltyStayChargeRequestSchema);
  if (!body.ok) return body.response;
  return answer(await changeStayCharge(id, body.value));
}
