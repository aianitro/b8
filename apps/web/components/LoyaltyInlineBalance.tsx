'use client';

// The Balance cell of a /travel row as an in-place editor (P8-42i8, decisions D1 to D4). The cell is a
// button; a tap swaps the balance for a small numeric input in the same spot, prefilled with the
// current balance as the server stores it (plain digits, no group separators; a cash balance keeps its
// two decimals), focused and selected. A membership with no reading opens it empty.
//
// SAVING IS ENTERING A NEW READING: a POST of a typed observation to the membership's observations
// route, with the text as typed, the membership's own unit (the program's default only when it has
// none), and the device's calendar day as the as-of date (`localIsoDate`). Nothing is edited in place in
// the database; the history stays append-only. (The back-dated form that sat in the opened row went
// with that section in P8-42i12; this is the one balance entry left on /travel besides a screenshot.)
//
// ONLY ENTER SAVES. Escape and leaving the field (blur) cancel without a request, and an empty or
// unchanged value sends nothing. While the request is in flight the input is disabled, and blur is
// ignored, because disabling a focused field blurs it. A refusal keeps the input open and hands the
// server's message to the row (`onError`), which shows it under the row, and puts the focus back in the
// field. The field is as tall as the line it replaces (20 px on the phone, at a 16 px font so iOS does
// not zoom; 28 px on the desktop line), so opening it does not change the row's height. Nothing here parses the text
// into a number: the server applies the unit's rule (a fraction of miles, a third decimal) as today.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyUnit } from '@b8/contracts/loyalty';
import { localIsoDate } from '@/lib/localDate';
import { send, type SendResult } from './LoyaltyRequest';

type Sender = (method: 'POST', path: string, body: unknown) => Promise<SendResult>;

/** What the input opens with: the stored balance text (no group separators), or empty with no reading. */
export const inlinePrefill = (balance: string | null) => balance ?? '';

/**
 * The request an inline save makes, or null when there is nothing to send (an empty value, or the value
 * the field opened with). Pure: the day and the sender are arguments, so a test fixes them.
 */
export function inlineBalanceRequest(args: {
  membershipId: number; typed: string; original: string | null; unit: LoyaltyUnit | null; defaultUnit: LoyaltyUnit; today: string;
}): { path: string; body: { asOf: string; balance: string; unit: LoyaltyUnit; source: 'typed' } } | null {
  const balance = args.typed.trim();
  if (balance === '' || balance === (args.original ?? '')) return null;
  return {
    path: `/api/v1/loyalty/memberships/${args.membershipId}/observations`,
    body: { asOf: args.today, balance, unit: args.unit ?? args.defaultUnit, source: 'typed' },
  };
}

/** Sends the inline save, if there is one: `sent` false when nothing was sent, `error` the server's refusal. */
export async function saveInlineBalance(sender: Sender, args: Parameters<typeof inlineBalanceRequest>[0]): Promise<{ sent: boolean; error: string | null }> {
  const request = inlineBalanceRequest(args);
  if (request === null) return { sent: false, error: null };
  const result = await sender('POST', request.path, request.body);
  return { sent: true, error: result.ok ? null : result.message };
}

export default function LoyaltyInlineBalance({ membershipId, balance, unit, defaultUnit, display, label, onError, children }: {
  membershipId: number;
  /** The stored balance text (plain digits), null with no reading. */
  balance: string | null;
  unit: LoyaltyUnit | null;
  defaultUnit: LoyaltyUnit;
  /** The balance as shown (`formatBalance`), for the button's name; null with no reading. */
  display: string | null;
  /** `<program> · <member>`, for the input's label. */
  label: string;
  onError: (message: string | null) => void;
  /** The cell's read-only content (the row keeps the null-balance branch). */
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  // Disabling the field while saving took its focus; after a refusal, once the field is enabled again,
  // give the focus back so Escape and Enter work without another tap.
  useEffect(() => {
    if (!refocus.current || saving) return;
    refocus.current = false;
    field.current?.focus();
  }, [saving]);

  function open() {
    setTyped(inlinePrefill(balance));
    onError(null);
    setEditing(true);
  }
  function cancel() {
    if (busy.current) return;
    setEditing(false);
    onError(null);
  }
  async function save() {
    busy.current = true;
    setSaving(true);
    const { sent, error } = await saveInlineBalance(send, { membershipId, typed, original: balance, unit, defaultUnit, today: localIsoDate() });
    busy.current = false;
    setSaving(false);
    if (error !== null) { onError(error); refocus.current = true; return; }
    setEditing(false);
    onError(null);
    if (sent) router.refresh();
  }

  if (!editing) {
    return (
      <button type="button" onClick={open} aria-label={display === null ? 'Enter a balance' : `Edit balance: ${display}`}
        className="-mx-1 rounded px-1 hover:bg-gray-100">
        {children}
      </button>
    );
  }
  return (
    <input
      ref={field}
      aria-label={`New balance for ${label}`}
      value={typed}
      onChange={(e) => setTyped(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); void save(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      }}
      onBlur={cancel}
      onFocus={(e) => e.currentTarget.select()}
      disabled={saving}
      autoFocus
      inputMode="decimal"
      className="h-5 w-[8.5rem] rounded border border-gray-300 bg-white px-1.5 py-0 text-right font-mono text-base leading-5 text-gray-900 sm:h-7 sm:text-sm disabled:opacity-50"
    />
  );
}
