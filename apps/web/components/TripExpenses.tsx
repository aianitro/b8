'use client';

// Travel (owner 2026-12-30, tweak lane) — the money side of /travel/[id] is optional. An item with no budget, no planned
// line and no linked charge (most past trips, every converted visit) does not open on four empty money sections; it shows
// one quiet "Expenses" row with a "Track expenses" button that reveals them (figures, Planned, Charges, Suggested, Add
// charges). The rule is the list's `showsMoney`, so an item that shows money in the list opens with its sections here.
// When the date window already holds Travel charges waiting for a trip, the closed row says how many, so nothing is hidden
// silently. Opening is per visit, not stored: adding a line or linking a charge makes the item carry money, and from then
// on it always opens.

import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { TRIP_ADD_STYLE } from '@/lib/tripsClient';

export default function TripExpenses({ startOpen, suggestionCount, children }: {
  startOpen: boolean; suggestionCount: number; children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  if (open) return <>{children}</>;
  return (
    <section data-expenses-closed="" className="mb-8 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Expenses</h2>
        <p className="text-xs text-gray-400">
          {suggestionCount > 0
            ? `Not tracked. ${suggestionCount} Travel charge${suggestionCount === 1 ? '' : 's'} near these dates could be added.`
            : 'Not tracked for this trip.'}
        </p>
      </div>
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className={`${TRIP_ADD_STYLE} shrink-0`}>
        <Plus size={14} /> Track expenses
      </button>
    </section>
  );
}
