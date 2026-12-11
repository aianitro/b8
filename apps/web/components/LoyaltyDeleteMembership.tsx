'use client';

// Deleting a membership from its /travel row (P8-42i14, owner decisions "its own data; refuse if trips"
// and "trash icon in the row"). The row's last action is a muted trash icon (gray ink, red on hover, a
// 32 px target, named `Delete <program> · <member>`); it opens a confirm dialog that names the
// membership and what goes with it, and only the dialog's red Delete sends anything.
//
// WHAT THE DIALOG COUNTS comes from the page's payload alone, which carries every instrument
// (`overview.instruments`) but only the CURRENT reading of a membership, not how many readings it has.
// So the certificates are counted (`N certificates`, used ones included, since they go too), and the
// readings are counted only when there are none (no current reading means no reading at all, `No balance
// readings`, worded so that a row with no reading still shows no zero anywhere); otherwise the line says `All its balance readings` rather than a number the page does not
// have. Nothing here fetches a count: the page loads nothing extra for a dialog that is rarely opened.
//
// THE SAME DIALOG PATTERN AS `LoyaltyCardPopup`: a native <dialog>, rendered closed on the server and
// opened with `showModal()`; Escape, the close button and a click on the backdrop close it, and focus
// goes back to the trash icon. `m-auto` restores the modal's centring that the CSS reset removes.
// Cancel takes the focus when the dialog opens (and carries `autoFocus` for the browser's own dialog
// focusing), so Enter or Space on an opened dialog never deletes.
//
// SENDING. Delete sends `DELETE /api/v1/loyalty/memberships/<id>` through `sendDelete`. While it is in
// flight both buttons are disabled and neither Escape nor the backdrop closes the dialog, so its answer
// always has somewhere to show. A refusal (the 409 `MEMBERSHIP_IN_USE` when a stay, a flight, a
// transfer, a mail reading or a redemption points at the membership) keeps the dialog open with the
// server's own sentence, with the focus back on Cancel; success closes it and refreshes the page, which
// no longer has the row. A 404 counts as success: the membership is already gone (a lost 204 and a
// retry), so "No such record." would only confuse.
//
// The decisions are in `deleteDialogAction`, a plain function the unit test drives with a fake sender:
// Cancel closes and sends nothing; Delete sends to the exact path, and only a success closes.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sendDelete, type DeleteResult } from './LoyaltyRequest';

export type DeleteSender = (path: string) => Promise<DeleteResult>;

/** The one path the delete is sent to. */
export const deleteMembershipPath = (membershipId: number) => `/api/v1/loyalty/memberships/${membershipId}`;

/** What one press of Cancel or Delete does. `error` is the server's sentence to show, or null. */
export async function deleteDialogAction(action: 'cancel' | 'delete', deps: {
  membershipId: number;
  send: DeleteSender;
  close: () => void;
  refresh: () => void;
}): Promise<{ sent: boolean; error: string | null }> {
  if (action === 'cancel') {
    deps.close();
    return { sent: false, error: null };
  }
  const result = await deps.send(deleteMembershipPath(deps.membershipId));
  // A 404 means the membership is already gone (A1, review N2): a 204 lost on the way back and a
  // retry, or a second device. That is the outcome asked for, so it closes and refreshes like one.
  if (!result.ok && result.status !== 404) return { sent: true, error: result.message };
  deps.close();
  deps.refresh();
  return { sent: true, error: null };
}

/** The readings line: a count only when it is known to be zero (see the header). */
export const readingsLine = (hasReading: boolean) => (hasReading ? 'All its balance readings' : 'No balance readings');

/** The certificates line, used and unused alike. */
export const certificatesLine = (n: number) => (n === 0 ? 'No certificates' : n === 1 ? '1 certificate' : `${n} certificates`);

export default function LoyaltyDeleteMembership({ membershipId, holder, hasReading, certificates }: {
  membershipId: number;
  /** `<program> · <member>`. */
  holder: string;
  /** The membership has a current reading (its balance is not null). */
  hasReading: boolean;
  /** Every instrument of the membership in the page's payload, used or not. */
  certificates: number;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = `Delete ${holder}`;
  const titleId = `delete-membership-${membershipId}`;
  // Disabling the pressed Delete while sending took the focus out of the dialog; after a refusal, once
  // the buttons are enabled again, give it to Cancel, so a second Enter cannot repeat the delete.
  useEffect(() => {
    if (!sending && error !== null) cancel.current?.focus();
  }, [sending, error]);

  async function press(action: 'cancel' | 'delete') {
    if (busy.current) return;
    if (action === 'delete') { busy.current = true; setSending(true); setError(null); }
    const outcome = await deleteDialogAction(action, {
      membershipId, send: sendDelete, close: () => dialog.current?.close(), refresh: () => router.refresh(),
    });
    busy.current = false;
    setSending(false);
    setError(outcome.error);
  }

  return (
    <>
      <button ref={icon} type="button" aria-label={label} aria-haspopup="dialog" title={label} data-delete-membership={membershipId}
        onClick={() => { setError(null); dialog.current?.showModal(); cancel.current?.focus(); }}
        className="grid size-8 place-items-center rounded text-gray-400 hover:bg-red-50 hover:text-red-600">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
        </svg>
      </button>
      <dialog ref={dialog} data-delete-dialog={membershipId} aria-labelledby={titleId}
        onClose={() => { setError(null); icon.current?.focus(); }}
        onCancel={(e) => { if (busy.current) e.preventDefault(); }}
        onClick={(e) => { if (e.target === dialog.current && !busy.current) dialog.current?.close(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] max-w-none rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30">
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="min-w-0 break-words text-lg font-semibold text-gray-900">Delete {holder}?</h2>
            <button type="button" aria-label="Close" disabled={sending} onClick={() => dialog.current?.close()}
              className="grid size-8 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 disabled:opacity-50">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          <p className="mt-2 text-sm text-gray-700">This removes the membership with:</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-gray-700">
            <li data-delete-count="readings">{readingsLine(hasReading)}</li>
            <li data-delete-count="certificates">{certificatesLine(certificates)}</li>
            <li>Its earn rates and elite target</li>
          </ul>
          <p className="mt-2 text-sm text-gray-500">The person and the program stay.</p>
          <p className="mt-2 text-sm font-medium text-gray-900">This cannot be undone.</p>
          {error !== null && <p role="alert" data-delete-error className="mt-3 text-sm text-red-600">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button ref={cancel} type="button" autoFocus disabled={sending} onClick={() => press('cancel')}
              className="min-h-9 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
            <button type="button" disabled={sending} onClick={() => press('delete')}
              className="min-h-9 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
              {sending ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
