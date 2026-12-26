'use client';

// Travel (TV1b) — the Upcoming | Past tab row of /travel with the app's outlined Add control at its right end, and the
// travel item form it opens (`TripItemForm`). A new item opens its own page at once, because the next thing anyone does
// with one is add its lines or its charges. The tabs themselves are server-rendered links passed in as children.

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { TRIP_ADD_STYLE } from '@/lib/tripsClient';
import TripItemForm, { type FormMember } from './TripItemForm';

export default function TripItemAddControl({ members, today, children }: {
  members: readonly FormMember[];
  today: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div data-header="tabs" className="mb-4 flex items-center justify-between gap-2">
        {children}
        <div className="shrink-0">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Add a travel item" data-item-add=""
            className={`${TRIP_ADD_STYLE} min-h-11 sm:min-h-0`}>
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>
      {open && <TripItemForm item={null} members={members} today={today} onDone={() => setOpen(false)} />}
    </>
  );
}
