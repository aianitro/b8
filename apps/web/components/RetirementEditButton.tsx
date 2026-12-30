'use client';

// Retirement projection (RT1) — the page header's Edit control, opening the settings form in a native <dialog> (the
// `FareWatchButton` pattern: rendered closed on the server, `showModal()`, Escape / the close button / a backdrop click close
// it, focus returns to the button). The form is handed in as the child so the page decides what it holds; the dialog closes
// itself when the form reports a save.

import { useRef } from 'react';
import { Pencil } from 'lucide-react';
import type { RetirementAccountChoice, RetirementSettings } from '@b8/contracts/retirement';
import RetirementSettingsForm from './RetirementSettingsForm';

export default function RetirementEditButton({ settings, accounts }: { settings: RetirementSettings; accounts: RetirementAccountChoice[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-800 sm:min-h-0 sm:py-1.5">
        <Pencil size={14} aria-hidden="true" />
        Edit
      </button>
      <dialog ref={dialog} aria-labelledby="retirement-edit-heading"
        onClose={() => button.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-xl border border-slate-200 bg-white p-0 text-left shadow-lg backdrop:bg-slate-900/30">
        <div className="relative p-4 sm:p-6">
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
            className="absolute right-2 top-2 grid size-11 place-items-center rounded text-slate-500 hover:bg-slate-100 sm:right-4 sm:top-4 sm:size-8">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
          <h2 id="retirement-edit-heading" className="mb-4 pr-10 text-lg font-semibold text-slate-900">Retirement settings</h2>
          <RetirementSettingsForm settings={settings} accounts={accounts} onSaved={() => dialog.current?.close()} />
        </div>
      </dialog>
    </>
  );
}
