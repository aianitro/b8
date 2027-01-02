'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R3, Q8, Q9, Q11) — the item's dates, edited where they are
// read. The period line is a button named "Edit dates" that shows the period's label ("Date unknown — add dates" for an
// undated item, so the label text the page always had is still there). It opens a panel holding the item form's own period
// controls (`TripPeriodFields`): a popover under the button on a desktop, a bottom sheet below `sm`.
//
// SAVED ONLY BY APPLY. Typing in the panel changes nothing on the server; Cancel, Esc and a tap outside close it and send
// nothing (SPEC negative control 3). Apply on an unchanged period closes it and sends nothing (Q9); Apply on a month or year
// whose To is still being typed is disabled (TR1u G3 N4). Apply sends the three period keys and nothing else
// (`periodSave`): the server clears the visit dates the new period leaves outside it, and before Apply the panel names how
// many that will be (`staleDateCount`, the server's rule through the form's own bounds), so nothing is cleared silently.
// TR1ay (R10): when that clearing would leave a repeated city's copy undated beside a sibling, the server merges the copies
// (`cityMergePlan`); the panel says how many disappear in a second sentence of its own (`cityMergeCount`), same predicate.
//
// "No date" is offered only where `offersNoDate` allows: never on a pending "Did you go?" item, whose undating the server
// refuses. The panel is a `role="dialog"`: focus moves into it on open and back to the button on close.

import { useEffect, useRef, useState } from 'react';
import type { TripDetail } from '@b8/contracts/trips';
import { offersNoDate } from '@/lib/travel/travelPage';
import { cityMergeCount, periodDraftOf, periodSave, staleDateCount, staleDateSentence, type PeriodDraft } from '@/lib/travel/inlineEdit';
import { cityMergeSentence } from '@/lib/travel/cityRepeats';
import TripPeriodFields from './TripPeriodFields';

const BUTTON = 'min-h-11 rounded-lg px-4 text-sm disabled:opacity-50 sm:min-h-0 sm:py-1.5';

export default function TripDatesEdit({ trip, today, onApply, onPhoto = false }: {
  trip: TripDetail;
  /** Postgres's today, 'YYYY-MM-DD', read by the page. */
  today: string;
  onApply: (draft: PeriodDraft) => void;
  /**
   * TR1ag: the line sits on the cover photo (white text over a dark scrim), so its hover and its "add dates" hint use light
   * tones instead of the grey-on-white ones. Off by default, which renders exactly the classes this button always had.
   */
  onPhoto?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!open && refocus.current) { refocus.current = false; trigger.current?.focus(); }
  }, [open]);

  function close() {
    refocus.current = true;
    setOpen(false);
  }

  return (
    <span className="relative inline-flex min-w-0">
      <button ref={trigger} type="button" aria-label="Edit dates" title="Edit dates" aria-haspopup="dialog" aria-expanded={open} data-item-dates=""
        onClick={() => (open ? close() : setOpen(true))}
        className={onPhoto
          ? 'min-h-11 min-w-0 rounded-md text-left break-words hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:min-h-0'
          : 'min-h-11 min-w-0 rounded-md text-left break-words hover:bg-gray-50 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0'}>
        {trip.periodLabel}
        {trip.precision === null ? <span className={onPhoto ? 'text-white/75' : 'text-gray-400'}> — add dates</span> : null}
      </button>
      {open ? <DatesPanel trip={trip} today={today} onClose={close} onApply={(d) => { close(); onApply(d); }} trigger={trigger} /> : null}
    </span>
  );
}

function DatesPanel({ trip, today, onClose, onApply, trigger }: {
  trip: TripDetail; today: string; onClose: () => void; onApply: (draft: PeriodDraft) => void;
  trigger: React.RefObject<HTMLButtonElement | null>;
}) {
  const [draft, setDraft] = useState<PeriodDraft>(() => periodDraftOf(trip));
  const panel = useRef<HTMLDivElement>(null);
  const outcome = periodSave(trip, draft, today);
  const stale = staleDateCount(trip, draft, today);
  // TR1ay (R10): the copies of repeated cities that clearing would leave undated beside a sibling merge; said separately.
  const merging = cityMergeCount(trip, draft, today);

  // The latest `onClose` without re-running the mount effect below (which would move focus back on every keystroke).
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input, select, button')?.focus();
    // A press outside the panel (and outside its own button, which toggles it) closes it and sends nothing.
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) closeRef.current();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [trigger]);

  return (
    <>
      {/* The bottom sheet's scrim below `sm`; a press on it is a press outside, which closes the panel. */}
      <span aria-hidden="true" className="fixed inset-0 z-40 bg-gray-900/20 sm:hidden" />
      <div ref={panel} role="dialog" aria-label="Edit dates" data-dates-panel=""
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] space-y-3 overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-4 text-gray-700 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[36rem] sm:max-w-[calc(100vw-4rem)] sm:rounded-xl">
        <TripPeriodFields v={draft} spans={draft.spans} busy={false} noDate={offersNoDate(trip)}
          onPeriod={(patch) => setDraft((cur) => ({ ...cur, ...patch }))}
          onSpans={(spans) => setDraft((cur) => ({ ...cur, spans }))} />
        {stale > 0 ? <p data-stale-dates="" className="text-sm text-amber-600">{staleDateSentence(stale)}</p> : null}
        {merging > 0 ? <p data-city-merge="" className="text-sm text-amber-600">{cityMergeSentence(merging)}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" data-dates-apply="" disabled={outcome.kind === 'notReady' || outcome.kind === 'refused'}
            onClick={() => (outcome.kind === 'save' ? onApply(draft) : onClose())}
            className={`${BUTTON} bg-gray-900 text-white hover:bg-gray-700`}>Apply</button>
          <button type="button" data-dates-cancel="" onClick={onClose} className={`${BUTTON} text-gray-500 hover:text-gray-800`}>Cancel</button>
        </div>
      </div>
    </>
  );
}
