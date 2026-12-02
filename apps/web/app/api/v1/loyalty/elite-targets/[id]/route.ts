import type { NextRequest } from 'next/server';
import { setEliteTarget } from '@/lib/loyaltyRedemptionStore';
import { LoyaltyEliteTargetRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf, idFrom, invalid } from '../../loyaltyResponses';

/**
 * `PUT /api/v1/loyalty/elite-targets/[id]` (P8-42e2 D13; the id is a MEMBERSHIP id) — set, replace or
 * clear the number of nights the person read off the program's page as this year's target. Stored
 * with the calendar year of Postgres's CURRENT_DATE; a target from an earlier year is not progress.
 *
 * A WRITE ROUTE: the caller is resolved first (401 with no credential, 403 `INSUFFICIENT_SCOPE` for a
 * read-scope token), then the id, then the strict body `{ nights }` (a whole number from 1 through
 * 365, or null to clear). 404 `NOT_FOUND` for an unknown membership; 400 `INVALID_INPUT` for a
 * membership whose program is not a hotel's. The target is typed by a person and comes from no mail,
 * screenshot or model.
 *
 * `no-transaction-data`: it writes the elite-target table alone and reads no ledger row.
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The id is not valid.');
  const body = await bodyOf(req, LoyaltyEliteTargetRequestSchema);
  if (!body.ok) return body.response;
  return answer(await setEliteTarget(id, body.value.nights));
}
