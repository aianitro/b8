// Trips (TR1a) — the two tabs of /trips, Upcoming and Past, drawn as /travel draws its tabs: a
// segmented control of links. The open tab is the URL's (`?tab=`), never component state, so a
// reload and a `router.refresh()` after an edit stay on it. The chosen roll-up year rides along.
//
// TV1b: the tabs are the Travel page's Upcoming and Past. With `map` given they also keep the map view and the `who`
// focus (`travelHref`), so switching tab does not drop the person the map is focused on.
//
// TR1j (plan/tasks/TR1j-travel-year-filter/SPEC.md D6, D7): the year is also the lists' filter, and `null` is All years,
// which the tabs carry as no `year` at all. Given `years`, the Year select is drawn beside the tabs, one option per year
// plus "All years" first, each option's destination built here by the same `travelHref` as the tabs, so the two can
// never disagree. Without `years` (the existing callers, and the page when its list failed to load) the markup is the
// tabs alone, exactly as before. The row wraps rather than overflowing a 390 px screen.
//
// Owner 2026-12-27: a third tab, All (both lists), and a slimmer control: 2 px track, short text-xs pills on desktop.
// Owner 2026-12-28: the Year select comes first, the three tabs after it.
// Owner 2026-12-28, later: `tabs` says which tabs to draw (`listViewFor`): Ongoing joins them only when something is
// under way, and `null` (a year other than the current one) draws the Year select alone, no switch.

import Link from 'next/link';
import type { PlaceMapView } from '@b8/contracts/places';
import { travelHref, type TravelTab } from '@/lib/travel/travelPage';
import TravelYearSelect from './TravelYearSelect';

const LABEL: Record<TravelTab, string> = { upcoming: 'Upcoming', ongoing: 'Ongoing', past: 'Past', all: 'All' };
const DEFAULT_TABS: readonly TravelTab[] = ['upcoming', 'past', 'all'];

export default function TripsTabs({ tab, tabs: shown = DEFAULT_TABS, year, map, who = null, years }: {
  tab: TravelTab;
  /** The tabs to draw, in order; `null` draws no switch (the Year select alone). Omitted: Upcoming, Past, All. */
  tabs?: readonly TravelTab[] | null;
  /** The chosen year, or `null` for All years. */
  year: number | null;
  map?: PlaceMapView;
  who?: number | null;
  /** The years the Year select offers (`yearChoices`), newest first; omitted, no select is drawn. */
  years?: readonly number[];
}) {
  const href = (t: TravelTab) => (map === undefined
    ? (year === null ? `/travel?tab=${t}` : `/travel?tab=${t}&year=${year}`)
    : travelHref({ map, tab: t, year, who }));
  const tabs = shown === null ? null : (
    <nav aria-label="Travel items" className="inline-flex rounded-lg bg-gray-100 p-0.5">
      {shown.map((t) => (
        <Link key={t} href={href(t)} data-tab={t} aria-current={t === tab ? 'page' : undefined}
          className={`flex min-h-11 sm:min-h-7 items-center justify-center rounded-md px-3 sm:px-2.5 text-sm sm:text-xs font-medium transition-colors ${t === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
          {LABEL[t]}
        </Link>
      ))}
    </nav>
  );
  if (years === undefined) return tabs;
  // Without a switch the select's links still carry the URL's tab, so the current year opens on it again.
  const at = map ?? 'world';
  const options = [null, ...years].map((y) => ({ year: y, href: travelHref({ map: at, tab, year: y, who }) }));
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {/* Keyed by the year so the uncommitted choice of an old page never outlives the navigation it started. */}
      <TravelYearSelect key={year ?? 'all'} year={year} options={options} />
      {tabs}
    </div>
  );
}
