export const dynamic = 'force-dynamic';

// Trips (TR1a) — /trips: the household's trips in two tabs, Upcoming and Past, and the year roll-up
// beside the Travel budget.
//
// THE TAB IS THE URL'S. `?tab=past` opens Past; anything else — absent, empty, repeated, unknown —
// opens Upcoming (the API route refuses an unknown tab; a page has nobody to refuse to). The tab of a
// trip is decided against TODAY ON POSTGRES'S CALENDAR, read here with `CURRENT_DATE`, never from a
// JS clock, so the page and the API cannot disagree about which tab a trip is on.
//
// NUMERIC-ONLY for the gift surface check: trip names and the household's own estimates, and the
// actual figures this viewer may see — no ledger row's text.

import db from '@/lib/db';
import { pageViewer } from '@/lib/giftViewer';
import { listTrips, rollup } from '@/lib/tripsStore';
import { defaultRollupYear } from '@/lib/domain/trips';
import { TripRollupQuerySchema, type TripTab } from '@b8/contracts/trips';
import TripsTabs from '@/components/TripsTabs';
import TripsList from '@/components/TripsList';
import TripRollup from '@/components/TripRollup';
import TripAddControl from '@/components/TripAddControl';

type PageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export default async function TripsPage({ searchParams }: PageProps = {}) {
  const params = (await searchParams) ?? {};
  const tab: TripTab = params.tab === 'past' ? 'past' : 'upcoming';
  const [viewer, today] = await Promise.all([
    pageViewer('/trips'),
    db.query<{ d: string }>('SELECT CURRENT_DATE::text AS d').then((r) => r.rows[0].d),
  ]);
  const asked = TripRollupQuerySchema.safeParse({ year: typeof params.year === 'string' ? params.year : undefined });
  const year = asked.success ? asked.data.year : defaultRollupYear(today);
  const [list, roll] = await Promise.all([listTrips(viewer, tab), rollup(year)]);
  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-gray-900">Trips</h1>
        <p className="text-xs text-gray-400 mt-1">Plan a trip as estimates, then put its real charges on it.</p>
      </div>
      <TripAddControl>
        <TripsTabs tab={tab} year={year} />
      </TripAddControl>
      <TripRollup r={roll} tab={tab} />
      <TripsList trips={list.trips} tab={tab} />
    </div>
  );
}
