'use client';

// Loyalty (P8-42a, moved by P8-42i) — the editable fields of one membership, inside its row's
// expansion on /travel: who holds it, the tier, the member number masked with a copy action and a
// confirmed removal, and the typed balance entry. The table row shows these read-only at a glance;
// editing them is rarely needed, so it lives one tap away.
//
// AN EMPTY SAVE ON THE MEMBER NUMBER CHANGES NOTHING (P8-42a2). That editor starts empty, because the
// page holds only the mask, so a Save with nothing typed is almost always "I tapped it by accident",
// not "erase the number" — and an erased number is not restored by a re-import, which never updates
// an existing membership. The guard lives in the `onSave` callback itself, not in a disabled button,
// because the Enter key submits the form without touching the button. Removing a number is a
// separate "Remove number" control with a confirming second tap; its Confirm handler is the only
// place on the page that sends `memberNumber` as null.
//
// A BALANCE EDIT RECORDS A NEW READING (typed), through `LoyaltyBalanceEditor`; the screenshot path is
// the row's camera button, not repeated here.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyMembership, LoyaltyUnit } from '@b8/contracts/loyalty';
import LoyaltyInlineText from './LoyaltyInlineText';
import LoyaltyBalanceEditor from './LoyaltyBalanceEditor';
import LoyaltyCopyNumber from './LoyaltyCopyNumber';
import { send } from './LoyaltyRequest';

export default function LoyaltyMembershipDetails({ m, defaultUnit }: { m: LoyaltyMembership; defaultUnit: LoyaltyUnit }) {
  const router = useRouter();
  const [entering, setEntering] = useState(false);
  // The "Remove number" control's two steps: a first tap only asks; Confirm sends.
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  /** A PATCH, then a server re-read; the refusal message for the inline editor otherwise. */
  async function patch(path: string, body: unknown): Promise<string | null> {
    const result = await send('PATCH', path, body);
    if (!result.ok) return result.message;
    router.refresh();
    return null;
  }

  const blankIsNull = (text: string) => (text.trim() === '' ? null : text);

  /**
   * The confirmed removal — the ONLY sender of a null member number. Attached to Confirm, never to
   * "Remove number" itself, so one tap cannot erase anything. The confirmation is closed on success
   * explicitly: `router.refresh()` keeps client state, and the control disappears with the number.
   */
  async function removeNumber() {
    setRemoving(true);
    setRemoveError(null);
    const message = await patch(`/api/v1/loyalty/memberships/${m.id}`, { memberNumber: null });
    setRemoving(false);
    if (message === null) setConfirmingRemove(false);
    else setRemoveError(message);
  }

  return (
    <div className="grid gap-1 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
        <span className="text-sm font-medium text-gray-900">
          <LoyaltyInlineText
            value={m.memberDisplayName}
            placeholder="Name"
            label="member name"
            onSave={(t) => patch(`/api/v1/loyalty/members/${m.memberId}`, { displayName: t })}
          />
        </span>
        <span className="text-gray-500">
          <LoyaltyInlineText
            value={m.tier}
            placeholder="No tier"
            label="tier"
            onSave={(t) => patch(`/api/v1/loyalty/memberships/${m.id}`, { tier: blankIsNull(t) })}
          />
        </span>
        <span className="inline-flex items-center gap-1 text-gray-500">
          <LoyaltyInlineText
            value={m.memberNumberMasked}
            placeholder="No number"
            label="member number"
            startEmpty
            mono
            onSave={(t) => (t.trim() === '' ? Promise.resolve(null) : patch(`/api/v1/loyalty/memberships/${m.id}`, { memberNumber: t }))}
          />
          {m.memberNumberMasked !== null && <LoyaltyCopyNumber membershipId={m.id} />}
        </span>
        {m.memberNumberMasked !== null && (confirmingRemove ? (
          <span className="inline-flex flex-wrap items-center gap-1 text-gray-500">
            <span>Remove this number?</span>
            <button
              type="button"
              onClick={removeNumber}
              disabled={removing}
              aria-label="Confirm removing the member number"
              className="min-h-8 px-2 rounded font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {removing ? 'Removing…' : 'Confirm'}
            </button>
            <button
              type="button"
              onClick={() => { setConfirmingRemove(false); setRemoveError(null); }}
              disabled={removing}
              className="min-h-8 px-2 rounded hover:bg-gray-100 disabled:opacity-50"
            >
              Keep
            </button>
            {removeError && <span className="basis-full text-red-500 text-sm">{removeError}</span>}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingRemove(true)}
            className="min-h-8 px-2 rounded text-red-400 hover:text-red-600 hover:bg-gray-100"
          >
            Remove number
          </button>
        ))}
      </div>
      {entering ? (
        <LoyaltyBalanceEditor membershipId={m.id} unit={m.unit ?? defaultUnit} onClose={() => setEntering(false)} />
      ) : (
        <div>
          <button type="button" onClick={() => setEntering(true)} className="min-h-8 px-2 -mx-2 rounded text-xs text-blue-600 hover:bg-gray-100">
            Enter a new balance
          </button>
        </div>
      )}
    </div>
  );
}
