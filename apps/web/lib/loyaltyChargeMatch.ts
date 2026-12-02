// Stay charges (P8-42e2c) — THE DAILY PASS (SPEC.md D3, D5, D11, A2). Once a day, after the syncs and
// the bookings read and before the digest (`scheduler.ts`), it does three things, in this order:
//
//   0. END every link, auto OR confirmed, whose row is visible but no longer a positive amount (a sync
//      rewrote it to zero or a refund). Such a link cannot be shown, so its stay would otherwise have no
//      entry and nothing to tap, for good. No rejection is recorded; the stay is weighed afresh below.
//      A gift-held row's link is kept, hidden, until the reveal, whatever its amount (D9).
//   1. DISSOLVE every auto link whose conditions stopped holding: the stay was cancelled or re-dated,
//      became an award, lost its card link, or its ledger row became hidden, a transfer, a refund,
//      gift-held or text-unlike. Dissolving records no rejection; the stay is simply weighed again in
//      step 2. A CONFIRMED link is a person's decision and is never dissolved here, except by step 0.
//   2. LINK each booked, unlinked, non-award stay whose membership has a card, to the ONE candidate on
//      that card — when it is the stay's only candidate on the card AND the stay is the only booked
//      stay, of any membership, for which that row is a candidate. Two stays competing for one row,
//      or one stay with two plausible rows, are never resolved by order: neither is linked, and the
//      page offers them for a tap.
//
// "Booked stay" in step 2's second test means every booked stay, linked or not. That is the literal
// reading of D3.4 and the one that keeps the pass idempotent within one run: linking a stay never
// changes which stays compete for another row, so a second run on unchanged data finds nothing new to
// link (and nothing to dissolve), and leaves every link row's id and created_at as they were.
//
// Every statement and the text rule are shared with the page's loader (`loyaltyChargeStore.ts`,
// `domain/loyaltyChargeMatch.ts`), so what the pass links and what the page offers cannot drift.
//
// NOTHING RUNS THIS ON A PAGE LOAD OR AFTER A STAY WRITE. The scheduler hook and the tests are its only
// callers. It writes only the link table. Its log lines carry a fixed message and two counts.

import { createLogger } from './logger';
import { autoLinksForPass, bookedStaysForPass, candidatesOn, dissolveAutoLink, endNonPositiveLinks, linkAuto } from './loyaltyChargeStore';
import db from './db';

const log = createLogger('loyalty-charges');

/**
 * One run of the pass. Resolves to how many links it made and how many it removed: the non-positive
 * links step 0 ended plus the auto links step 1 dissolved.
 */
export async function matchStayCharges(): Promise<{ linked: number; dissolved: number }> {
  let dissolved = await endNonPositiveLinks();
  for (const link of await autoLinksForPass()) {
    if (!link.holds) dissolved += await dissolveAutoLink(link.id);
  }

  const stays = await bookedStaysForPass();
  const candidates = await candidatesOn(db, null);
  // How many booked stays each row is a candidate for. Counted per (stay, row) pair, which
  // `candidatesOn` yields at most once, so nothing is double-counted.
  const staysPerRow = new Map<number, number>();
  for (const c of candidates) staysPerRow.set(c.transactionId, (staysPerRow.get(c.transactionId) ?? 0) + 1);

  let linked = 0;
  for (const s of stays) {
    if (s.linked || s.cardAccountId === null || s.award === true) continue;
    const onCard = candidates.filter((c) => c.stayId === s.id && c.accountId === s.cardAccountId);
    if (onCard.length !== 1) continue;
    const only = onCard[0];
    if (staysPerRow.get(only.transactionId) !== 1) continue;
    linked += await linkAuto(s.id, only.transactionId);
  }
  return { linked, dissolved };
}

/**
 * The scheduler's hook. Runs the pass once and RESOLVES WHATEVER HAPPENS, so a database hiccup here
 * can never cost the digest below it. A failure is logged as one fixed line, with no error text: a
 * driver's message can quote a value from the statement that failed.
 */
export async function runLoyaltyChargeMatchDaily(): Promise<void> {
  try {
    const { linked, dissolved } = await matchStayCharges();
    log.info('charge match pass done', { linked, dissolved });
  } catch {
    log.error('charge match pass failed');
  }
}
