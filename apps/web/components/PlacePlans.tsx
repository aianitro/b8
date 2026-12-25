'use client';

// Place plans (PL2) — the Planned section of /places (SPEC.md Goal, D3): an "Add plan" control in its
// header, then "Did you go?" (the plans whose date has passed, oldest first, each with Yes and Remove)
// only when there is one, then Upcoming (soonest first). The page hands in the plans already filtered by
// the Show switch (`plansForWho`) and in the server's order; this splits them with `groupPlans` against
// the server's `today` and draws them. It filters and counts nothing itself (PL2-UI4).
//
// TRIPS (PL2b). The page also hands in the trips the plan form may offer (`loadTripOptions`), or `null`
// when that read failed; they go to the Add form and to every row's Edit form unchanged. A linked row
// shows its trip as a link (PlacePlanRow); an unlinked row is drawn exactly as before.
//
// FARE WATCHING (FW1). The page may also hand in `fares`: the household's fare settings and a summary per
// watched plan (`loadFareSummaries`), or nothing when that read failed. Each row then gets its own entry
// (the plan's summary, or `null` for an unwatched plan) and draws its fare line; with no `fares` no row
// gets one, so the section's markup is exactly PL2b's (PL2a-UI6).
//
// NOTHING PLANNED is one sentence with the next action, never an empty box and never a "0".
//
// The Add control is the app's outlined Add style (CategoryManager, LoyaltyAddPanel, TripAddControl), which is
// written in slate while the rest of /places is gray: the two are one step apart and the Add style is
// the app's single shared look for the control, so it wins here.

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { PlaceMember } from '@b8/contracts/places';
import type { PlacePlan, PlanTripOption } from '@b8/contracts/placePlans';
import type { FareSettingsResponse, FareSummaries } from '@b8/contracts/fares';
import { groupPlans } from '@/lib/places/planPins';
import PlacePlanForm from './PlacePlanForm';
import PlacePlanRow from './PlacePlanRow';

const ADD_STYLE = 'flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors';

export default function PlacePlans({ today, plans, members, trips = null, fares = null, who }: {
  /** The server's today, 'YYYY-MM-DD'. */
  today: string;
  /** The plans to list, already filtered for `who`, in the server's order. */
  plans: readonly PlacePlan[];
  members: readonly PlaceMember[];
  /** The trips that have not ended, for the Trip field, or `null` when they could not be loaded. */
  trips?: readonly PlanTripOption[] | null;
  /** The fare settings and the summary of each watched plan, or `null` when absent or not loaded (FW1). */
  fares?: { settings: FareSettingsResponse; summaries: FareSummaries } | null;
  /** The focused member, resolved by the page, or `null` for Everyone. */
  who: number | null;
}) {
  const [adding, setAdding] = useState(false);
  const { past, upcoming } = groupPlans(plans, today);
  const row = (plan: PlacePlan, isPast: boolean) => (
    <PlacePlanRow key={plan.id} plan={plan} past={isPast} today={today} members={members} trips={trips}
      fare={fares === null ? undefined : { settings: fares.settings, summary: fares.summaries[String(plan.id)] ?? null }} />
  );
  return (
    <section data-plans="" aria-labelledby="plans-heading" className="mb-6 rounded-xl border border-gray-200 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="plans-heading" className="text-lg font-semibold text-gray-900">Planned</h2>
        <button type="button" data-plan-add="" onClick={() => setAdding((open) => !open)} aria-expanded={adding} title="Add plan"
          className={`${ADD_STYLE} min-h-11 sm:min-h-0`}>
          <Plus size={14} />
          Add plan
        </button>
      </div>
      {adding ? (
        <PlacePlanForm today={today} members={members} defaultMemberIds={who === null ? members.map((m) => m.id) : [who]} trips={trips} onDone={() => setAdding(false)} />
      ) : null}
      {plans.length === 0 ? (
        <p data-plans-empty="" className="text-sm text-gray-400">Nothing planned yet. Add a plan to see it on the map.</p>
      ) : (
        <>
          {past.length > 0 ? (
            <div data-plans-past="" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <h3 className="text-sm font-semibold text-amber-800">Did you go?</h3>
              <ul>{past.map((p) => row(p, true))}</ul>
            </div>
          ) : null}
          {upcoming.length > 0 ? (
            <div data-plans-upcoming="">
              <h3 className="text-xs font-medium uppercase tracking-wide text-gray-400">Upcoming</h3>
              <ul>{upcoming.map((p) => row(p, false))}</ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
