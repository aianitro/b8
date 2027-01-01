'use client';

// Travel (TV1b) — the Upcoming | Past tab row of /travel with the app's outlined Add control at its right end, and the
// travel item form it opens (`TripItemForm`). A new item opens its own page at once, because the next thing anyone does
// with one is add its lines or its charges. The tabs themselves are server-rendered links passed in as children.
//
// "Plan a trip" from a map tooltip (owner 2026-12-29) arrives as a window event: the form opens (or reopens, fresh)
// with that country or state on it and scrolls into view.
//
// TR1ae: the household history (`newPlaceHistory`, `null` when the list failed) is handed to the form untouched, for its
// first-time marks and badges.

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { TRIP_ADD_STYLE } from '@/lib/tripsClient';
import TripItemForm, { type FormMember } from './TripItemForm';
import { PLAN_PLACE_EVENT, type PlanPlaceDetail } from '@/lib/travel/planEvent';
import { TravelMoneyToggle, TravelSortToggle } from './TravelMoneyToggle';
import type { NewPlaceItem } from '@/lib/travel/newPlaces';

export default function TripItemAddControl({ members, today, history = null, moneyToggle = false, sortToggle = null, children }: {
  members: readonly FormMember[];
  today: string;
  /** TR1ae: the household's travel items, slimmed; `null` (or absent) when the list could not be read. */
  history?: readonly NewPlaceItem[] | null;
  /** Draw the show/hide-budgets icon before Add (the list has at least one row with money). */
  moneyToggle?: boolean;
  /** Draw the date-order icon (the list has two dated rows); `newestFirst` is the served order. `null` draws none. */
  sortToggle?: { newestFirst: boolean } | null;
  /** Drawn at the row's left; /travel passes none since its tabs moved above the map (owner 2026-12-31). */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<{ n: number; place: PlanPlaceDetail } | null>(null);
  const formBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPlan = (e: Event) => {
      const { kind, code } = (e as CustomEvent<PlanPlaceDetail>).detail;
      setPlan((p) => ({ n: (p?.n ?? 0) + 1, place: { kind, code } }));
      setOpen(true);
    };
    window.addEventListener(PLAN_PLACE_EVENT, onPlan);
    return () => window.removeEventListener(PLAN_PLACE_EVENT, onPlan);
  }, []);
  useEffect(() => {
    if (plan !== null) formBox.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [plan]);
  const close = () => { setOpen(false); setPlan(null); };
  return (
    <>
      <div data-header="tabs" className="mb-4 flex items-center justify-between gap-2">
        {children}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {sortToggle !== null ? <TravelSortToggle newestFirst={sortToggle.newestFirst} /> : null}
          {moneyToggle ? <TravelMoneyToggle /> : null}
          <button type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} title="Add a travel item" data-item-add=""
            className={`${TRIP_ADD_STYLE} min-h-11 sm:min-h-0`}>
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>
      <div ref={formBox} className="scroll-mt-4">
        {open && <TripItemForm key={plan?.n ?? 0} item={null} members={members} today={today} onDone={close} history={history}
          initialPlaces={plan === null ? undefined : [plan.place]} />}
      </div>
    </>
  );
}
