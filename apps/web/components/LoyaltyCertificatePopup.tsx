'use client';

// The unused certificates and credits of one membership as an icon in its /travel row, and their list
// in a popup (P8-42i6, decisions D1 to D3). Drawn only for a membership with at least one unused
// instrument (`usedOn` null): highlighted like a linked card (a blue-50 fill with a ring), with a small
// count when there are two or more, and named `Certificates: N unused`.
//
// READ-ONLY. The popup lists each unused instrument, soonest expiry first and unknown expiry last (the
// order `bySoonestExpiry` in `lib/loyaltyBalancesView.ts` gives the row): its kind, its own description,
// and `Expires <date>` or `Expiry unknown`. Editing and marking one used stay on the Certificates tab,
// which the popup links to. An instrument the server has an expiry finding for (42g) shows that
// finding's `findingPhrase` under it in amber; no date here is compared with today, so nothing is amber
// without the server's finding.
//
// THE SAME DIALOG PATTERN AS `LoyaltyCardPopup`: a native <dialog>, rendered closed on the server and
// opened with `showModal()`; Escape, the close button and a click on the backdrop close it, and focus
// goes back to the icon. `m-auto` restores the modal's centring that the CSS reset removes.

import { useRef } from 'react';
import Link from 'next/link';
import type { LoyaltyFinding, LoyaltyInstrument } from '@b8/contracts/loyalty';
import { findingPhrase } from '@/lib/domain/loyaltyAlerts';
import { INSTRUMENT_KIND_LABEL } from './LoyaltyInstrumentList';

export default function LoyaltyCertificatePopup({ unused, findings, holder }: {
  /** The membership's unused instruments, already in display order; at least one. */
  unused: LoyaltyInstrument[];
  /** The membership's expiry findings; an instrument shows the one whose `instrumentId` is its id. */
  findings: LoyaltyFinding[];
  /** `<program> · <member>`, the popup's subtitle. */
  holder: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const label = `Certificates: ${unused.length} unused`;

  return (
    <>
      <button ref={icon} type="button" aria-label={label} aria-haspopup="dialog" title={label} data-certificates={unused.length}
        onClick={() => dialog.current?.showModal()}
        className="relative grid size-8 place-items-center rounded bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200 hover:bg-blue-100">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z" />
          <path d="M14 7v10" strokeDasharray="2 2" />
        </svg>
        {unused.length >= 2 && (
          <span aria-hidden="true" data-certificate-count className="absolute -right-1 -top-1 min-w-4 rounded-full bg-blue-700 px-1 text-[10px] font-semibold leading-4 text-white">
            {unused.length}
          </span>
        )}
      </button>
      <dialog ref={dialog} aria-label={label}
        onClose={() => icon.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30">
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-gray-900">Unused certificates</h2>
              <p className="break-words text-xs text-gray-400">{holder}</p>
            </div>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
              className="grid size-8 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {unused.map((i) => {
              const finding = findings.find((f) => f.instrumentId === i.id);
              return (
                <li key={i.id} data-instrument-id={i.id} className="py-2">
                  <div className="break-words text-gray-900">
                    <span className="text-gray-500">{INSTRUMENT_KIND_LABEL[i.kind]}</span> · {i.description}
                  </div>
                  <div className="text-xs text-gray-500">{i.expiresOn === null ? 'Expiry unknown' : `Expires ${i.expiresOn}`}</div>
                  {finding && <div className="text-xs text-amber-700">{findingPhrase(finding)}</div>}
                </li>
              );
            })}
          </ul>
          <Link href="/travel/miles?tab=certificates" className="mt-3 inline-flex min-h-8 items-center text-sm text-blue-600 hover:underline">
            View all certificates
          </Link>
        </div>
      </dialog>
    </>
  );
}
