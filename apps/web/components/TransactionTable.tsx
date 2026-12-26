'use client';

import { useState, useEffect, useRef, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Eye, EyeOff, Copy, Flag, X } from 'lucide-react';
import CategorySelect from './CategorySelect';
import type { CategorySuggestionView } from '@/lib/domain/categorySuggest';
import MerchantMark from './MerchantMark';
import { TransactionDetailButton } from './TransactionDetailSheet';
import ReceiptMark from './ReceiptMark';
import GiftHoldMark from './GiftHoldMark';
import type { GiftHold } from '@/lib/giftReadPath';
import TransferLinkButton from './TransferLinkButton';
import { tripInitial, type TripBadgeRef } from '@/lib/domain/tripBadge';
import { detailLine, enrichmentDetail } from '@/lib/enrichedDisplay';
import { useVisibleViewport } from '@/lib/useVisibleViewport';

type AccountOption = { id: string; name: string; landscape: string };
type GroupPeer = { account_name: string; amount: number | string };

type TxRow = {
  id: number;
  account_id: string;
  date: string;
  amount: number | string;
  name: string | null;
  merchant_name: string | null;
  plaid_category: string | null;
  mapped_category: string | null;
  transfer_group_id: number | null;
  group_peers: GroupPeer[] | null;
  account_name: string;
  account_landscape: string;
  hidden: boolean;
  /** ISO timestamp of when this was flagged to keep an eye on; null means it is not flagged. */
  watched_at: string | null;
  /** Why it was flagged, in the owner's words. Null is a flag with no reason written yet. */
  note: string | null;
  /** Explicit per-transaction tag; null means it inherits from the account. */
  property_id: number | null;
  /** Nickname of the property this actually lands on, tag or inherited — null if neither. */
  effective_property: string | null;
  /** Plaid's logo for the merchant, as stored. Untrusted: only `safeLogoUrl`'s output reaches an `img`. */
  logo_url: string | null;
  /** `YYYY-MM-DD` (selected `::text`), the day the card was authorised; `date` above is posted. */
  authorized_date: string | null;
  location_city: string | null;
  location_region: string | null;
  /** A receipt photo is attached. Absent from callers that do not ask, which reads as none. */
  has_receipt?: boolean;
  /**
   * Present only on a row the viewer gave as a gift that is not yet revealed (UX2), and absent —
   * never null — on every other row and for every other viewer. Absent from callers that do not
   * ask, which reads as no mark.
   */
  gift_hold?: GiftHold;
  /**
   * The trip this row is linked to (TR1g). /transactions always sends the key, `null` when there is
   * no link or the row is gift-masked for the viewer; the other pages that reuse this table do not
   * send it at all. Absent and `null` both render no badge.
   */
  trip?: TripBadgeRef | null;
};

type PropertyOption = { id: number; nickname: string };

import type { Landscape } from '@b8/contracts/types';
import ConfirmDeleteTransaction from './ConfirmDeleteTransaction';
type CategoryOption = { name: string; landscape: Landscape; exclude_from_budget: boolean };

interface Props {
  transactions: TxRow[];
  categories: CategoryOption[];
  accounts: AccountOption[];
  properties: PropertyOption[];
  /** Pending category suggestions for unfiled rows, by transaction id. */
  suggestions?: Record<number, CategorySuggestionView>;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Math.abs(n));

const UNDO_WINDOW_MS = 5000;

/**
 * The hit area of the four controls at the end of a row, on a phone.
 *
 * Each of them draws a 14px icon, which on a touch screen is a 14px target — a third of what
 * iOS asks for, in a cluster of four where the one next to the flag deletes the row. Padding
 * is what makes a target bigger without redrawing anything, so the phone pays for it in width:
 * `gap-1` on the group below, and the category select beside it gives up the rest (measured at
 * 390px: four 30px targets, and the select still 163px — wide enough for a category name).
 *
 * NO NEGATIVE MARGIN. `p-2 -m-2` is the usual trick for keeping the layout identical, and it
 * is wrong here: it pulls the four targets until they touch, which turns a miss into a tap on
 * the wrong control — the one failure worse than missing. From `sm:` up a pointer is exact and
 * the row goes back to being compact.
 */
const ROW_ICON_HIT = 'p-2 sm:p-0';

type BulkUndo = { prevById: Map<number, string | null>; category: string | null; count: number };

/**
 * The trip badge (TR1g): the trip name's first character in a small fixed box, linking to the trip,
 * laid over the bottom-right corner of the row's merchant mark like a badge on an avatar.
 *
 * SAME FAMILY AS `ReceiptMark` AND `GiftHoldMark` — muted slate, the palette of this table, because
 * a link to a trip is a fact about the row and not a warning. One style for every trip: no colour or
 * icon per trip. The visible character is `tripInitial`'s, never `name[0]`, which splits an emoji or
 * drops a combining accent (see `lib/domain/tripBadge.ts`). The white ring separates it from a logo
 * image underneath, which can be any colour. One step darker than the mark (slate-200 on slate-100)
 * because a merchant with no logo shows its own initial in a slate-100 box, and two letters in the
 * same grey read as one mark.
 *
 * NAMED TWICE, like the marks: `aria-label` is what a screen reader and a phone get, `title` is the
 * desktop tooltip. Both carry the full name, which React escapes as an attribute and as text, so a
 * trip called `<b>` is shown as those three characters and never parsed as markup.
 *
 * A 16 px box with a 24 px hit area. The extra is an absolutely positioned pseudo-element
 * (`before:-inset-1`), so the target grows without anything else moving. A plain `<a>`, as the
 * account link in this row is, so a page of linked rows does not prefetch every trip it mentions.
 *
 * WHERE THE CORNER IS. `MerchantMark` is `size-7` (28 px) at every width and is the button's first
 * child, at its left edge (preflight zeroes a button's padding), centred vertically by the button's
 * `items-center`. Its right edge is therefore 28 px from the left, and its bottom edge 14 px below
 * the middle of the button. The badge overhangs both by 4 px: left 28 − 16 + 4 = 16 px (`left-4`),
 * top 50% + 14 − 16 + 4 = 50% + 2 px. Measured from the middle rather than the top because the
 * button grows when the name block has a detail line or a note under it, and the mark stays centred.
 */
function TripBadge({ trip }: { trip: TripBadgeRef }) {
  return (
    <a
      href={`/travel/${trip.id}`}
      aria-label={trip.name}
      title={trip.name}
      className="absolute left-4 top-[calc(50%+2px)] inline-flex size-4 items-center justify-center rounded bg-slate-200 text-[10px] font-semibold leading-none text-slate-600 ring-2 ring-white transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-slate-300 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-blue-500"
    >
      {tripInitial(trip.name)}
    </a>
  );
}

/**
 * The merchant cell's content with its trip badge on the merchant mark's corner. No trip (a `null`
 * key, or a page that never sends one) returns the children untouched, so an unlinked row's markup
 * is byte-identical to what it was before the badge existed.
 *
 * TAKES NO SPACE. The badge is absolutely positioned against a `relative` wrapper whose only in-flow
 * child is the sheet's button, so a linked row's merchant cell lays out exactly like an unlinked
 * row's: the name has the full column width to fit on one line. (A first version put the badge
 * beside the name on a flex line; it took about 22 px from the Merchant column and wrapped names that
 * fit on the unlinked rows.) The button is display `flex`, so it is block-level either way, and
 * wrapping it in a block `div` moves nothing.
 */
function TripBadgeCorner({ trip, children }: { trip: TripBadgeRef | null | undefined; children: ReactNode }) {
  if (!trip) return <>{children}</>;
  return (
    <div className="relative">
      {children}
      <TripBadge trip={trip} />
    </div>
  );
}

function DeleteButton({ transactionId }: { transactionId: number }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <button
        onClick={() => setConfirming(true)}
        className={`${ROW_ICON_HIT} text-slate-400 hover:text-red-500 transition-colors`}
        title="Delete transaction"
      >
        <Trash2 size={14} />
      </button>
      {confirming && <ConfirmDeleteTransaction transactionId={transactionId} onClose={() => setConfirming(false)} />}
    </>
  );
}

// Shared <option> groups for a budget-category <select>, used by both the bulk-apply bar and
// the duplicate-transaction form.
function CategoryOptionsList({ categories }: { categories: CategoryOption[] }) {
  return (
    <>
      {(['operational', 'capital'] as const).map((ls) => {
        const group = categories.filter((c) => !c.exclude_from_budget && c.landscape === ls).sort((a, b) => a.name.localeCompare(b.name));
        if (group.length === 0) return null;
        return (
          <optgroup key={ls} label={ls.charAt(0).toUpperCase() + ls.slice(1)}>
            {group.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </optgroup>
        );
      })}
      {(() => {
        const excl = categories.filter((c) => c.exclude_from_budget).sort((a, b) => a.name.localeCompare(b.name));
        return excl.length > 0 ? (
          <optgroup key="other" label="Other">
            {excl.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </optgroup>
        ) : null;
      })()}
    </>
  );
}

function DuplicateButton({ transaction, accounts, categories }: {
  transaction: TxRow;
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(transaction.date);
  const [accountId, setAccountId] = useState(transaction.account_id);
  const [merchant, setMerchant] = useState(transaction.merchant_name ?? transaction.name ?? '');
  const [amount, setAmount] = useState(String(transaction.amount));
  const [category, setCategory] = useState(transaction.mapped_category ?? '');

  function openModal() {
    setDate(transaction.date);
    setAccountId(transaction.account_id);
    setMerchant(transaction.merchant_name ?? transaction.name ?? '');
    setAmount(String(transaction.amount));
    setCategory(transaction.mapped_category ?? '');
    setError(null);
    setOpen(true);
  }

  async function create() {
    const amountNum = parseFloat(amount);
    if (!date || !accountId || isNaN(amountNum)) {
      setError('Enter a valid date, account, and amount');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch('/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_id: accountId,
        date,
        amount: amountNum,
        name: merchant || null,
        merchant_name: merchant || null,
        mapped_category: category || null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.success) {
      setError(data.error?.message ?? 'Failed to create transaction');
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        onClick={openModal}
        className={`${ROW_ICON_HIT} text-slate-400 hover:text-blue-500 transition-colors`}
        title="Duplicate transaction"
      >
        <Copy size={14} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
          onClick={() => !busy && setOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-slate-100 p-6 w-96 mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-50 mb-4">
              <Copy size={18} className="text-blue-500" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Duplicate transaction</h3>
            <p className="text-xs text-slate-400 mb-4">Creates a new, independent transaction — edit any field first.</p>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    title="Positive = expense, negative = income/refund"
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Merchant / description</label>
                <input
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Account</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  >
                    {(['operational', 'capital'] as const).map((ls) => {
                      const group = accounts.filter((a) => a.landscape === ls);
                      if (group.length === 0) return null;
                      return (
                        <optgroup key={ls} label={ls.charAt(0).toUpperCase() + ls.slice(1)}>
                          {group.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Budget category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  >
                    <option value="">— uncategorized —</option>
                    <CategoryOptionsList categories={categories} />
                  </select>
                </div>
              </div>
            </div>

            {error && <p className="text-xs text-red-500 mt-3">{error}</p>}

            <div className="flex gap-2 mt-5">
              <button
                onClick={() => setOpen(false)}
                disabled={busy}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={create}
                disabled={busy}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {busy ? 'Creating…' : 'Create copy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Flag a transaction to come back to, with a reason.
 *
 * ─── Why this is a modal and not `window.prompt` ──────────────────────────────────────────────
 *
 * It was a prompt box, which was the smallest thing that could work and was wrong for three
 * reasons. It looks like 1998 next to the rest of this table. It cannot show the transaction it is
 * about, so the owner is typing a reason for "some row I clicked" with the row hidden behind a
 * system dialog. And it is untestable from automation — a native dialog blocks the browser event
 * loop, so the one control in this feature nobody could exercise was the one everybody uses.
 *
 * The idiom is `DuplicateButton`'s, deliberately: same backdrop, same card, same field styling,
 * same Cancel/confirm pair. A second modal convention in one table is how a UI starts feeling
 * assembled rather than designed.
 *
 * The reason stays OPTIONAL. Flagging something and writing why later is a normal way to use a list
 * like this, so the confirm button is never disabled on an empty field.
 */
function WatchToggleButton({ transaction }: { transaction: TxRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // The region actually on screen while the sheet is open, which on a phone is the window minus
  // the keyboard. `lib/useVisibleViewport.ts` carries why CSS cannot answer this on iOS.
  const visible = useVisibleViewport(open);

  // FOCUS THE FIELD FROM `sm:` UP AND NOWHERE ELSE — the rule `AccountHeader` writes down. With a
  // pointer, landing in the note is the whole point of opening this. On a phone, autofocus raises
  // a keyboard over the sheet the moment it appears, before its owner has read which transaction
  // it is about, and the only way back is to dismiss a keyboard they did not ask for.
  useEffect(() => {
    if (!open) return;
    if (!window.matchMedia('(min-width: 640px)').matches) return;
    inputRef.current?.focus();
  }, [open]);

  const watched = transaction.watched_at !== null;
  const label = transaction.merchant_name ?? transaction.name ?? 'this transaction';

  async function send(nextWatched: boolean, note: string | null) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/v1/transactions/${transaction.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ watched: nextWatched, note }),
    });
    const data = await res.json().catch(() => null);
    setBusy(false);
    if (!data?.success) {
      // The route answers with a stated reason — a note over the limit says how long it was — so
      // show that rather than a generic failure.
      setError(data?.error?.message ?? 'That did not work. Try again.');
      return;
    }
    setOpen(false);
    router.refresh();
  }

  function openModal() {
    setNote(transaction.note ?? '');
    setError(null);
    setOpen(true);
  }

  return (
    <>
      <button
        onClick={openModal}
        className={`${ROW_ICON_HIT} disabled:opacity-30 transition-colors ${watched ? 'text-amber-500 hover:text-amber-600' : 'text-slate-400 hover:text-amber-500'}`}
        title={watched ? `Keeping an eye on this${transaction.note ? `: ${transaction.note}` : ''}` : 'Keep an eye on this one'}
        data-testid="watch-toggle"
      >
        <Flag size={14} fill={watched ? 'currentColor' : 'none'} />
      </button>

      {open && (
        /* A SHEET ON A PHONE, a centred dialog from `sm:` up — `TransactionEditButton`'s idiom.
           What makes this one hard is the keyboard: the note field is the only reason the sheet
           exists, so it is open with a keyboard up for as long as it is open at all.

           `items-end` AND `max-h-[85dvh]` ARE NOT ENOUGH, and shipping only those is why this
           came back a second time. iOS does not shrink the layout viewport for a keyboard: the
           window stays its full height, the keys are drawn over the bottom third of it, and so
           the bottom edge `items-end` anchors to — and the `85dvh` the card measures itself
           against — are both still the bottom edge of the whole screen, behind the keys. The
           sheet moved from the middle of the covered strip to the end of it.

           So the overlay is positioned from `visualViewport`, the one thing that reports the
           uncovered region, and is sized to it below. That turns `items-end` into "above the
           keyboard" and the card's cap into "as tall as what I can see" — and costs nothing on
           Android or a desktop, where the same measurement is simply the whole window. The
           classes stay as the fallback for anything that cannot measure.

           Two parts survive from the first attempt and still earn their place: `overflow-y-auto`
           keeps a long note's field reachable by scrolling the card rather than the page behind
           it, and the action row below is `sticky bottom-0`, so it stays put while it scrolls. */
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 backdrop-blur-sm"
          /* Runtime geometry, so it cannot be a class: `top`/`left` follow the page shift iOS
             applies to reveal a focused field, and `right`/`bottom` go back to `auto` so the
             width and height here win over `inset-0` rather than fighting it. */
          style={visible ? {
            top: visible.top,
            left: visible.left,
            width: visible.width,
            height: visible.height,
            right: 'auto',
            bottom: 'auto',
          } : undefined}
          onClick={() => !busy && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={watched ? 'Keeping an eye on this' : 'Keep an eye on this one'}
            className="bg-white w-full sm:w-96 rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-100
                       p-5 sm:p-6 max-h-[85dvh] overflow-y-auto
                       pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6"
            /* The cap in terms of the visible region rather than `dvh`, for the same reason. */
            style={visible ? { maxHeight: visible.height } : undefined}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-amber-50 mb-4">
                  <Flag size={18} className="text-amber-500" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mb-1">
                  {watched ? 'Keeping an eye on this' : 'Keep an eye on this one'}
                </h3>
                {/* The row, named. A prompt box could not say which transaction it was about. */}
                <p className="text-xs text-slate-400">
                  {label} · {fmt(Number(transaction.amount))} · {transaction.date}
                </p>
              </div>
              {/* The backdrop still closes it; this is the way out for a thumb that cannot
                  reach past a keyboard to find the backdrop. */}
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                aria-label="Close"
                className="shrink-0 p-1 -m-1 text-slate-300 hover:text-slate-600 disabled:opacity-40 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <label className="block text-xs font-medium text-slate-500 mb-1">Why? (optional)</label>
            {/* `text-base` below `sm`, the rule `AccountHeader` and five other forms already
                follow: iOS ZOOMS THE PAGE INTO ANY INPUT UNDER 16px. At `text-sm` this field did,
                and that zoom is what made the complaint about the whole page rather than this
                sheet — the installed app has no address bar to reset it, so closing the sheet
                left the transactions table magnified and panning sideways. Nothing about the
                table was wrong; it was still wearing the zoom this field asked for. */}
            <input
              ref={inputRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) void send(true, note);
                if (e.key === 'Escape' && !busy) setOpen(false);
              }}
              maxLength={200}
              placeholder="returning to Zara"
              className="w-full text-base sm:text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            {/* Counts down only near the limit. A counter that is always on is chrome; one that
                appears at 160 characters is a warning. */}
            {note.length > 160 && (
              <p className="text-xs text-slate-400 mt-1">{200 - note.length} characters left</p>
            )}

            {error && <p className="text-xs text-red-500 mt-3">{error}</p>}

            {/* Stuck to the bottom of the card, so a keyboard scrolls the note under it rather
                than taking the buttons with it. */}
            <div className="flex gap-2 mt-5 sticky bottom-0 bg-white pt-4 -mb-1 sm:static sm:pt-0 sm:mb-0">
              {watched ? (
                <button
                  onClick={() => send(false, null)}
                  disabled={busy}
                  className="flex-1 px-4 py-2 rounded-xl text-sm font-medium border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  Stop watching
                </button>
              ) : (
                <button
                  onClick={() => setOpen(false)}
                  disabled={busy}
                  className="flex-1 px-4 py-2 rounded-xl text-sm font-medium border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                onClick={() => send(true, note)}
                disabled={busy}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50 transition-colors"
              >
                {busy ? 'Saving…' : watched ? 'Save note' : 'Keep an eye'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function HideToggleButton({ transactionId, hidden }: { transactionId: number; hidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    await fetch(`/api/v1/transactions/${transactionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hidden: !hidden }),
    });
    router.refresh();
    setBusy(false);
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`${ROW_ICON_HIT} text-slate-400 hover:text-slate-600 disabled:opacity-30 transition-colors`}
      title={hidden ? 'Unhide — include in budget again' : 'Hide from budget'}
    >
      {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
    </button>
  );
}

const LANDSCAPE_BADGE: Record<string, string> = {
  operational: 'bg-blue-50 text-blue-600',
  capital: 'bg-violet-50 text-violet-600',
};

export default function TransactionTable({ transactions, categories, accounts, properties, suggestions = {} }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkCategory, setBulkCategory] = useState('');
  const [bulkProperty, setBulkProperty] = useState('');
  const [isPending, startTransition] = useTransition();
  const [sortField, setSortField] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [bulkUndo, setBulkUndo] = useState<BulkUndo | null>(null);

  useEffect(() => {
    if (!bulkUndo) return;
    const t = setTimeout(() => setBulkUndo(null), UNDO_WINDOW_MS);
    return () => clearTimeout(t);
  }, [bulkUndo]);

  useEffect(() => {
    // Deliberately in an effect, not a lazy useState initializer: sessionStorage isn't available
    // during SSR, so reading it synchronously during render would make the client's first
    // hydration pass disagree with the server-rendered HTML (a real hydration mismatch, since
    // sort order controls row order). Restoring post-hydration trades one harmless post-mount
    // re-render for correctness here.
    const savedField = sessionStorage.getItem('txSortField');
    const savedDir = sessionStorage.getItem('txSortDir');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedField === 'date' || savedField === 'amount') setSortField(savedField);
    if (savedDir === 'asc' || savedDir === 'desc') setSortDir(savedDir);
  }, []);

  function toggleSort(field: 'date' | 'amount') {
    const nextDir = field === sortField ? (sortDir === 'desc' ? 'asc' : 'desc') : 'desc';
    sessionStorage.setItem('txSortField', field);
    sessionStorage.setItem('txSortDir', nextDir);
    setSortField(field);
    setSortDir(nextDir);
  }

  const sorted = [...transactions].sort((a, b) => {
    const cmp = sortField === 'amount'
      ? Number(a.amount) - Number(b.amount) || a.id - b.id
      : a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id;
    return sortDir === 'desc' ? -cmp : cmp;
  });

  const allIds = transactions.map((t) => t.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0;

  const selectedSum = transactions
    .filter((t) => selected.has(t.id))
    .reduce((s, t) => s + Number(t.amount), 0);
  const canPairAsTransfer = selected.size >= 2 && Math.abs(selectedSum) < 0.01;

  function toggleAll() {
    setTransferError(null);
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(allIds));
    }
  }

  function toggleRow(id: number) {
    setTransferError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function applyBulk() {
    if (!bulkCategory || selected.size === 0) return;
    const category = bulkCategory === '__clear__' ? null : bulkCategory;
    const ids = Array.from(selected);
    const prevById = new Map(
      ids.map((id) => [id, transactions.find((t) => t.id === id)?.mapped_category ?? null])
    );
    startTransition(async () => {
      const res = await fetch('/api/v1/transactions/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, mapped_category: category }),
      });
      if (!res.ok) {
        console.error('Bulk update failed', await res.text());
        return;
      }
      setSelected(new Set());
      setBulkCategory('');
      setBulkUndo({ prevById, category, count: ids.length });
      await router.refresh();
    });
  }

  // Tagging is separate from the category bulk-apply rather than folded into one "Apply": the
  // two answer different questions (what kind of spending is this / which property is it for),
  // and the case this exists for — attributing a property's history from before it had its own
  // account — is a pure property operation with no category change involved.
  function applyBulkProperty() {
    if (!bulkProperty || selected.size === 0) return;
    const propertyId = bulkProperty === '__clear__' ? null : Number(bulkProperty);
    const ids = Array.from(selected);
    startTransition(async () => {
      const res = await fetch('/api/v1/transactions/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, property_id: propertyId }),
      });
      if (!res.ok) {
        console.error('Bulk property tag failed', await res.text());
        return;
      }
      setSelected(new Set());
      setBulkProperty('');
      await router.refresh();
    });
  }

  function undoBulk() {
    if (!bulkUndo) return;
    const { prevById } = bulkUndo;
    setBulkUndo(null);
    startTransition(async () => {
      await Promise.all(
        Array.from(prevById.entries()).map(([id, prevCategory]) =>
          fetch(`/api/v1/transactions/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mapped_category: prevCategory }),
          })
        )
      );
      await router.refresh();
    });
  }

  function pairAsTransfer() {
    const ids = Array.from(selected);
    startTransition(async () => {
      const res = await fetch('/api/v1/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setTransferError(body?.error?.message ?? 'Failed to pair as transfer');
        return;
      }
      setTransferError(null);
      setSelected(new Set());
      await router.refresh();
    });
  }

  return (
    <div className="relative">
      {/* NO SCROLL REGION BELOW `sm:`, because there is nothing to scroll there any more — the
          rows stack into cards. `-mx-4` still lets the desktop scroll region reach the screen
          edges so the last column can be brought fully into view. */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm sm:overflow-x-auto sm:-mx-4 md:mx-0">
        {/* ─── CARDS ON A PHONE, THE TABLE FROM `sm:` UP ───────────────────────────────────
            `min-w-[56rem]` is what made the desktop scroll work, and what made the phone
            unusable: nine columns pinned to 896px inside 358px is some 500px of sideways
            dragging, which the owner reported after the dashboard's tiles started landing here.
            The note this replaces predicted it — "if this page becomes a daily phone destination
            rather than an occasional one, cards are the answer" — and the tile drill-down is what
            made it one.

            It is done with DISPLAY, not with a second component. Restacking in CSS keeps one DOM,
            every control and every column; rendering a phone list beside the table would mean
            rendering the ledger twice, and this page paginates nothing — 1,500 rows built to be
            hidden. Below `sm:` the table, its rows and its cells become a grid; above it they are
            a table again and nothing has changed.

            Two cells are dropped on a phone rather than stacked. Plaid category is noise next to
            the budget category beneath it, and Transfer is empty on all but a handful of rows —
            and the row that needs pairing says so on its own line when it is not. */}
        <table className="w-full text-sm block sm:table sm:min-w-[56rem]">
          <thead className="hidden sm:table-header-group sticky top-0 z-10">
            <tr className="bg-slate-50 border-b border-slate-100">
              <th className="px-4 py-3 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                  onChange={toggleAll}
                  className="rounded border-slate-300 text-slate-800 focus:ring-slate-900/20 cursor-pointer"
                />
              </th>
              <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 w-28">
                <button
                  onClick={() => toggleSort('date')}
                  className="flex items-center gap-1 hover:text-slate-600 transition-colors"
                >
                  Date
                  {sortField === 'date' && <span className="text-slate-300">{sortDir === 'desc' ? '↓' : '↑'}</span>}
                </button>
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Merchant</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Account</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400">Plaid category</th>
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-400">
                <button
                  onClick={() => toggleSort('amount')}
                  className="flex items-center gap-1 ml-auto hover:text-slate-600 transition-colors"
                >
                  Amount
                  {sortField === 'amount' && <span className="text-slate-300">{sortDir === 'desc' ? '↓' : '↑'}</span>}
                </button>
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 w-44">Budget category</th>
              <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 w-36">Transfer</th>
              <th className="px-4 py-3 w-14" />
            </tr>
          </thead>
          <tbody className="block sm:table-row-group">
            {sorted.map((t, i) => {
              const isChecked = selected.has(t.id);
              const isTransfer = Boolean(t.mapped_category?.toLowerCase().includes('transfer'));
              const needsPairing = isTransfer && t.transfer_group_id === null;
              const peerLabel = t.transfer_group_id && t.group_peers?.length
                ? t.group_peers.length === 1
                  ? `${t.group_peers[0].account_name} · ${fmt(Number(t.group_peers[0].amount))}`
                  : `${t.group_peers.length + 1}-way · ${t.group_peers.map((p) => p.account_name).join(', ')}`
                : null;
              // ISO, the Date column's own style, so the two dates read as a pair.
              const detail = detailLine(enrichmentDetail(t), (iso) => iso);

              return (
                <tr
                  key={t.id}
                  /* A GRID ON A PHONE, a table row from `sm:` up. Three columns — the
                     checkbox, everything that reads left, and the figure that reads right — and
                     each cell below is placed into it explicitly. Implicit flow would have put
                     nine cells in nine rows. */
                  className={`group border-b border-slate-50 last:border-0 transition-colors
                    grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3
                    sm:table-row sm:p-0
                    ${isChecked
                      ? 'bg-blue-50/60'
                      : t.transfer_group_id
                      ? 'bg-violet-50/30'
                      : needsPairing
                      ? 'bg-amber-50/30'
                      : i % 2 === 1
                      ? 'bg-slate-50/50'
                      : 'bg-white'}
                    ${t.hidden ? 'opacity-40' : ''}
                    hover:bg-slate-50`}
                >
                  <td className="col-start-1 row-start-1 self-start pt-0.5 sm:table-cell sm:px-4 sm:py-3.5">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleRow(t.id)}
                      className="rounded border-slate-300 text-slate-800 focus:ring-slate-900/20 cursor-pointer"
                    />
                  </td>
                  <td className="col-start-2 row-start-1 text-slate-400 whitespace-nowrap text-xs font-mono sm:table-cell sm:px-6 sm:py-3.5">{t.date}</td>
                  {/* THE MARK LIVES INSIDE THE MERCHANT CELL, not in a cell of its own. On a phone
                      every cell of this row is placed into the grid by hand, and a tenth cell
                      would have to be threaded through all of them; inside this one it moves
                      nothing. The cell starts at the same x on every row, and the mark is a fixed
                      box, so the name after it does too. */}
                  <td className="col-start-2 col-span-2 row-start-2 min-w-0 sm:table-cell sm:px-4 sm:py-3.5">
                    {/* The mark and name open the detail sheet; the rest of the row keeps its controls.
                        A linked row wraps the button in a positioned box and lays its trip badge
                        over the merchant mark's corner, taking no width; an unlinked row renders
                        the button alone, exactly the markup it had before the badge existed.
                        The badge is the button's SIBLING, never its child: it
                        is a link, a link inside a button is invalid HTML, and a click on it
                        would bubble to the button and open the sheet instead of the trip. */}
                    <TripBadgeCorner trip={t.trip}>
                      <TransactionDetailButton transactionId={t.id} className="flex items-center gap-2.5" categories={categories} suggested={suggestions[t.id]?.category}>
                        <MerchantMark logoUrl={t.logo_url} title={t.merchant_name ?? t.name} />
                        <div className="min-w-0">
                          <span className="detail-title font-medium text-slate-800 transition-colors">
                            {t.merchant_name ?? t.name ?? <span className="text-slate-300">—</span>}
                          </span>
                          {/* The giver's mark comes first: it is the reason the row looks unlike
                              what the other person sees. Absent key, no element — so a row with no
                              hold renders exactly what it rendered before the mark existed. */}
                          {t.gift_hold && <GiftHoldMark hold={t.gift_hold} />}
                          {t.has_receipt && <ReceiptMark />}
                          {t.name && t.merchant_name && t.name !== t.merchant_name && (
                            <div className="hidden sm:block text-xs text-slate-400 mt-0.5">{t.name}</div>
                          )}
                          {/* Shown on a phone too, unlike the raw name above: it is the only place
                              these two facts appear, and there is no hover to reveal them. Wraps
                              ANYWHERE rather than at word breaks only: in the desktop table's auto
                              layout only `anywhere` lowers a cell's minimum width, so one very long
                              city name cannot widen the Merchant column for every row. */}
                          {detail !== null && <div className="text-xs text-slate-400 mt-0.5 wrap-anywhere">{detail}</div>}
                          {/* THE NOTE, ON THE ROW. It used to live only in the flag's `title`,
                              which is a tooltip, which is a hover — and the phone this feature is
                              used from has no hover. The one thing the owner wrote by hand about
                              this transaction was the one thing the installed app could not show.
                              Shown for EVERY row with a note, not only flagged ones: a note is
                              not a flag, and the detail sheet now writes one without flagging.
                              Amber when the row is also flagged, the colour the flag beside it
                              uses; slate otherwise. `wrap-anywhere` for the Merchant column. */}
                          {t.note && (
                            // ONE LINE IN THE TABLE, all of it on a phone. The desktop Merchant
                            // column is narrow enough that a note ran to three lines and dragged
                            // the row's height with it; there the flag's tooltip still holds the
                            // whole thing, so an ellipsis loses nothing. On a phone there is no
                            // tooltip and the cell is the full width of the card, so it wraps.
                            <div className={`text-xs mt-0.5 wrap-anywhere sm:line-clamp-1 ${t.watched_at !== null ? 'text-amber-600' : 'text-slate-500'}`} title={t.note}>
                              {t.note}
                            </div>
                          )}
                        </div>
                      </TransactionDetailButton>
                    </TripBadgeCorner>
                  </td>
                  <td className="col-start-2 col-span-2 row-start-3 min-w-0 sm:table-cell sm:px-4 sm:py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a href={`/accounts/${t.account_id}`} className="text-xs text-slate-500 whitespace-nowrap hover:text-blue-600 transition-colors">
                        {t.account_name}
                      </a>
                      <span className={`hidden sm:inline text-xs px-1.5 py-0.5 rounded-full font-medium ${LANDSCAPE_BADGE[t.account_landscape] ?? ''}`}>
                        {t.account_landscape}
                      </span>
                      {/* Shown only for an explicit tag, in amber to match the ledger's marker
                          for the same thing. An inherited attribution is already implied by the
                          account name sitting right beside it, so badging that too would put a
                          property chip on every row of a rental's account and teach the reader
                          to ignore the one case that is actually worth noticing. */}
                      {t.property_id !== null && t.effective_property && (
                        <span className="text-xs px-1.5 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700 whitespace-nowrap"
                              title="Tagged to this property, overriding the account">
                          {t.effective_property}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="hidden sm:table-cell px-4 py-3.5 text-slate-400 text-xs whitespace-nowrap">{t.plaid_category ?? '—'}</td>
                  <td className={`col-start-3 row-start-1 text-right font-mono font-medium whitespace-nowrap sm:table-cell sm:px-4 sm:py-3.5 ${Number(t.amount) < 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {Number(t.amount) < 0 ? '+' : ''}{fmt(Number(t.amount))}
                  </td>
                  {/* COLUMN 2 ONLY, not spanning to 3 — the row's controls live in column 3
                      on this same line, and a span put the select underneath them. Caught in a
                      screenshot: the four icons were drawn over the picker's right edge. */}
                  <td className="col-start-2 row-start-4 min-w-0 sm:table-cell sm:px-4 sm:py-3.5">
                    <CategorySelect
                      transactionId={t.id}
                      current={t.mapped_category}
                      categories={categories}
                      description={t.name ?? t.merchant_name}
                      suggested={suggestions[t.id]?.category}
                    />
                  </td>
                  <td className="col-start-2 col-span-2 row-start-5 empty:hidden min-w-0 sm:table-cell sm:px-6 sm:py-3.5">
                    <TransferLinkButton
                      transactionId={t.id}
                      groupId={t.transfer_group_id}
                      peerLabel={peerLabel}
                      required={needsPairing}
                      isTransfer={isTransfer}
                    />
                  </td>
                  <td className="col-start-3 row-start-4 sm:table-cell sm:px-4 sm:py-3.5">
                    {/* `-mr-2` only cancels the padding the LAST icon adds on the outside edge,
                        where there is no neighbour to mistap — so the group still ends flush
                        with the amount above it. */}
                    <div className="flex items-center gap-1 -mr-2 sm:gap-2 sm:mr-0">
                      <DuplicateButton transaction={t} accounts={accounts} categories={categories} />
                      <WatchToggleButton transaction={t} />
                      <HideToggleButton transactionId={t.id} hidden={t.hidden} />
                      <DeleteButton transactionId={t.id} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bulk action bar */}
      {someSelected && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3.5 border border-slate-700">
          <span className="text-sm font-medium text-slate-300 whitespace-nowrap">
            {selected.size} selected
          </span>
          {selected.size >= 2 && (
            <span className={`text-xs font-mono whitespace-nowrap ${Math.abs(selectedSum) < 0.01 ? 'text-emerald-400' : 'text-amber-400'}`}>
              sum {selectedSum >= 0 ? '+' : '−'}{fmt(selectedSum)}
            </span>
          )}
          <div className="w-px h-5 bg-slate-700" />
          {selected.size >= 2 && (
            <>
              <button
                onClick={pairAsTransfer}
                disabled={isPending || !canPairAsTransfer}
                title={canPairAsTransfer ? undefined : 'Selected amounts must sum to 0'}
                className="px-3 py-1.5 bg-violet-600 text-white rounded-lg text-sm font-semibold hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {isPending ? '…' : '⇄ Pair as Transfer'}
              </button>
              <div className="w-px h-5 bg-slate-700" />
            </>
          )}
          {transferError && (
            <span className="text-xs text-red-400 whitespace-nowrap">{transferError}</span>
          )}
          <select
            value={bulkCategory}
            onChange={(e) => setBulkCategory(e.target.value)}
            className="text-sm bg-slate-800 border border-slate-600 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:ring-2 focus:ring-white/20 min-w-[160px]"
          >
            <option value="">Set category…</option>
            <option value="__clear__">— Clear category —</option>
            <CategoryOptionsList categories={categories} />
          </select>
          <button
            onClick={applyBulk}
            disabled={!bulkCategory || isPending}
            className="px-4 py-1.5 bg-white text-slate-900 rounded-lg text-sm font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {isPending ? 'Applying…' : 'Apply'}
          </button>

          {properties.length > 0 && (
            <>
              <span className="w-px h-6 bg-slate-700" />
              <select
                value={bulkProperty}
                onChange={(e) => setBulkProperty(e.target.value)}
                className="text-sm bg-slate-800 border border-slate-600 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:ring-2 focus:ring-white/20 min-w-[150px]"
              >
                <option value="">Tag to property…</option>
                <option value="__clear__">— Remove tag —</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.nickname}</option>
                ))}
              </select>
              <button
                onClick={applyBulkProperty}
                disabled={!bulkProperty || isPending}
                className="px-4 py-1.5 bg-white text-slate-900 rounded-lg text-sm font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? 'Tagging…' : 'Tag'}
              </button>
            </>
          )}
          <button
            onClick={() => setSelected(new Set())}
            className="p-1.5 text-slate-400 hover:text-white transition-colors rounded-lg hover:bg-slate-800"
            title="Clear selection"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      )}

      {/* Bulk-apply undo toast */}
      {!someSelected && bulkUndo && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3.5 border border-slate-700">
          <span className="text-sm font-medium text-slate-300 whitespace-nowrap">
            Set {bulkUndo.category ?? 'uncategorized'} for {bulkUndo.count} transaction{bulkUndo.count !== 1 ? 's' : ''}
          </span>
          <button
            onClick={undoBulk}
            disabled={isPending}
            className="px-3 py-1.5 bg-white text-slate-900 rounded-lg text-sm font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {isPending ? '…' : 'Undo'}
          </button>
        </div>
      )}
    </div>
  );
}
