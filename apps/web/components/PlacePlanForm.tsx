'use client';

// Place plans (PL2) — the Add plan / Edit form on /places (SPEC.md P15), and the one request helper the
// plan controls share.
//
// THE FIELDS. The place (PlacePlanPlace: a kind and a place from that kind's catalog, in the catalog's
// own alphabetical order, reset when the kind changes so a state code can never ride along into the
// country list; or, since PL2a, a typed place name and the country or US state it is in); "Exact day" or
// "Month"; then the date; then one checkbox per member. A new plan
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
// A TYPED PLACE (PL2a, SPEC.md Q11). An edit opens in the mode the stored plan is in (a plan with a
// `name` is typed) and can switch; switching clears the chosen place, so a code picked in one mode is
// never sent from the other, and a National park kind falls back to Country because a park cannot be a
// parent. The request carries `name` only in the typed mode, so switching an edit to the list sends no
// name and the route clears the stored one. The name is sent as typed and the contract normalises it;
// submit stays disabled only while the name is blank (nothing but whitespace), so a name the route
// refuses for another reason, too long for instance, comes back as its own sentence.
//
// THE TRIP (PL2b, SPEC.md Q6, Q7, Q9). An optional Trip select, "No trip" first and chosen on a new plan.
// The page hands in the trips that have not ended (the store's read); they are ordered here by the form's
// current date with the contract's `orderTripOptions`, so changing the date reorders the list and never
// changes the choice. A plan whose stored trip is not among them (it has since ended) shows that trip by
// name as the selected FIRST option, so saving without touching the field keeps the link: the route
// exempts a trip equal to the stored one. A PUT replaces the whole plan and a PUT without `tripId`
// unlinks it, so an edit ALWAYS sends `tripId`, the stored one unless the field was changed; a new plan
// sends it only when a trip was chosen, so its body is PL2's otherwise. When the trips failed to load
// the field is one sentence instead of an empty select that would read as "no trips", and the body still
// carries the stored trip: a failed load never unlinks. The trip's name is text, never markup.
//
// SAVING. The form is disabled and says "Saving…" while the request and the refresh that follows it are
// in flight; a refusal shows the route's sentence inline in red (the duplicate sentence included) and
// keeps what was typed; a success refreshes the page and closes the form.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { PlaceKind, PlaceMember } from '@b8/contracts/places';
import { orderTripOptions, parsePlanDate, type PlacePlan, type PlanTripOption } from '@b8/contracts/placePlans';
import type { ApiResponse } from '@b8/contracts/types';
import PlacePlanPlace, { type PlanPlaceMode } from './PlacePlanPlace';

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

/** Any Unicode whitespace, so a name of only no-break or ideographic spaces counts as blank too. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';

export default function PlacePlanForm({ today, members, plan, defaultMemberIds, trips = null, onDone }: {
  /** The server's today, 'YYYY-MM-DD'. */
  today: string;
  members: readonly PlaceMember[];
  /** The plan being edited; absent for a new one. */
  plan?: PlacePlan;
  /** The members checked on a new plan. */
  defaultMemberIds: readonly number[];
  /** The trips that have not ended (the store's read), or `null` when that read failed. */
  trips?: readonly PlanTripOption[] | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const initial = plan ? parsePlanDate(plan.date) : null;
  const [mode, setMode] = useState<PlanPlaceMode>(plan?.name === undefined ? 'catalog' : 'typed');
  const [kind, setKind] = useState<PlaceKind>(plan?.kind ?? 'country');
  const [code, setCode] = useState(plan?.code ?? '');
  const [name, setName] = useState(plan?.name ?? '');
  const [precision, setPrecision] = useState(initial?.precision ?? 'day');
  const [day, setDay] = useState(initial?.precision === 'day' ? plan!.date : '');
  const [month, setMonth] = useState(initial?.precision === 'month' ? plan!.date.slice(5, 7) : '');
  const [year, setYear] = useState(initial ? plan!.date.slice(0, 4) : today.slice(0, 4));
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set(plan?.memberIds ?? defaultMemberIds));
  const [tripId, setTripId] = useState<number | null>(plan?.trip?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const date = precision === 'day' ? day : month !== '' && /^[0-9]{4}$/.test(year) ? `${year}-${month}` : '';
  const nameBlank = name.replace(WHITE_SPACE, '') === '';
  const tripOptions = trips === null ? [] : orderTripOptions(trips, date === '' ? null : date);
  const heldTrip = plan?.trip !== undefined && !tripOptions.some((t) => t.id === plan.trip!.id) ? plan.trip : null;
  const ready = code !== '' && date !== '' && chosen.size > 0 && (mode === 'catalog' || !nameBlank);

  function switchMode(next: PlanPlaceMode) {
    setMode(next);
    setCode('');
    if (next === 'typed' && kind === 'park') setKind('country');
  }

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
    const memberIds = [...chosen].sort((a, b) => a - b);
    const body = mode === 'typed' ? { kind, code, name, date, memberIds } : { kind, code, date, memberIds };
    const sent = plan || tripId !== null ? { ...body, tripId } : body;
    try {
      await planRequest(plan ? 'PUT' : 'POST', plan ? `/api/v1/places/plans/${plan.id}` : '/api/v1/places/plans', sent);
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
        <PlacePlanPlace mode={mode} kind={kind} code={code} name={name} busy={busy}
          onMode={switchMode} onKind={setKind} onCode={setCode} onName={setName} />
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
      <div className="min-w-0 sm:w-1/2 sm:pr-1.5">
        {trips === null ? (
          <>
            <span className={LABEL}>Trip</span>
            <p data-plan-trips-error="" className="mt-1 text-red-500 text-sm">Trips could not be loaded.</p>
          </>
        ) : (
          <label className="block min-w-0">
            <span className={LABEL}>Trip</span>
            <select data-plan-field="trip" value={tripId === null ? '' : String(tripId)} disabled={busy} className={`${FIELD} min-h-11 sm:min-h-0`}
              onChange={(e) => setTripId(e.target.value === '' ? null : Number(e.target.value))}>
              {heldTrip ? <option value={String(heldTrip.id)}>{heldTrip.name}</option> : null}
              <option value="">No trip</option>
              {tripOptions.map((t) => <option key={t.id} value={String(t.id)}>{`${t.name} · ${t.periodLabel}`}</option>)}
            </select>
          </label>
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
