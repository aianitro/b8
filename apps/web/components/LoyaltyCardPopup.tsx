'use client';

// The card of one membership as an icon in its /travel row, and everything about it in a popup
// (P8-42i3; on every row since P8-42i4, owner decisions D2 and D3). The table has no card column and the
// opened row says nothing about a card: every row shows this icon beside the camera button, and the icon
// opens a modal holding `LoyaltyCardLink` exactly as it was.
//
//   - LINKED: the icon is highlighted (a blue-50 fill with a ring, blue ink) and named `Card: <name>`;
//     the popup shows the card's name, the benefit, the fee watch line, the earn line, and the unlink,
//     benefit and earn-rate controls.
//   - NOT LINKED: the icon is muted (gray ink, no fill, no ring) and named `Link a card`; the popup
//     holds the picker of free credit cards and the benefit and earn-rate controls, which may be set
//     before a card is linked (P8-42b2).
//
// The two states differ in more than hue: the linked icon has a filled, ringed background and the
// unlinked one has none, so they stay apart without colour. Blue is the badge pair the design system
// already uses (`bg-blue-50 text-blue-700`). After a link or unlink, `router.refresh()` re-renders the
// row and the icon changes state.
//
// A NATIVE <dialog>, rendered closed on the server. Its content is therefore in the page's html from
// the first byte, as the card block was (the gift surface script reads the fee-watch and earn text from
// /travel), and the browser keeps it out of view and out of the accessibility tree until `showModal()`.
// The platform gives the modal its focus trap, its backdrop and Escape; a click on the backdrop lands on
// the <dialog> element itself (the panel inside fills the box), so that one click closes it too. On
// every close, focus goes back to the icon explicitly, rather than relying on each browser's restore.
// `m-auto` puts back the centring the browser gives a modal dialog, which the CSS reset's zero margin
// removes (measured: without it the popup sat in the top-left corner and a corner click hit the panel).

import { useRef } from 'react';
import type { LoyaltyCardAccount, LoyaltyMembership } from '@b8/contracts/loyalty';
import LoyaltyCardLink from './LoyaltyCardLink';

export default function LoyaltyCardPopup({ m, cardChoices }: { m: LoyaltyMembership; cardChoices: LoyaltyCardAccount[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const linked = m.cardAccountId !== null;
  const label = linked ? `Card: ${m.cardAccountName ?? ''}` : 'Link a card';

  return (
    <>
      <button ref={icon} type="button" aria-label={label} aria-haspopup="dialog" title={label} data-card-state={linked ? 'linked' : 'unlinked'}
        onClick={() => dialog.current?.showModal()}
        className={`grid size-8 place-items-center rounded ${linked ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200 hover:bg-blue-100' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <rect x="3" y="5.5" width="18" height="13" rx="2" />
          <path d="M3 10h18M7 15h4" />
        </svg>
      </button>
      <dialog ref={dialog} data-card-popup={m.id} aria-label={label}
        onClose={() => icon.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30">
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 break-words text-lg font-semibold text-gray-900">{linked ? m.cardAccountName : 'Link a card'}</h2>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
              className="grid size-8 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          <LoyaltyCardLink m={m} cardChoices={cardChoices} />
        </div>
      </dialog>
    </>
  );
}
