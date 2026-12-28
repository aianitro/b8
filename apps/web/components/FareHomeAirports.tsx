'use client';

// Fare watching (FW1) — the household's home airports, typed once on /places under the Planned section
// and used by every fare watch (one to six three-letter codes; the server trims, upper-cases and refuses
// a duplicate or an invalid code with its own sentence, shown inline). The list is replaced on save,
// never emptied. Below it, this database month's search count against the cap, and, once the cap is
// reached, the one sentence that says the remaining checks wait for next month.
//
// With no source key on the server there is nothing to type: the control says exactly "Fare watching is
// not set up on the server." and offers no button that implies a search.
//
// BEHIND AN ICON (owner 2026-12-27). On /travel the control no longer sits at the bottom of the page: the
// `FareWatchButton` icon in the header's top-right corner opens it in a native <dialog> (the
// `LoyaltyCertificatePopup` pattern: rendered closed on the server, `showModal()`, Escape / close button /
// backdrop click close it, focus returns to the icon). The control is handed in as the child, so it renders
// exactly as before and a not-set-up control still holds no button of its own.

import { useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { FareSettingsResponse } from '@b8/contracts/fares';
import { fareRequest } from './FareWatchDialog';

export default function FareHomeAirports({ settings }: { settings: FareSettingsResponse }) {
  const router = useRouter();
  const [codes, setCodes] = useState(settings.homeAirports.join(', '));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await fareRequest('PUT', '/api/v1/fares/settings', { homeAirports: codes.split(/[\s,]+/).filter((c) => c !== '') });
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section data-fare-home="" aria-labelledby="fare-home-heading">
      <h2 id="fare-home-heading" className="pr-10 text-lg font-semibold text-gray-900">Fare watch</h2>
      {!settings.configured ? (
        <p data-fare-not-set-up="" className="mt-1 text-sm text-gray-500">Fare watching is not set up on the server.</p>
      ) : (
        <>
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <label className="grid min-w-0 flex-1 gap-1 text-xs text-gray-500">
              Home airports
              <input data-fare-field="home" value={codes} onChange={(e) => setCodes(e.target.value)} disabled={busy}
                placeholder="ATL, JFK" autoCapitalize="characters" autoComplete="off"
                className="min-h-11 w-full min-w-0 rounded-lg border border-gray-200 px-3 text-base text-gray-900 sm:min-h-0 sm:py-1.5 sm:text-sm" />
            </label>
            <button type="submit" data-fare-home-save="" disabled={busy}
              className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:border-slate-300 hover:text-slate-800 disabled:opacity-50 sm:min-h-0 sm:py-1.5">
              {busy ? 'Saving…' : 'Save'}
            </button>
          </form>
          {error ? <p className="mt-1 text-red-500 text-sm">{error}</p> : null}
          <p data-fare-usage="" className="mt-2 text-xs text-gray-400">Searches this month: {settings.used} of {settings.cap}.</p>
          {settings.used >= settings.cap ? (
            <p data-fare-cap="" className="mt-1 text-sm text-amber-700">Search limit for this month reached.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

/** The header icon on /travel that opens the fare watch control (`children`) in a dialog. */
export function FareWatchButton({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={icon} type="button" aria-label="Fare watch" aria-haspopup="dialog" title="Fare watch" data-fare-watch-open=""
        onClick={() => dialog.current?.showModal()}
        className="grid size-11 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 sm:size-9">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
        </svg>
      </button>
      <dialog ref={dialog} aria-labelledby="fare-home-heading"
        onClose={() => icon.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30">
        <div className="relative p-4 sm:p-6">
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
            className="absolute right-2 top-2 grid size-11 place-items-center rounded text-gray-500 hover:bg-gray-100 sm:right-4 sm:top-4 sm:size-8">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
