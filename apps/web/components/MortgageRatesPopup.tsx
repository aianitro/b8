'use client';

// "Refinance rates" (MR1): one icon in the /properties header and the dialog it opens, with the published
// history of two national 30-year fixed rates. The rates are national, so there is one icon for the page
// and none per property.
//
// THE RATES ARE ASKED FOR WHEN THE DIALOG OPENS, again on every open, and by Retry. Never by the page
// load, a hover, a focus or an effect: each request makes the server call an outside service. This is a
// deliberate exception to the `uiux-promax` rule that chart data arrives as server props (the precedent
// is `LoyaltyHistoryPopup`, whose dialog this follows).
//
// NOTHING IS KEPT. The source's terms forbid storing its data, so closing the dialog drops the answer from
// state, and with it the chart; nothing is written to the browser, and a failed load shows no earlier
// rate. The request counter makes a late answer (from a dialog closed since, or from before a Retry) land
// nowhere.
//
// A CHANGE OF STATE IS SAID ALOUD, ONCE AND BRIEFLY. A hidden status line, in the dialog from the start,
// carries one short sentence per state; making the visible content the live region would read out the whole
// chart. A failed load is the exception: its visible message is an alert, so the status line stays empty.
//
// INFORMATION, NOT ADVICE. The words come from `lib/domain/mortgageRates.ts`. What neither series is, the
// source's notice, its terms and the publishers' copyright lines are outside the state switch, so they
// are on screen in every state, the loading and the failed ones included.

import { useRef, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import {
  MortgageRatesResponseSchema, MortgageSeriesIdSchema, type MortgageRates, type MortgageSeries,
} from '@b8/contracts/mortgageRates';
import {
  MORTGAGE_RATES_NOTICE, MORTGAGE_RATES_SCOPE, MORTGAGE_REASON_MESSAGE, MORTGAGE_SERIES_INFO,
} from '@/lib/domain/mortgageRates';
import MortgageRatesChart from './charts/MortgageRatesChart';

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'answered'; rates: MortgageRates };

const TITLE = 'Refinance rates';
const NOT_SET_UP = 'Rate data is not set up on this server. See docs/DEPLOY.md.';
const TERMS_URL = 'https://fred.stlouisfed.org/docs/api/terms_of_use.html';

export default function MortgageRatesPopup() {
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const request = useRef(0);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [phone, setPhone] = useState(false);

  async function load() {
    const mine = ++request.current;
    setState({ kind: 'loading' });
    let next: State = { kind: 'failed' };
    try {
      const res = await fetch('/api/v1/mortgage-rates', { cache: 'no-store' });
      const body = MortgageRatesResponseSchema.safeParse(res.status === 200 ? await res.json() : null);
      if (body.success && body.data.success) next = { kind: 'answered', rates: body.data.data };
    } catch {
      // Unreachable, or not JSON: `next` already says it failed.
    }
    if (mine === request.current) setState(next);
  }

  function open() {
    setPhone(!window.matchMedia('(min-width: 640px)').matches);
    dialog.current?.showModal();
    void load();
  }

  /** Retry's button leaves the page as the load starts, so focus moves first, to the title and not out. */
  function retry() {
    title.current?.focus();
    void load();
  }

  function closed() {
    // The browser delivers `close` a moment after the dialog closes. If it is open again by then, this
    // event is the previous opening's, and acting on it would throw away the new request's answer.
    if (dialog.current?.open) return;
    request.current++;
    setState({ kind: 'loading' });
    icon.current?.focus();
  }

  return (
    <>
      <button ref={icon} type="button" aria-label={TITLE} title={TITLE} aria-haspopup="dialog" data-rates-open onClick={open}
        className="grid size-[38px] shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700">
        <TrendingUp size={16} aria-hidden="true" />
      </button>
      <dialog ref={dialog} aria-label={TITLE} data-rates-dialog onClose={closed}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(56rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30 open:flex open:flex-col">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
          <h2 ref={title} tabIndex={-1} className="text-lg font-semibold text-gray-900 outline-none">{TITLE}</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
            className="grid size-8 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pb-4 pt-3 sm:px-6 sm:pb-6">
          <p role="status" className="sr-only">{announcement(state)}</p>
          {state.kind === 'loading' && <p aria-hidden="true" className="text-sm text-gray-400">Loading…</p>}
          {state.kind === 'failed' && <p role="alert" className="text-red-500 text-sm">Rates could not be loaded.</p>}
          {state.kind === 'answered' && <Rates rates={state.rates} phone={phone} />}
          {canRetry(state) && (
            <button type="button" onClick={retry} className="mt-3 rounded bg-gray-800 px-4 py-2 text-sm text-white hover:bg-gray-700">Retry</button>
          )}
          <div className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
            <p className="text-sm text-gray-700">{MORTGAGE_RATES_SCOPE}</p>
            <p>
              {MORTGAGE_RATES_NOTICE}{' '}
              <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-700">FRED API terms of use</a>
            </p>
            {MortgageSeriesIdSchema.options.map((id) => <p key={id}>{MORTGAGE_SERIES_INFO[id].copyright}</p>)}
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Retry is for a failure that asking again could mend: a server that is not set up is not one. */
function canRetry(state: State): boolean {
  if (state.kind !== 'answered') return state.kind === 'failed';
  return state.rates.state === 'loaded' && state.rates.series.some((s) => s.status === 'unavailable');
}

/** What the status line says of a state: that it is loading, that it is there, or what is missing and why. */
function announcement(state: State): string {
  if (state.kind === 'loading') return 'Loading…';
  if (state.kind === 'failed') return '';
  if (state.rates.state === 'not_configured') return NOT_SET_UP;
  const missing = state.rates.series.flatMap((s) =>
    s.status === 'unavailable' ? [`${MORTGAGE_SERIES_INFO[s.id].name}: ${MORTGAGE_REASON_MESSAGE[s.reason]}`] : []);
  return missing.length === 0 ? 'Rates loaded.' : missing.join(' ');
}

function Rates({ rates, phone }: { rates: MortgageRates; phone: boolean }) {
  if (rates.state === 'not_configured') {
    return <p className="text-sm text-gray-600">{NOT_SET_UP}</p>;
  }
  return (
    <>
      <MortgageRatesChart series={rates.series} phone={phone} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {rates.series.map((s) => <SeriesBlock key={s.id} series={s} />)}
      </div>
    </>
  );
}

/** One series in words: what it is, and its latest reading or the reason there is none. */
function SeriesBlock({ series }: { series: MortgageSeries }) {
  const info = MORTGAGE_SERIES_INFO[series.id];
  return (
    <section data-rates-series={series.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-900">{info.name}</h3>
      <p className="text-xs text-gray-500">{info.publisher}</p>
      {series.status === 'ok' ? (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs text-gray-500">
          <span className="font-mono text-xl font-semibold text-gray-900">{series.points[series.points.length - 1].rate}%</span>
          <span>{series.lastDate}</span>
          {series.staleDays !== null && <span className="text-amber-600">{series.staleDays} days old</span>}
        </p>
      ) : (
        <p className="mt-2 text-sm text-gray-600">{MORTGAGE_REASON_MESSAGE[series.reason]}</p>
      )}
      <p className="mt-2 text-xs text-gray-500">{info.coverage}</p>
    </section>
  );
}
