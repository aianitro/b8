'use client';

// The point transfers section (P8-42f) — each transfer of points or miles between two programs, read
// from its departure and credit mail or typed by a person: open transfers first, then complete ones,
// newest first, exactly as `loadTransfers` ordered them. Everything arrives as server props; nothing
// is requested on render, and every request goes through `lib/loyaltyTransferClient.ts` from an event
// handler, followed by `router.refresh()`.
//
// AN AMOUNT IS PRINTED, NEVER FORMATTED. Points are not money, and the amount is the stored digit
// text, shown exactly as it arrived: no number formatter, no grouping, no currency sign. The
// uiux-promax skill's currency rule does not apply, and SPEC.md D10 forbids a formatter here anyway.
// No ratio, no sum and no total is shown: a transfer is one event, not a figure to add up.
//
// A MISSING SIDE SHOWS NOTHING. An open transfer shows the side that was seen and a sentence saying
// which one is missing; there is never a zero amount or a placeholder date for the other.
//
// THE SECTION IS SHOWN when there is a transfer, or when one household member holds memberships on
// two different programs that can transfer (card currency, airline, hotel), because only then can a
// transfer be typed. Otherwise there is no section at all (SPEC.md A1).
//
// The palette is the other /travel loyalty sections' (`gray-*`, the blue primary button), not the slate
// of the ledger screens, so the section reads as part of the page it sits in.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyOverview, LoyaltyTransfer, LoyaltyTransferActionRequest, LoyaltyTransferSide, LoyaltyTransfers } from '@b8/contracts/loyalty';
import { actOnTransfer, createTransfer, type TransferWriteResult } from '@/lib/loyaltyTransferClient';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const quiet = `${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`;
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const field = 'border rounded px-2 py-1 text-sm';

/** The program kinds a transfer can be between. */
const KINDS: readonly string[] = ['card_currency', 'airline', 'hotel'];

const SOURCE_LABEL: Record<LoyaltyTransferSide['source'], string> = { email: 'From mail', typed: 'Typed by you' };

/** A membership as a choice: its id, its program, its holder and the label the page already shows. */
interface Choice {
  id: number;
  programId: number;
  memberId: number;
  label: string;
}

/** Every membership on a program of the three kinds, labelled `program · holder`. */
function choicesOf(overview: LoyaltyOverview): Choice[] {
  return overview.cards
    .filter((c) => KINDS.includes(c.programKind))
    .flatMap((c) => c.memberships.map((m) => ({ id: m.id, programId: c.programId, memberId: m.memberId, label: `${c.programName} · ${m.memberDisplayName}` })));
}

/** Whether one household member holds memberships on two different programs that can transfer. */
function canType(choices: readonly Choice[]): boolean {
  const programsOf = new Map<number, Set<number>>();
  for (const c of choices) programsOf.set(c.memberId, (programsOf.get(c.memberId) ?? new Set<number>()).add(c.programId));
  return [...programsOf.values()].some((s) => s.size >= 2);
}

/** Runs one request with a busy flag, shows the server's refusal, refreshes the page on success. */
function useRequest() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(request: () => Promise<TransferWriteResult>) {
    setBusy(true);
    const result = await request();
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    router.refresh();
  }
  return { busy, error, run };
}

function SideLine({ label, side, programName, holder, choices, onPlace, busy }: {
  label: string; side: LoyaltyTransferSide; programName: string; holder: string | null; choices: Choice[];
  onPlace: (membershipId: number) => void; busy: boolean;
}) {
  const [chosen, setChosen] = useState('');
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <span className="text-xs text-gray-400">{label}</span>
      <span className="text-gray-900">{programName}</span>
      <span className="font-mono text-gray-900">{side.amount}</span>
      <span className="text-gray-600">{side.date}</span>
      <span className="text-xs text-gray-400">{SOURCE_LABEL[side.source]}</span>
      {holder !== null ? (
        <span className="text-xs text-gray-400">{holder}</span>
      ) : (
        <>
          <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700">Not placed on a membership</span>
          <select value={chosen} onChange={(e) => setChosen(e.target.value)} className={field} aria-label="Membership">
            <option value="">Choose one</option>
            {choices.filter((c) => c.programId === side.programId).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <button type="button" disabled={busy || chosen === ''} onClick={() => onPlace(Number(chosen))} className={quiet}>
            Place on this membership
          </button>
        </>
      )}
    </div>
  );
}

function TransferEntry({ t, byId, nameOf, labelOf, choices }: {
  t: LoyaltyTransfer; byId: Map<number, LoyaltyTransfer>; nameOf: (id: number) => string; labelOf: Map<number, string>; choices: Choice[];
}) {
  const { busy, error, run } = useRequest();
  const act = (body: LoyaltyTransferActionRequest) => run(() => actOnTransfer(t.id, body));
  const status = t.state === 'complete' ? 'Arrived' : t.from !== null ? 'Departure seen, credit not seen yet' : 'Credit seen, departure not seen';
  const sideOf = (label: string, side: LoyaltyTransferSide | null, which: 'from' | 'to') =>
    side === null ? null : (
      <SideLine label={label} side={side} programName={nameOf(side.programId)} busy={busy} choices={choices}
        holder={side.membershipId === null ? null : labelOf.get(side.membershipId) ?? ''}
        onPlace={(membershipId) => act({ action: 'place', side: which, membershipId })} />
    );
  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-gray-900">{status}</span>
        {t.overdue && <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700">Past its usual delay</span>}
      </div>
      {sideOf('Out', t.from, 'from')}
      {sideOf('In', t.to, 'to')}
      {t.partners.map((id) => {
        const p = byId.get(id);
        const ps = p?.from ?? p?.to ?? null;
        return (
          <div key={id} className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">{ps === null ? '' : `${nameOf(ps.programId)} · ${ps.amount} · ${ps.date}`}</span>
            <button type="button" disabled={busy} onClick={() => act({ action: 'pair', partnerId: id })} className={quiet}>Pair with this one</button>
          </div>
        );
      })}
      {(t.state === 'open' || t.canRemove) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {t.state === 'open' && <button type="button" disabled={busy} onClick={() => act({ action: 'dismiss' })} className={quiet}>Dismiss</button>}
          {t.canRemove && <button type="button" disabled={busy} onClick={() => act({ action: 'remove' })} className={quiet}>Remove</button>}
        </div>
      )}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </li>
  );
}

function TypedForm({ choices }: { choices: Choice[] }) {
  const { busy, error, run } = useRequest();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amountOut, setAmountOut] = useState('');
  const [initiatedOn, setInitiatedOn] = useState('');
  const [amountIn, setAmountIn] = useState('');
  const [completedOn, setCompletedOn] = useState('');
  const fromChoice = choices.find((c) => String(c.id) === from);
  const toChoices = choices.filter((c) => fromChoice !== undefined && c.memberId === fromChoice.memberId && c.programId !== fromChoice.programId);
  const withCredit = amountIn.trim() !== '' || completedOn !== '';
  function submit() {
    run(() => createTransfer({
      fromMembershipId: Number(from), toMembershipId: Number(to), amountOut: amountOut.trim(), initiatedOn,
      ...(withCredit ? { amountIn: amountIn.trim(), completedOn } : {}),
    }));
  }
  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <p className="mb-2 text-sm font-medium text-gray-900">Add a transfer</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <select value={from} onChange={(e) => { setFrom(e.target.value); setTo(''); }} className={field} aria-label="From membership">
          <option value="">From</option>
          {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select value={to} onChange={(e) => setTo(e.target.value)} className={field} aria-label="To membership">
          <option value="">To</option>
          {toChoices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <input value={amountOut} onChange={(e) => setAmountOut(e.target.value)} inputMode="numeric" placeholder="Points sent" className={field} />
        <input type="date" value={initiatedOn} onChange={(e) => setInitiatedOn(e.target.value)} className={field} aria-label="Sent on" />
        <input value={amountIn} onChange={(e) => setAmountIn(e.target.value)} inputMode="numeric" placeholder="Points received (optional)" className={field} />
        <input type="date" value={completedOn} onChange={(e) => setCompletedOn(e.target.value)} className={field} aria-label="Received on (optional)" />
      </div>
      <button type="button" disabled={busy || from === '' || to === '' || amountOut.trim() === '' || initiatedOn === ''} onClick={submit} className={`mt-2 ${primary}`}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}

export default function LoyaltyTransfersSection({ transfers, overview }: { transfers: LoyaltyTransfers; overview: LoyaltyOverview }) {
  const choices = choicesOf(overview);
  const typeable = canType(choices);
  const empty = transfers.transfers.length === 0;
  if (empty && !typeable) return null;
  const names = new Map(overview.programs.map((p) => [p.id, p.name]));
  // An unknown program id shows nothing: a name is never guessed.
  const nameOf = (id: number) => names.get(id) ?? '';
  const labelOf = new Map(overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const)));
  const byId = new Map(transfers.transfers.map((t) => [t.id, t]));
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Point transfers</h2>
      <div className="border rounded-xl p-4">
        {!empty && (
          <ul className="divide-y divide-gray-100">
            {transfers.transfers.map((t) => <TransferEntry key={t.id} t={t} byId={byId} nameOf={nameOf} labelOf={labelOf} choices={choices} />)}
          </ul>
        )}
        {transfers.hasMore && <p className="mt-2 text-xs text-gray-400">Showing the newest transfers only.</p>}
        {typeable && <TypedForm choices={choices} />}
      </div>
    </section>
  );
}
