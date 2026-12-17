'use client';

// Place plans (PL2) — the Add plan / Edit form on /places (SPEC.md P15), and the one request helper the
// plan controls share.
//
// THE FIELDS. A kind (Country, US state, National park); a place from that kind's catalog, in the
// catalog's own alphabetical order, reset when the kind changes so a state code can never ride along
// into the country list; "Exact day" or "Month"; then the date; then one checkbox per member. A new plan
// starts with the focused member checked when the Show switch names one, otherwise everyone; at least
// one is required and the submit is disabled with none.
//
// THE DATE. An exact day is a native date input whose `min` is the server's `today`: only a hint, since
// the browser's day can differ from the database's near midnight, and the route decides (planDateProblem
// against Postgres's CURRENT_DATE). A month is a month list plus a four-digit year, as TripForm's
// MonthField does it, written here rather than shared so TripForm stays untouched: a native month input
// shows as a bare text box in desktop Safari. The form is `noValidate`, so a day before `min` that a
// browser lets through still reaches the route and comes back as its inline sentence, not a bubble. The year starts at the server's `today`'s year; nothing
// here reads a clock.
//
// SAVING. The form is disabled and says "Saving…" while the request and the refresh that follows it are
// in flight; a refusal shows the route's sentence inline in red (the duplicate sentence included) and
// keeps what was typed; a success refreshes the page and closes the form.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import type { PlaceKind, PlaceMember } from '@b8/contracts/places';
import { parsePlanDate, type PlacePlan } from '@b8/contracts/placePlans';
import type { ApiResponse } from '@b8/contracts/types';

/**
 * One JSON request to a plan endpoint, relative to this origin; the `data` of a success, or a thrown
 * Error carrying the route's own sentence for the control to show.
 */
export async function planRequest<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const parsed = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!parsed) throw new Error('That did not save. Try again.');
  if (!parsed.success) throw new Error(parsed.error.message);
  return parsed.data;
}

const CATALOG: Record<PlaceKind, readonly { code: string; name: string }[]> = { country: PLACE_COUNTRIES, state: PLACE_STATES, park: PLACE_PARKS };
const KIND_LABEL: Record<PlaceKind, string> = { country: 'Country', state: 'US state', park: 'National park' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';

export default function PlacePlanForm({ today, members, plan, defaultMemberIds, onDone }: {
  /** The server's today, 'YYYY-MM-DD'. */
  today: string;
  members: readonly PlaceMember[];
  /** The plan being edited; absent for a new one. */
  plan?: PlacePlan;
  /** The members checked on a new plan. */
  defaultMemberIds: readonly number[];
  onDone: () => void;
}) {
  const router = useRouter();
  const initial = plan ? parsePlanDate(plan.date) : null;
  const [kind, setKind] = useState<PlaceKind>(plan?.kind ?? 'country');
  const [code, setCode] = useState(plan?.code ?? '');
  const [precision, setPrecision] = useState(initial?.precision ?? 'day');
  const [day, setDay] = useState(initial?.precision === 'day' ? plan!.date : '');
  const [month, setMonth] = useState(initial?.precision === 'month' ? plan!.date.slice(5, 7) : '');
  const [year, setYear] = useState(initial ? plan!.date.slice(0, 4) : today.slice(0, 4));
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set(plan?.memberIds ?? defaultMemberIds));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const date = precision === 'day' ? day : month !== '' && /^[0-9]{4}$/.test(year) ? `${year}-${month}` : '';
  const ready = code !== '' && date !== '' && chosen.size > 0;

  function toggle(id: number, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(id); else next.delete(id);
    setChosen(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setSaving(true);
    setError(null);
    const body = { kind, code, date, memberIds: [...chosen].sort((a, b) => a - b) };
    try {
      await planRequest(plan ? 'PUT' : 'POST', plan ? `/api/v1/places/plans/${plan.id}` : '/api/v1/places/plans', body);
      startRefresh(() => router.refresh());
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate data-plan-form={plan ? String(plan.id) : 'new'} className="mb-3 space-y-3 rounded-xl border border-gray-200 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className={LABEL}>Kind</span>
          <select data-plan-field="kind" value={kind} disabled={busy} className={FIELD}
            onChange={(e) => { setKind(e.target.value as PlaceKind); setCode(''); }}>
            {(Object.keys(KIND_LABEL) as PlaceKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="block min-w-0">
          <span className={LABEL}>Place</span>
          <select data-plan-field="place" value={code} disabled={busy} required className={FIELD} onChange={(e) => setCode(e.target.value)}>
            <option value="">Choose a place</option>
            {CATALOG[kind].map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select>
        </label>
        <label className="block min-w-0">
          <span className={LABEL}>When</span>
          <select data-plan-field="precision" value={precision} disabled={busy} className={FIELD}
            onChange={(e) => setPrecision(e.target.value === 'month' ? 'month' : 'day')}>
            <option value="day">Exact day</option>
            <option value="month">Month</option>
          </select>
        </label>
        {precision === 'day' ? (
          <label className="block min-w-0">
            <span className={LABEL}>Day</span>
            <input type="date" data-plan-field="day" value={day} min={today} disabled={busy} required className={FIELD}
              onChange={(e) => setDay(e.target.value)} />
          </label>
        ) : (
          <div className="min-w-0">
            <span className={LABEL}>Month</span>
            <div className="flex gap-2">
              <select data-plan-field="month" value={month} disabled={busy} required aria-label="Month" className={`${FIELD} flex-1`}
                onChange={(e) => setMonth(e.target.value)}>
                <option value="">Month</option>
                {MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>)}
              </select>
              <input data-plan-field="year" value={year} disabled={busy} required aria-label="Year" inputMode="numeric" maxLength={4} placeholder="YYYY"
                className={`${FIELD} w-24 flex-none`} onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, ''))} />
            </div>
          </div>
        )}
      </div>
      <fieldset className="min-w-0">
        <legend className={LABEL}>Who is going</legend>
        <div className="mt-1 flex flex-wrap gap-x-4">
          {members.map((m) => (
            <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm text-gray-700 sm:min-h-0 sm:py-1">
              <input type="checkbox" data-plan-member={m.id} checked={chosen.has(m.id)} disabled={busy}
                onChange={(e) => toggle(m.id, e.target.checked)} className="h-5 w-5 text-base sm:text-sm disabled:opacity-50" />
              {m.displayName}
            </label>
          ))}
        </div>
      </fieldset>
      {error ? <p data-plan-error="" className="text-red-500 text-sm">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" data-plan-submit="" disabled={!ready || busy}
          className="min-h-11 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50 sm:min-h-0">
          {busy ? 'Saving…' : plan ? 'Save plan' : 'Add plan'}
        </button>
        <button type="button" data-plan-cancel="" disabled={busy} onClick={onDone}
          className="min-h-11 px-3 py-2 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">
          Cancel
        </button>
      </div>
    </form>
  );
}
