import type { NextRequest } from 'next/server';
import { saveTypedTransfer } from '@/lib/loyaltyTransferStore';
import { LoyaltyTransferCreateRequestSchema } from '@b8/contracts/loyalty';
import { answer, bodyOf, callerOf } from '../loyaltyResponses';

/**
 * `POST /api/v1/loyalty/transfers` (P8-42f D7) — a points transfer typed by hand: always its
 * departure, and optionally its credit (the credit's amount and date together or not at all).
 * Answers 201 `{ transfer }`, the entry after the create and the pairing that runs with it.
 *
 * A WRITE ROUTE: the caller is resolved first (401 with no credential, 403 `INSUFFICIENT_SCOPE` for a
 * read-scope token), then the strict body (400 for an amount that is not positive whole digit text, a
 * bad date, a missing half of the credit, a string or zero id, or any other key), so a refused request
 * changes nothing. Then 404 `NOT_FOUND` for an unknown membership, and ONE fixed 400 body for every
 * other refusal (a date outside the window, a credit outside the pairing window or the ratio bound,
 * two memberships on one program or of two household members, a program kind that does not transfer,
 * a duplicate of a side already shown). No refusal echoes what was sent.
 *
 * `no-transaction-data`: it writes `loyalty_transfers` alone and reads no ledger row; its answer
 * carries program and membership ids, point amounts as digit text and dates.
 */
export async function POST(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const body = await bodyOf(req, LoyaltyTransferCreateRequestSchema);
  if (!body.ok) return body.response;
  return answer(await saveTypedTransfer(body.value), 201);
}
