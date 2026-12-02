'use client';

// The stay charges section (P8-42e2c) — each hotel stay linked to the one ledger charge that paid for
// it, and each booked stay with charges that plausibly did, newest check-in first. Everything arrives
// as server props (`loadStayCharges` beside `loadOverview`), codes already MASKED; nothing is fetched
// on render, and each tap is an event handler followed by `router.refresh()`.
//
// A CHARGE IS A DATE, AN AMOUNT AND AN ACCOUNT, NOTHING MORE. The payload carries no merchant, no
// description and no category, by design (SPEC.md D8, D9): the page is `numeric-only` in the gift
// surface registry, and ledger text here would make it text-bearing.
//
// AN AMOUNT IS PRINTED, NEVER FORMATTED. It is the ledger's own decimal text, shown after a dollar
// sign exactly as it arrived. The uiux-promax skill's currency rule (format through a number
// formatter) is deliberately not followed, because SPEC.md D8 forbids it: a formatter is a float, and
// this amount must reach the screen digit for digit, as the bank statement shows it.
//
// NOTHING IS LINKED WITHOUT A TAP, except what the daily pass found confident, which says so. Each
// offered charge has its own Confirm and "Not this one"; there is no default, even for one offer. A
// "Not this one" is permanent for that stay and charge, and so is an unlink.
//
// The palette is the other /travel loyalty sections' (`gray-*`, the blue primary button), not the slate
// of the ledger screens, so the section reads as part of the page it sits in.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyChargeRef, LoyaltyOverview, LoyaltyStayChargeEntry, LoyaltyStayChargeRequest, LoyaltyStayCharges } from '@b8/contracts/loyalty';
import { send } from './LoyaltyRequest';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const quiet = `${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`;

/** The one route this section sends to. */
const chargePath = (stayId: number) => `/api/v1/loyalty/stays/${stayId}/charge`;

/** A charge as shown: its posted date, a dollar sign and the stored amount text, its account's name. */
const chargeText = (c: LoyaltyChargeRef) => `${c.postedOn} · $${c.amount} · ${c.accountName}`;

/** The stay in one line: property, dates, masked code, and its state when it is no longer booked. */
function stayText(e: LoyaltyStayChargeEntry): string {
  const line = `${e.property ?? 'Property not stated'} · ${e.checkIn} to ${e.checkOut} · ${e.maskedCode}`;
  return e.state === 'cancelled' ? `${line} · cancelled` : line;
}

function ChargeEntry({ e, holder }: { e: LoyaltyStayChargeEntry; holder: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(body: LoyaltyStayChargeRequest) {
    setBusy(true);
    const result = await send('POST', chargePath(e.stayId), body);
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    router.refresh();
  }

  return (
    <li className="py-2 text-sm">
      <p className="text-gray-900 break-words">{stayText(e)}</p>
      <p className="text-xs text-gray-400">{holder}</p>
      {e.charge !== null ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="font-mono text-gray-900">{chargeText(e.charge)}</span>
          <span className="text-xs text-gray-400">{e.source === 'auto' ? 'Matched automatically' : 'Matched by you'}</span>
          <button type="button" disabled={busy} onClick={() => act({ action: 'unlink' })} className={quiet}>
            Unlink
          </button>
        </div>
      ) : (
        <ul className="mt-1">
          {e.offers.map((o) => (
            <li key={o.transactionId} className="flex flex-wrap items-center gap-2 py-1">
              <span className="font-mono text-gray-900">{chargeText(o)}</span>
              {o.onLinkedCard && <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-blue-50 text-blue-700">On the linked card</span>}
              <button type="button" disabled={busy} onClick={() => act({ action: 'confirm', transactionId: o.transactionId })} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                Confirm
              </button>
              <button type="button" disabled={busy} onClick={() => act({ action: 'reject', transactionId: o.transactionId })} className={quiet}>
                Not this one
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </li>
  );
}

export default function LoyaltyChargesSection({ charges, overview }: { charges: LoyaltyStayCharges; overview: LoyaltyOverview }) {
  if (charges.charges.length === 0) return null;
  const labelOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Stay charges</h2>
      <div className="border rounded-xl p-4">
        <ul className="divide-y divide-gray-100">
          {charges.charges.map((e) => (
            <ChargeEntry key={e.stayId} e={e} holder={labelOf.get(e.membershipId) ?? 'Membership'} />
          ))}
        </ul>
        {charges.hasMore && <p className="mt-2 text-xs text-gray-400">Showing the newest stays only.</p>}
      </div>
    </section>
  );
}
