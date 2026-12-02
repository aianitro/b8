'use client';

// The redemptions section (P8-42e2) — every booked award stay and award flight booking, of any year,
// newest first: what it is, its cash price and where that price came from, and the certificate or
// credit the person says paid for it. Everything arrives as server props (`loadRedemptions` beside
// `loadOverview`), codes already MASKED; nothing is fetched on render, and each write is an event
// handler followed by `router.refresh()`.
//
// A PRICE IS PRINTED, NEVER FORMATTED. The stored or proposed price is the contract's one canonical
// spelling, so it is shown as a dollar sign followed by that string, exactly. No number is made of it
// here: no rounding, no grouping, no locale. The uiux-promax skill's currency rule (format through a
// number formatter) is deliberately not followed, because SPEC.md D8 forbids it: a formatter is a
// float, and this price must reach the screen digit for digit as it was stated.
//
// NO PRICE IS NEVER ZERO. A redemption with no price shows a dash, never a zero, and the section is
// not drawn at all when nothing is listed.
//
// NOTHING IS LINKED WITHOUT A TAP. Each eligible certificate is its own button; there is no default,
// even when exactly one is eligible. The eligible list is the server's (the route checks the same
// rules again), and descriptions come from the overview's instruments.
//
// The palette is the other /travel loyalty components' (`gray-*`, the blue primary button), not the
// slate of the ledger screens, so the section reads as part of the page it sits in.

import { useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyCashPriceSource, LoyaltyCashRateRead, LoyaltyOverview, LoyaltyRedemption, LoyaltyRedemptions } from '@b8/contracts/loyalty';
import { cashRateConfirmPath, readCashRate, redemptionPath, write } from '@/lib/loyaltyRedemptionClient';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const field = 'border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white';

/** Where a price came from, in plain words. */
const SOURCE_WORDS: Record<LoyaltyCashPriceSource, string> = {
  typed: 'typed',
  email: 'printed on the confirmation',
  screenshot: 'from a screenshot',
};

/** A price as shown: a dollar sign and the stored text, or a dash. Never a number. */
const priceText = (price: string | null) => (price === null ? '—' : `$${price}`);

/** What a booking is, in one line: the stay's property and dates, or the flight's first booked leg. */
function bookingText(r: LoyaltyRedemption): string {
  if (r.kind === 'stay') return `${r.property ?? 'Property not stated'} · ${r.checkIn} to ${r.checkOut} · ${r.maskedCode}`;
  return `${r.flightDate} · ${r.origin} to ${r.destination} · ${r.maskedCode}`;
}

/**
 * What a cash-rate screenshot read proposed. Only a read that found a price offers the confirm tap;
 * nothing read, a disabled reader and a failure are each a plain sentence with nothing to confirm.
 */
export function CashRateProposal({ read, busy, onConfirm }: { read: LoyaltyCashRateRead; busy: boolean; onConfirm: (price: string) => void }) {
  if (read.outcome === 'disabled') return <p className="text-xs text-gray-400">Reading screenshots is not available. Type the price instead.</p>;
  if (read.outcome === 'error') return <p className="text-xs text-gray-400">The screenshot could not be read. Try again, or type the price.</p>;
  const price = read.cashPrice;
  if (price === null) return <p className="text-xs text-gray-400">No cash price in US dollars could be read from that screenshot.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-gray-900">{`Read from the screenshot: ${priceText(price)}`}</span>
      <button type="button" disabled={busy} onClick={() => onConfirm(price)} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
        Use this price
      </button>
    </div>
  );
}

function RedemptionEntry({ r, holder, describe }: { r: LoyaltyRedemption; holder: string; describe: (id: number) => string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState('');
  const [proposal, setProposal] = useState<LoyaltyCashRateRead | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(method: 'PATCH' | 'POST', path: string, body: unknown) {
    setBusy(true);
    const result = await write(method, path, body);
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    setEditing(false);
    setProposal(null);
    router.refresh();
  }
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const result = await readCashRate(r.id, file);
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    setProposal(result.read);
  }

  return (
    <li className="py-2 text-sm">
      <p className="text-gray-900 break-words">{bookingText(r)}</p>
      <p className="text-xs text-gray-400">{holder}</p>
      <p className="mt-1 text-gray-900">
        <span className="font-mono">{priceText(r.cashPrice)}</span>
        {r.cashPriceSource !== null && <span className="text-xs text-gray-400">{` · ${SOURCE_WORDS[r.cashPriceSource]}`}</span>}
      </p>
      {r.instrumentId !== null ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-gray-600">{`Paid with ${describe(r.instrumentId)}`}</span>
          <button type="button" disabled={busy} onClick={() => act('PATCH', redemptionPath(r.id), { instrumentId: null })} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
            Remove certificate
          </button>
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {r.eligibleInstrumentIds.map((id) => (
            <button key={id} type="button" disabled={busy} data-instrument={id} onClick={() => act('PATCH', redemptionPath(r.id), { instrumentId: id })} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
              {`Paid with ${describe(id)}`}
            </button>
          ))}
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <input aria-label="Cash price in US dollars" placeholder="Cash price, two decimals" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={field} />
            <button type="button" disabled={busy} onClick={() => act('PATCH', redemptionPath(r.id), { cashPrice: price })} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
              {busy ? 'Saving…' : 'Save price'}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>Close</button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => { setPrice(''); setEditing(true); }} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
            Type the cash price
          </button>
        )}
        {r.cashPrice !== null && (
          <button type="button" disabled={busy} onClick={() => act('PATCH', redemptionPath(r.id), { cashPrice: null })} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
            Clear price
          </button>
        )}
        <label className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer`}>
          Read the cash rate from a screenshot
          <input type="file" accept="image/*" disabled={busy} onChange={pick} className="sr-only" />
        </label>
      </div>
      {proposal !== null && <CashRateProposal read={proposal} busy={busy} onConfirm={(p) => act('POST', cashRateConfirmPath(r.id), { cashPrice: p })} />}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </li>
  );
}

export default function LoyaltyRedemptionsSection({ redemptions, overview }: { redemptions: LoyaltyRedemptions; overview: LoyaltyOverview }) {
  if (redemptions.redemptions.length === 0) return null;
  const labelOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  const descriptionOf = new Map(overview.instruments.map((i) => [i.id, i.description]));
  const describe = (id: number) => descriptionOf.get(id) ?? 'a certificate';
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Redemptions</h2>
      <div className="border rounded-xl p-4">
        <ul className="divide-y divide-gray-100">
          {redemptions.redemptions.map((r) => (
            <RedemptionEntry key={r.id} r={r} holder={labelOf.get(r.membershipId) ?? 'Membership'} describe={describe} />
          ))}
        </ul>
        {redemptions.hasMore && <p className="mt-2 text-xs text-gray-400">Showing the newest redemptions only.</p>}
      </div>
    </section>
  );
}
