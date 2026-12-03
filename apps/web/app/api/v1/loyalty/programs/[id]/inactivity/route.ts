import type { NextRequest } from 'next/server';
import { saveInactivityRule } from '@/lib/loyaltyAlertStore';
import { LoyaltyInactivityRuleRequestSchema } from '@b8/contracts/loyalty';
import { answer, callerOf, idFrom, invalid } from '../../../loyaltyResponses';

/**
 * `POST /api/v1/loyalty/programs/[id]/inactivity` (P8-42g D11; the id is a PROGRAM id) — set or
 * replace the number of months without activity after which the program's points lapse, as a person
 * read it off the program's own terms, or clear it with `{ months: null }`. Nothing is seeded and
 * there is no default: a program without a typed rule raises no inactivity finding.
 *
 * A WRITE ROUTE: the caller is resolved first (401 with no credential, 403 `INSUFFICIENT_SCOPE` for a
 * read-scope token), then the id, then the strict body. 200 `{ rule: { programId, months } }`, months
 * null after a clear (clearing an absent rule is 200 too); 404 `NOT_FOUND` for an unknown program.
 *
 * ONE FIXED SENTENCE PER CLASS OF REFUSAL, deliberately not the schema's own message: zod's messages
 * name the bound that was broken, and a bound is a number the refusal of 0 or 121 would then carry.
 * The bad-id sentence and the bad-body sentence echo no id, no months and no name, so every refusal
 * in a class is the same bytes whatever was sent.
 *
 * `no-transaction-data`: it writes loyalty_inactivity_rules alone and reads no ledger row.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const id = idFrom((await ctx.params).id);
  if (id === null) return invalid('The program id is not valid.');
  const parsed = LoyaltyInactivityRuleRequestSchema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return invalid('The months must be a whole number in the allowed range, or null to clear the rule.');
  return answer(await saveInactivityRule(id, parsed.data.months));
}
