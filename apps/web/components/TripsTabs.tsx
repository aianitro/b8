// Trips (TR1a) — the two tabs of /trips, Upcoming and Past, drawn as /travel draws its tabs: a
// segmented control of links. The open tab is the URL's (`?tab=`), never component state, so a
// reload and a `router.refresh()` after an edit stay on it. The chosen roll-up year rides along.
//
// TV1b: the tabs are the Travel page's Upcoming and Past. With `map` given they also keep the map view and the `who`
// focus (`travelHref`), so switching tab does not drop the person the map is focused on.

import Link from 'next/link';
import type { TripTab } from '@b8/contracts/trips';
import type { PlaceMapView } from '@b8/contracts/places';
import { travelHref } from '@/lib/travel/travelPage';

const LABEL: Record<TripTab, string> = { upcoming: 'Upcoming', past: 'Past' };

export default function TripsTabs({ tab, year, map, who = null }: { tab: TripTab; year: number; map?: PlaceMapView; who?: number | null }) {
  const href = (t: TripTab) => (map === undefined ? `/travel?tab=${t}&year=${year}` : travelHref({ map, tab: t, year, who }));
  return (
    <nav aria-label="Travel items" className="inline-grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
      {(['upcoming', 'past'] as const).map((t) => (
        <Link key={t} href={href(t)} data-tab={t} aria-current={t === tab ? 'page' : undefined}
          className={`flex min-h-11 sm:min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium ${t === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
          {LABEL[t]}
        </Link>
      ))}
    </nav>
  );
}
