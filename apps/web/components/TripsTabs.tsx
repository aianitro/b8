// Trips (TR1a) — the two tabs of /trips, Upcoming and Past, drawn as /travel draws its tabs: a
// segmented control of links. The open tab is the URL's (`?tab=`), never component state, so a
// reload and a `router.refresh()` after an edit stay on it. The chosen roll-up year rides along.

import Link from 'next/link';
import type { TripTab } from '@b8/contracts/trips';

const LABEL: Record<TripTab, string> = { upcoming: 'Upcoming', past: 'Past' };

export default function TripsTabs({ tab, year }: { tab: TripTab; year: number }) {
  return (
    <nav aria-label="Trips" className="inline-grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
      {(['upcoming', 'past'] as const).map((t) => (
        <Link key={t} href={`/trips?tab=${t}&year=${year}`} data-tab={t} aria-current={t === tab ? 'page' : undefined}
          className={`flex min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium ${t === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
          {LABEL[t]}
        </Link>
      ))}
    </nav>
  );
}
