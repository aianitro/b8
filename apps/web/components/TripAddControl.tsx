'use client';

// Trips (TR1a) — the one Add control on the /trips tab row and the form it opens. A new trip opens
// its own page at once, because the next thing anyone does with a trip is plan its lines.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { TripDetail } from '@b8/contracts/trips';
import { TRIP_ADD_STYLE, tripRequest } from '@/lib/tripsClient';
import TripForm, { budgetForRequest } from './TripForm';

export function TripAddButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} title="Add trip" className={TRIP_ADD_STYLE}>
      <Plus size={14} />
      Add
    </button>
  );
}

export function TripAddForm({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  return (
    <TripForm
      initial={{ name: '', note: '', precision: 'month', start: '', end: '', budget: '' }}
      submitLabel="Add trip"
      onCancel={onClose}
      onSubmit={async (v) => {
        const trip = await tripRequest<TripDetail>('POST', '/api/v1/trips', {
          name: v.name, note: v.note, precision: v.precision, start: v.start, end: v.end, budget: budgetForRequest(v.budget),
        });
        router.push(`/travel/${trip.id}`);
      }}
    />
  );
}

/** The tab row's right end and the form below it, as one client island. */
export default function TripAddControl({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div data-header="tabs" className="mb-4 flex items-center justify-between gap-2">
        {children}
        <div className="shrink-0"><TripAddButton open={open} onToggle={() => setOpen((o) => !o)} /></div>
      </div>
      {open && <TripAddForm onClose={() => setOpen(false)} />}
    </>
  );
}
