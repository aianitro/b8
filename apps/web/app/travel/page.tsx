export const dynamic = 'force-dynamic';

// Travel (TV1b) — /travel: the one Travel page (plan/tasks/TV1-travel-unify/SPEC-TV1b.md, owner decisions D1, D3, D8, D13).
// On top the Places map, fed by the travel items; below it the tabs Upcoming and Past listing those items, a "Date unknown"
// group at the bottom of Past, the year roll-up beside the Travel budget, an Add control, and the button to Nights & Miles.
// There is no visited checklist any more (D3): a past visit is a past item, opened and edited like any trip.
//
// THE URL (Q1). `tab` upcoming|past, `map` world|us, `who` a member id, `year` 2000 to 2100, each resolved by
// `lib/travel/travelPage.ts` with a default for anything else; `bucket` is ignored. The old Nights & Miles tab values
// (`?tab=balances|trips|certificates|inbox`, alone) redirect to `/travel/miles` with every parameter kept, BEFORE anything
// is loaded (307, `redirect` outside every try, so it is never swallowed as a load failure).
//
// TODAY IS POSTGRES'S `CURRENT_DATE`, read here as `/trips` read it; no JS clock decides a tab, a default year or a
// "We already went" offer.
//
// FOUR LOADS, EACH FAILING ON ITS OWN. The map (`loadTravelPageMap`: the derived travel map, exactly what
// `GET /api/v1/travel/map` answers, with the members' names from the same snapshot), the tab's list (`listTrips`, the
// store `GET /api/v1/trips` calls, for this viewer), the roll-up (`rollup`), and the fare settings for the retained home
// airports control. A failed map is one red sentence where the map would be and the lists still render; a failed list
// is its own sentence; a failed roll-up or fare settings draws nothing in its place. Never a zero for a failure. Each
// failure goes to the server log as one fixed JSON line: the error's class and Postgres code, never its message (which
// could quote a stored value), never a member's or an item's name.
//
// WHO (Q8, A0c). The focus is resolved against the map's members. It focuses the map (fill and pins of that member only)
// AND keeps, in both lists, only the items that list that member; an item with nobody is then hidden. The roll-up is the
// household's and is never filtered. The list is re-grouped by `groupForTab` (Past by start day, Q4); the API's own
// order is unchanged.
//
// NUMERIC-ONLY for the gift surface check: item names, places and members, the household's own estimates and the actual
// figures this viewer may see (through the store's eligible charges), never a ledger row's text. The map reads no ledger.
//
// The map component draws the outlines on the server and is the only importer of the geometry (PL1-UI7); the zoom, the
// tooltips and the chips are its client islands, unchanged from /places.

import Link from 'next/link';
import { redirect } from 'next/navigation';
import db from '@/lib/db';
import { pageViewer } from '@/lib/giftViewer';
import { listTrips, rollup } from '@/lib/tripsStore';
import { loadTravelPageMap, type TravelPageMap } from '@/lib/travelStore';
import { loadFareSettings } from '@/lib/fareWatchStore';
import { fareServerFacts } from '@/lib/fareWatch';
import type { FareSettingsResponse } from '@b8/contracts/fares';
import type { TripListResponse, TripRollupResponse } from '@b8/contracts/trips';
import {
  groupForTab, itemsForWho, legacyMilesTarget, resolveTravelParams, resolveTravelWho, type TravelSearchParams,
} from '@/lib/travel/travelPage';
import { travelMembers, travelVisits } from '@/lib/travel/travelMap';
import PlacesMap from '@/components/PlacesMap';
import PlacesMembers from '@/components/PlacesMembers';
import { PlacesMapSwitch } from '@/components/PlacesTabs';
import TripsTabs from '@/components/TripsTabs';
import TripRollup from '@/components/TripRollup';
import TripItemsList from '@/components/TripItemsList';
import TripItemAddControl from '@/components/TripItemAddControl';
import FareHomeAirports from '@/components/FareHomeAirports';

type PageProps = { searchParams?: Promise<TravelSearchParams> };

/** The one fixed failed-load line: the error's class and Postgres code only. */
function logFailure(message: string, err: unknown): void {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
  console.error(JSON.stringify({ level: 'error', scope: 'travel', message, error: err instanceof Error ? err.name : typeof err, code }));
}

export default async function TravelPage({ searchParams }: PageProps = {}) {
  const params = (await searchParams) ?? {};
  const legacy = legacyMilesTarget(params);
  if (legacy !== null) redirect(legacy);
  const [viewer, today] = await Promise.all([
    pageViewer('/travel'),
    db.query<{ d: string }>('SELECT CURRENT_DATE::text AS d').then((r) => r.rows[0].d),
  ]);
  const view = resolveTravelParams(params, today);
  const [mapData, list, roll, fares] = await Promise.all([
    loadTravelPageMap().catch((err: unknown): TravelPageMap | null => { logFailure('travel map load failed', err); return null; }),
    listTrips(viewer, view.tab).catch((err: unknown): TripListResponse | null => { logFailure('travel list load failed', err); return null; }),
    rollup(view.year).catch((err: unknown): TripRollupResponse | null => { logFailure('travel rollup load failed', err); return null; }),
    loadFareSettings(fareServerFacts()).catch((err: unknown): FareSettingsResponse | null => { logFailure('fare settings load failed', err); return null; }),
  ]);
  const members = mapData === null ? [] : travelMembers(mapData.map, mapData.names);
  const who = resolveTravelWho(params, members.map((m) => m.id));
  const listMembers = mapData === null ? [] : mapData.names;
  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-900">Travel</h1>
          <p className="text-xs text-gray-400 mt-1">Where you have been and where you are going, with what each trip costs.</p>
        </div>
        <Link href="/travel/miles" data-miles-link=""
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 sm:min-h-0 sm:py-2">
          Nights &amp; Miles ›
        </Link>
      </div>
      {mapData === null ? (
        <p data-map-error="" className="mb-4 text-red-500 text-sm">Travel could not be loaded. Reload the page to try again.</p>
      ) : (
        <>
          <PlacesMapSwitch map={view.map} bucket="countries" who={who} tab={view.tab} year={view.year} />
          <PlacesMap view={view.map} members={members} visits={travelVisits(mapData.map.facts)} who={who} facts={mapData.map.facts} />
          <PlacesMembers members={members} map={view.map} who={who} tab={view.tab} year={view.year} />
        </>
      )}
      <TripItemAddControl members={listMembers} today={today}>
        <TripsTabs tab={view.tab} year={view.year} map={view.map} who={who} />
      </TripItemAddControl>
      {roll !== null ? <TripRollup r={roll} tab={view.tab} /> : null}
      {list === null ? (
        <p data-list-error="" className="mb-4 text-red-500 text-sm">The list could not be loaded. Reload the page to try again.</p>
      ) : (
        <TripItemsList groups={groupForTab(view.tab, itemsForWho(list.trips, who))} tab={view.tab} members={listMembers} />
      )}
      {fares !== null ? <div className="mt-8"><FareHomeAirports settings={fares} /></div> : null}
    </div>
  );
}
