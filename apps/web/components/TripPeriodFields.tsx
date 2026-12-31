'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R12) — the period controls of a travel item, shared by
// the item form (`TripItemForm`, Add on /travel) and the dates panel of the item page (`TripDatesEdit`), so both draw one
// copy of the rules: "No date" where the caller offers it, then either the Past sentence of an undated item or "Dates as"
// (exact days, a month, a year) with From/To, the month as a month list plus a year, and "+ Spans several …" for a month
// or year that runs on.
//
// THE MARKUP WAS MOVED, NOT REWRITTEN. These elements were cut out of `TripItemForm` as they were, class for class and
// attribute for attribute, because the Add form must render byte for byte as before (acceptance #3 pins its SHA-256
// measured before the move). Anything changed here changes the Add form, and that test says so.
//
// THE CALLER OWNS THE STATE. This draws `value` and reports each change through `onPeriod(patch, endOpen)`, `endOpen`
// being whether a month or year shows its own To after the change (the form re-derives place dates from it with
// `blankStaleDates`; the panel only keeps it); and the span toggle through `onSpans`.

import { useState } from 'react';
import type { TripPrecision } from '@b8/contracts/trips';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
const PRECISION_LABEL: Record<TripPrecision, string> = { day: 'Exact days', month: 'Month', year: 'Year' };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The period part of a travel item as these controls edit it. */
export interface PeriodValue {
  dated: boolean;
  precision: TripPrecision;
  start: string;
  /** Blank is a one-unit period: the end is the start. */
  end: string;
}

/**
 * A month as two plain controls, a month list and a four-digit year: the former trip form's month field, the same markup
 * and the same rule (the value is `YYYY-MM` once both are filled and `''` until then, so a half-filled month never reaches
 * the request; no native `<input type="month">`, which desktop Safari and Firefox show as a bare text box). It was
 * repeated in the item form rather than shared because PL2-UI8 pinned that form as untouched; the form itself went in TV1d
 * with the old trips page's head and Add control, and TR1w moved this here so the dates panel shares it.
 */
function MonthField({ label, value, onChange, disabled, required }: {
  label: string; value: string; onChange: (v: string) => void; disabled: boolean; required?: boolean;
}) {
  const [month, setMonth] = useState(value.slice(5, 7));
  const [year, setYear] = useState(value.slice(0, 4));
  const emit = (m: string, y: string) => onChange(m !== '' && /^[0-9]{4}$/.test(y) ? `${y}-${m}` : '');
  return (
    <div className="min-w-0">
      <span className={LABEL}>{label}</span>
      {/* A grid, not flex: FIELD's w-full outranks a w-24 in the generated CSS, so a flex-none year box took the whole
          row and pushed past the edge on a phone. Here each field fills its own column. */}
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
        <select value={month} disabled={disabled} required={required} aria-label={`${label} — month`}
          onChange={(e) => { setMonth(e.target.value); emit(e.target.value, year); }}
          className={FIELD}>
          <option value="">Month</option>
          {MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>)}
        </select>
        <input value={year} disabled={disabled} required={required} aria-label={`${label} — year`}
          inputMode="numeric" maxLength={4} placeholder="YYYY"
          onChange={(e) => { const y = e.target.value.replace(/[^0-9]/g, ''); setYear(y); emit(month, y); }}
          className={FIELD} />
      </div>
    </div>
  );
}

export default function TripPeriodFields({ v, spans, busy, noDate, onPeriod, onSpans }: {
  v: PeriodValue;
  spans: boolean;
  busy: boolean;
  /** Whether "No date" is offered (`offersNoDate`): never on a pending item. */
  noDate: boolean;
  onPeriod: (patch: Partial<PeriodValue>, endOpen?: boolean) => void;
  onSpans: (next: boolean) => void;
}) {
  const showEnd = v.precision === 'day' || spans;
  const unit = v.precision === 'year' ? 'year' : 'month';
  return (
    <>
      {noDate ? (
        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 sm:min-h-0">
          <input type="checkbox" data-item-field="no-date" checked={!v.dated} disabled={busy}
            onChange={(e) => onPeriod({ dated: !e.target.checked })}
            className="h-5 w-5 text-base sm:text-sm disabled:opacity-50" />
          No date
        </label>
      ) : null}
      {!v.dated ? (
        <p data-no-date-note="" className="text-xs text-gray-500">An item with no date is listed in Past, under Date unknown, and never counts toward a year.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block min-w-0">
              <span className={LABEL}>Dates as</span>
              <select value={v.precision} disabled={busy} aria-label="Dates as" data-item-field="precision"
                onChange={(e) => { onPeriod({ precision: e.target.value as TripPrecision, start: '', end: '' }, false); onSpans(false); }}
                className={FIELD}>
                {(Object.keys(PRECISION_LABEL) as TripPrecision[]).map((p) => <option key={p} value={p}>{PRECISION_LABEL[p]}</option>)}
              </select>
            </label>
            {v.precision === 'day' && (
              <>
                <label className="block min-w-0">
                  <span className={LABEL}>From</span>
                  <input type="date" value={v.start} onChange={(e) => onPeriod({ start: e.target.value })} required disabled={busy} aria-label="From" className={FIELD} />
                </label>
                <label className="block min-w-0">
                  <span className={LABEL}>To <span className="font-normal text-gray-400">(optional)</span></span>
                  <input type="date" value={v.end} onChange={(e) => onPeriod({ end: e.target.value })} disabled={busy} aria-label="To" className={FIELD} />
                </label>
              </>
            )}
            {v.precision === 'month' && (
              <>
                <MonthField key="month-start" label={showEnd ? 'From' : 'Month'} value={v.start} onChange={(x) => onPeriod({ start: x })} disabled={busy} required />
                {showEnd && <MonthField key="month-end" label="To" value={v.end} onChange={(x) => onPeriod({ end: x })} disabled={busy} />}
              </>
            )}
            {v.precision === 'year' && (
              <>
                <label className="block min-w-0">
                  <span className={LABEL}>{showEnd ? 'From' : 'Year'}</span>
                  <input value={v.start} onChange={(e) => onPeriod({ start: e.target.value.replace(/[^0-9]/g, '') })} required disabled={busy}
                    aria-label={showEnd ? 'From' : 'Year'} placeholder="YYYY" inputMode="numeric" maxLength={4} className={FIELD} />
                </label>
                {showEnd && (
                  <label className="block min-w-0">
                    <span className={LABEL}>To</span>
                    <input value={v.end} onChange={(e) => onPeriod({ end: e.target.value.replace(/[^0-9]/g, '') })} disabled={busy}
                      aria-label="To" placeholder="YYYY" inputMode="numeric" maxLength={4} className={FIELD} />
                  </label>
                )}
              </>
            )}
          </div>
          {v.precision !== 'day' && (
            <button type="button" disabled={busy} data-toggle="span"
              onClick={() => { if (spans) onPeriod({ end: '' }, false); onSpans(!spans); }}
              className="min-h-11 text-xs text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-50 sm:min-h-0">
              {spans ? `Just one ${unit}` : `+ Spans several ${unit}s`}
            </button>
          )}
        </>
      )}
    </>
  );
}
