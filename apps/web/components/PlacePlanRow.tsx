'use client';

// Place plans (PL2) — one plan in the Planned section: its date ("12 Mar 2027" or "Mar 2027", the
// contract's `formatPlanDate`), the place's name, and one colour dot per member of the plan, every
// member even when the Show switch focuses one (SPEC.md P10). Each dot is named for assistive
// technology with the member's name, since the colour alone says nothing to a screen reader. Every
// button's accessible name names the place too ("Edit the plan for Japan"), starting from its visible
// word, so a screen-reader list of buttons is not a column of identical "Remove"s.
//
// TWO SETS OF ACTIONS. An upcoming plan has Edit and Remove. A past plan (the "Did you go?" group) has
// Yes and Remove and no Edit, because a PUT of a past date is refused (P5). Yes is one tap: it records a
// visit, which is not destructive (P16). Remove always goes through a confirmation rendered in the row
// and held in state, never a browser dialog, and sends nothing until it is confirmed.
//
// TWO LINES ON A PHONE (G2 return). Below `sm` the date and the name share the first line and the dots
// and the actions the second, so the name gets the whole width less the date and wraps only between
// words (normal wrapping, never break-all or anywhere: "Austr|alia" was the defect); from `sm` up it
// is one line, date, name, dots, actions, as before. The actions keep their 44 px targets either way.
//
// A TYPED PLACE (PL2a, SPEC.md Q10). The place text is the contract's `planPlaceLabel`: "Kyoto, Japan"
// for a free-form plan, the catalog name for a catalog plan, so the row, every button's accessible name
// and the edit form agree on one label. The typed name is rendered as text by React like every other
// string, never as markup. A free-form row's place element carries `data-plan-name` and `break-words`:
// a long name wraps between words, and an unbroken one (a typed name has no catalog to bound its words)
// breaks inside itself only because it is wider than the line, instead of widening a phone page. A
// catalog row gets neither, so its markup is exactly PL2's (PL2a-UI6).
//
// A LINKED PLAN (PL2b, SPEC.md Q2). A plan with a `trip` gets one more line under the date and the place:
// the word "Trip" and the trip's current name as the one link to /trips/<id>, indented to the place's
// column. It is a plain link outside every button, so a tap on it never edits or removes; the name is
// visible text only (never an aria-label or title) and carries `break-words`, so an unbroken 80-character
// name wraps instead of widening a phone page. An unlinked row renders no extra node at all, so its
// markup is byte-identical to PL2a's (PL2a-UI6). The Edit form gets the trips so it can keep the link.
//
// A FARE LINE (FW1). When the page passes `fare`, an upcoming row draws `FareWatchSummary` under the
// place: the current fare, its age and the Deal mark for a watched plan, and the button that opens the
// fare dialog. It is its own component so this file's buttons and fields stay PL2's. A past row draws
// none (a past plan cannot be watched), and with no `fare` the row renders no extra node at all, so its
// markup is byte-identical to PL2b's (PL2a-UI6).
//
// THE STORED VALUE IS THE SERVER'S. After a write the page refreshes and the row comes back from the
// server (or does not, once removed or marked); while the request and the refresh are in flight the
// row's controls are disabled and say "Saving…". A refusal shows the route's sentence inline in red.

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PIN_PALETTE, type PlaceMember } from '@b8/contracts/places';
import { formatPlanDate, planPlaceLabel, type PlacePlan, type PlanTripOption } from '@b8/contracts/placePlans';
import type { FareSettingsResponse, FareSummary } from '@b8/contracts/fares';
import PlacePlanForm, { planRequest } from './PlacePlanForm';
import FareWatchSummary from './FareWatchSummary';

const BUTTON = 'min-h-11 px-2 text-xs sm:min-h-0 sm:py-1 disabled:opacity-50';

export default function PlacePlanRow({ plan, past, today, members, trips = null, fare }: {
  plan: PlacePlan;
  /** Whether the plan is in the "Did you go?" group. */
  past: boolean;
  today: string;
  members: readonly PlaceMember[];
  /** The trips the Edit form may offer, or `null` when they could not be loaded. */
  trips?: readonly PlanTripOption[] | null;
  /** The fare settings and this plan's summary (`null` when unwatched), or absent for no fare line (FW1). */
  fare?: { settings: FareSettingsResponse; summary: FareSummary | null };
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Read synchronously: a second tap in the same frame must not send a second request.
  const inFlight = useRef(false);
  const busy = saving || refreshing;
  const byId = new Map(members.map((m) => [m.id, m]));
  const place = planPlaceLabel(plan) ?? plan.code;
  const named = plan.name !== undefined;

  async function send(method: 'POST' | 'DELETE', path: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await planRequest(method, path);
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      inFlight.current = false;
      setSaving(false);
      setRemoving(false);
    }
  }

  if (editing) {
    return (
      <li data-plan-row={plan.id} data-plan-group="upcoming" className="py-2">
        <PlacePlanForm today={today} members={members} plan={plan} defaultMemberIds={plan.memberIds} trips={trips} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li data-plan-row={plan.id} data-plan-group={past ? 'past' : 'upcoming'} className="border-b border-gray-100 py-2 last:border-0">
      <div className="flex flex-col gap-y-1 sm:flex-row sm:items-center sm:gap-x-3">
        <div className="flex min-w-0 flex-1 items-baseline gap-x-3">
          <span data-plan-date="" className="w-24 shrink-0 text-sm tabular-nums text-gray-500">{formatPlanDate(plan.date)}</span>
          <span data-plan-place="" data-plan-name={named ? plan.name : undefined}
            className={`min-w-0 flex-1 text-sm text-gray-900${named ? ' break-words' : ''}`}>{place}</span>
        </div>
        <div data-plan-meta="" className="flex items-center justify-between gap-x-3 sm:justify-end">
        <span className="flex items-center gap-1">
          {plan.memberIds.map((id) => {
            const member = byId.get(id);
            if (!member) return null;
            const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
            return <span key={id} data-plan-dot={id} role="img" aria-label={member.displayName} title={member.displayName}
              style={{ backgroundColor: colour.hex }} className="inline-block h-3 w-3 rounded-full" />;
          })}
        </span>
        <span className="flex items-center gap-1">
          {past ? (
            <button type="button" data-plan-yes="" aria-label={`Yes, we went to ${place}`} disabled={busy || removing} onClick={() => send('POST', `/api/v1/places/plans/${plan.id}/visited`)}
              className={`${BUTTON} font-medium text-blue-600 hover:text-blue-800`}>Yes</button>
          ) : (
            <button type="button" data-plan-edit="" aria-label={`Edit the plan for ${place}`} disabled={busy || removing} onClick={() => setEditing(true)}
              className={`${BUTTON} text-gray-500 hover:text-gray-800`}>Edit</button>
          )}
          <button type="button" data-plan-remove="" aria-label={`Remove the plan for ${place}`} disabled={busy || removing} onClick={() => setRemoving(true)}
            className={`${BUTTON} text-red-400 hover:text-red-600`}>Remove</button>
          {busy ? <span className="text-xs text-gray-400">Saving…</span> : null}
        </span>
        </div>
      </div>
      {plan.trip ? (
        <p data-plan-trip-line="" className="min-w-0 pl-[6.75rem] text-xs text-gray-400">
          Trip{' '}
          <Link data-plan-trip="" href={`/travel/${plan.trip.id}`} className="break-words text-blue-600 hover:text-blue-800">{plan.trip.name}</Link>
        </p>
      ) : null}
      {fare !== undefined && !past ? <FareWatchSummary planId={plan.id} place={place} summary={fare.summary} settings={fare.settings} /> : null}
      {removing ? (
        <div data-plan-remove-ask={plan.id} className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span>Remove this plan?</span>
          <button type="button" data-plan-remove-confirm="" aria-label={`Confirm: remove the plan for ${place}`} disabled={busy} onClick={() => send('DELETE', `/api/v1/places/plans/${plan.id}`)}
            className={`${BUTTON} text-red-400 hover:text-red-600`}>Remove</button>
          <button type="button" data-plan-remove-cancel="" aria-label={`Keep the plan for ${place}`} disabled={busy} onClick={() => setRemoving(false)}
            className={`${BUTTON} text-gray-500 hover:text-gray-700`}>Keep</button>
        </div>
      ) : null}
      {error ? <p className="text-red-500 text-sm">{error}</p> : null}
    </li>
  );
}
