'use client';

// Travel (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R13, owner decision D1) — the household's one home city, where every car
// trip's Route starts and ends. A house icon (`data-home-city`) beside the fare-watch plane in the /travel header opens a
// native <dialog> (the `FareWatchButton` pattern: rendered closed on the server, `showModal()`, Escape / the close button /
// a backdrop click close it, focus returns to the icon).
//
// THE BUNDLED LIST ONLY (DQ9). The field (`data-home-city-search`) asks the existing city search
// (`GET /api/v1/travel/cities/search`, two characters or more) and lists what it answers; picking a row saves it at once with
// `PUT /api/v1/travel/home { key }`, and Clear sends `{ key: null }`. No typed town and no geocoder: a town the list does not
// hold cannot be the home. Each answer replaces the shown home; a failure shows one sentence and keeps what was stored.
// Only the latest search's answer is drawn, so a slow early answer cannot overwrite a later one.
//
// The page reads the home on the server and hands in its search-result shape (no coordinates); `null` is "not set", and a
// failed read is drawn the same way (the button with no current value) rather than breaking the page. The field is
// `text-base sm:text-sm` and every control `min-h-11` on a phone.

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { CitySearchResponse, CitySearchResult } from '@b8/contracts/travelCities';
import type { TravelHomeResponse } from '@b8/contracts/travelHome';
import { tripRequest } from '@/lib/tripsClient';

export default function TravelHomeCity({ home }: { home: CitySearchResult | null }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const asked = useRef(0);
  const [current, setCurrent] = useState(home);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CitySearchResult[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  function search(text: string) {
    setQuery(text);
    const n = (asked.current += 1);
    if (text.trim().length < 2) { setResults([]); return; }
    tripRequest<CitySearchResponse>('GET', `/api/v1/travel/cities/search?q=${encodeURIComponent(text.trim())}`)
      .then((r) => { if (asked.current === n) setResults(r.cities); })
      .catch(() => { if (asked.current === n) setResults([]); });
  }

  async function store(key: string | null) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const answer = await tripRequest<TravelHomeResponse>('PUT', '/api/v1/travel/home', { key });
      setCurrent(answer.home);
      setQuery('');
      setResults([]);
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button ref={icon} type="button" aria-label="Home city" aria-haspopup="dialog" title="Home city" data-home-city=""
        onClick={() => dialog.current?.showModal()}
        className="grid size-11 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 sm:size-9">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" />
        </svg>
      </button>
      <dialog ref={dialog} aria-labelledby="home-city-heading"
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
          <section data-home-city-dialog="">
            <h2 id="home-city-heading" className="pr-10 text-lg font-semibold text-gray-900">Home city</h2>
            <p className="mt-1 text-sm text-gray-500">Car trips start and end here.</p>
            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <span data-home-city-current="" className="min-w-0 break-words text-gray-900">{current === null ? 'Not set' : current.label}</span>
              {current !== null ? (
                <button type="button" data-home-city-clear="" disabled={busy} onClick={() => { void store(null); }}
                  className="min-h-11 text-sm text-gray-500 underline underline-offset-2 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Clear</button>
              ) : null}
            </div>
            <label className="mt-3 grid min-w-0 gap-1 text-xs text-gray-500">
              Find a city
              <input data-home-city-search="" value={query} onChange={(e) => search(e.target.value)} disabled={busy}
                placeholder="Type two letters or more" autoComplete="off"
                className="min-h-11 w-full min-w-0 rounded-lg border border-gray-200 px-3 text-base text-gray-900 sm:min-h-0 sm:py-1.5 sm:text-sm" />
            </label>
            {results.length > 0 ? (
              <ul data-home-city-results="" className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200">
                {results.map((c) => (
                  <li key={c.key}>
                    <button type="button" data-home-city-pick={c.key} disabled={busy} onClick={() => { void store(c.key); }}
                      className="flex min-h-11 w-full min-w-0 items-center px-3 text-left text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50 sm:min-h-0 sm:py-1.5">
                      <span className="min-w-0 break-words">{c.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {busy ? <p aria-live="polite" className="mt-2 text-sm text-gray-500">Saving…</p> : null}
            {error ? <p data-home-city-error="" role="alert" className="mt-2 text-sm text-red-500">{error}</p> : null}
          </section>
        </div>
      </dialog>
    </>
  );
}
