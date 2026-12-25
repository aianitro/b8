'use client';

// Fare watching (FW1) — the household's home airports, typed once on /places under the Planned section
// and used by every fare watch (one to six three-letter codes; the server trims, upper-cases and refuses
// a duplicate or an invalid code with its own sentence, shown inline). The list is replaced on save,
// never emptied. Below it, this database month's search count against the cap, and, once the cap is
// reached, the one sentence that says the remaining checks wait for next month.
//
// With no source key on the server there is nothing to type: the control says exactly "Fare watching is
// not set up on the server." and offers no button that implies a search.

import { useState, useTransition } from 'react';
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
    <section data-fare-home="" aria-labelledby="fare-home-heading" className="mb-6 rounded-xl border border-gray-200 p-4">
      <h2 id="fare-home-heading" className="text-sm font-semibold text-gray-900">Fare watch</h2>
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
