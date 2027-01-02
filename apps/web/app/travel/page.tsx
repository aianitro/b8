export const dynamic = 'force-dynamic';

// Travel (TV1b) — /travel: the one Travel page (plan/tasks/TV1-travel-unify/SPEC-TV1b.md, owner decisions D1, D3, D8, D13).
// On top the Places map, fed by the travel items; below it the tabs Upcoming and Past listing those items, a "Date unknown"
// group at the bottom of Past, the year roll-up beside the Travel budget, an Add control, the button to Nights & Miles, and beside it the fare watch icon.
// There is no visited checklist any more (D3): a past visit is a past item, opened and edited like any trip.
//
// THE URL (Q1). `tab` upcoming|ongoing|past|all, `map` world|us, `who` a member id, `year` 2000 to 2100, each resolved by
// `lib/travel/travelPage.ts` with a default for anything else; `bucket` is ignored.
//
// THE YEAR (TR1j, plan/tasks/TR1j-travel-year-filter/SPEC.md). `year` is one shared year: it filters the open list to the
// items whose period OVERLAPS it (a Dec-Jan trip is in both years; an undated one in none) and it is the roll-up's year.
// Absent or invalid, it is All years (`null`): both lists unfiltered and the roll-up neither drawn nor loaded, because a
// roll-up needs a year and the owner did not ask for one. The list's overlap rule and the roll-up's start-year rule differ
// on purpose; the roll-up's footnote says how it counts. The Year select offers the years of the list already loaded, so
// filling it costs no second query. The map ignores `year` entirely. The old Nights & Miles tab values
// (`?tab=balances|trips|certificates|inbox`, alone) redirect to `/travel/miles` with every parameter kept, BEFORE anything
// is loaded (307, `redirect` outside every try, so it is never swallowed as a load failure).
//
// TODAY IS POSTGRES'S `CURRENT_DATE`, read here as `/trips` read it; no JS clock decides a tab or a "We already went"
// offer. Since TR1j it no longer decides a default year: there is none.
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
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R8, R9, R13). Each row says how many countries,
// states and parks on it are someone's first visit, and the Add form badges a place that would be. Both are derived from
// `list.trips`, the household's WHOLE list of both tabs as loaded, before any `who`, year or tab narrowing: an item hidden by
// a filter is still an earlier visit, so computing on the drawn rows would let a filter change the marks. The form gets the
// list only through `newPlaceHistory` (no names, notes or money). A failed list is its own sentence, and the form then gets
// no history and draws no badge.
//
// NUMERIC-ONLY for the gift surface check: item names, places and members, the household's own estimates and the actual
// figures this viewer may see (through the store's eligible charges), never a ledger row's text. The map reads no ledger.
//
// THE HOME CITY (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R13). A house icon beside the fare-watch plane opens the dialog
// that sets the household's one home city (`TravelHomeCity`), where every car trip's Route starts and ends. It is read here on
// the server (`loadTravelHome`, one `travel_settings` row resolved against the bundled list, no ledger table); a failed read
// is one fixed log line and the button with no current value, never a broken page.
//
// The map component draws the outlines on the server and is the only importer of the geometry (PL1-UI7); the zoom, the
// tooltips and the chips are its client islands, unchanged from /places.

import Link from 'next/link';
import { Award } from 'lucide-react';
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
  groupForTab, itemsForTab, itemsForWho, itemsForYear, legacyMilesTarget, listViewFor, resolveTravelParams, resolveTravelWho, showsMoney, yearChoices, type TravelSearchParams,
} from '@/lib/travel/travelPage';
import { travelMembers, travelVisits } from '@/lib/travel/travelMap';
import { firstTimePlaces, newPlaceHistory } from '@/lib/travel/newPlaces';
import PlacesMap from '@/components/PlacesMap';
import PlacesMembers from '@/components/PlacesMembers';
import { PlacesMapSwitch } from '@/components/PlacesTabs';
import { cookies } from 'next/headers';
import { MAP_PREF_COOKIE, mapPref } from '@/lib/places/mapPref';
import { SORT_PREF_COOKIE, YEAR_PREF_COOKIE, sortPref, yearPref } from '@/lib/travel/listPrefs';
import TripsTabs from '@/components/TripsTabs';
import TripRollup from '@/components/TripRollup';
import TripItemsList, { servedNewestFirst } from '@/components/TripItemsList';
import TripItemAddControl from '@/components/TripItemAddControl';
import { TravelMoneyScope } from '@/components/TravelMoneyToggle';
import FareHomeAirports, { FareWatchButton } from '@/components/FareHomeAirports';
import TravelHomeCity from '@/components/TravelHomeCity';
import { loadTravelHome } from '@/lib/travelHomeStore';
import type { TravelHomeResponse } from '@b8/contracts/travelHome';

type PageProps = { searchParams?: Promise<TravelSearchParams> };

/** The one fixed failed-load line: the error's class and Postgres code only. */
function logFailure(message: string, err: unknown): void {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
  console.error(JSON.stringify({ level: 'error', scope: 'travel', message, error: err instanceof Error ? err.name : typeof err, code }));
}

export default async function TravelPage({ searchParams }: PageProps = {}) {
  const asked = (await searchParams) ?? {};
  const legacy = legacyMilesTarget(asked);
  if (legacy !== null) redirect(legacy);
  // The map last picked in this browser (owner 2026-12-31) stands in for an absent `map`; the URL's own value wins.
  // So do the Year select's year and the date order (owner 2026-12-31, `lib/travel/listPrefs.ts`); a URL `year` wins.
  const jar = await cookies();
  const remembered = asked.map === undefined ? mapPref(jar.get(MAP_PREF_COOKIE)?.value) : undefined;
  const rememberedYear = asked.year === undefined ? yearPref(jar.get(YEAR_PREF_COOKIE)?.value) : undefined;
  const params = {
    ...asked,
    ...(remembered === undefined ? {} : { map: remembered }),
    ...(typeof rememberedYear === 'string' ? { year: rememberedYear } : {}),
  };
  const rememberedOrder = sortPref(jar.get(SORT_PREF_COOKIE)?.value) ?? null;
  const [viewer, today] = await Promise.all([
    pageViewer('/travel'),
    db.query<{ d: string }>('SELECT CURRENT_DATE::text AS d').then((r) => r.rows[0].d),
  ]);
  const view = resolveTravelParams(params, today);
  const [mapData, list, roll, fares, home] = await Promise.all([
    loadTravelPageMap().catch((err: unknown): TravelPageMap | null => { logFailure('travel map load failed', err); return null; }),
    // Both lists, Upcoming first, whatever the tab (owner 2026-12-28): the Year select offers every year, a year other
    // than the current one lists everything in it, and Ongoing is cut from Upcoming. `itemsForTab` picks the tab's rows.
    Promise.all([listTrips(viewer, 'upcoming'), listTrips(viewer, 'past')]).then(([u, p]): TripListResponse => ({ ...u, trips: [...u.trips, ...p.trips] })).catch((err: unknown): TripListResponse | null => { logFailure('travel list load failed', err); return null; }),
    // All years draws no roll-up, so it is not loaded either (TR1j D10): no call, rather than a call whose answer is dropped.
    view.year === null
      ? null
      : rollup(view.year).catch((err: unknown): TripRollupResponse | null => { logFailure('travel rollup load failed', err); return null; }),
    loadFareSettings(fareServerFacts()).catch((err: unknown): FareSettingsResponse | null => { logFailure('fare settings load failed', err); return null; }),
    loadTravelHome().catch((err: unknown): TravelHomeResponse => { logFailure('travel home load failed', err); return { home: null }; }),
  ]);
  // Over the whole loaded list (R9), never `forWho` / `forYear` / the tab's rows.
  const newMarks = list === null ? undefined : firstTimePlaces(list.trips);
  const history = list === null ? null : newPlaceHistory(list.trips);
  const members = mapData === null ? [] : travelMembers(mapData.map, mapData.names);
  const who = resolveTravelWho(params, members.map((m) => m.id));
  const listMembers = mapData === null ? [] : mapData.names;
  // `who` first, then the year (TR1j D5): the two are independent filters that never reorder, so the order does not
  // change the rows; it matters only for the select, whose years are the focused person's (D4).
  const forWho = list === null ? null : itemsForWho(list.trips, who);
  const forYear = forWho === null ? null : itemsForYear(forWho, view.year);
  // The switch per year (owner 2026-12-28): drawn for the current year and All years, with Ongoing only when something
  // is under way; any other year has no switch and lists all of it. `view.tab` stays in every link so the tab comes back.
  const listView = listViewFor(view.tab, view.year, forYear ?? [], today);
  const listGroups = forYear === null ? null : groupForTab(listView.tab, itemsForTab(listView.tab, forYear, today));
  const memberChips = <PlacesMembers className="" members={members} map={view.map} who={who} tab={view.tab} year={view.year} />;
  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      {/* The header, laid out as /transactions' (owner 2026-12-27): the title on the left, and on its line, in the
          top-right corner, Nights & Miles (icon, its word from sm up) then the fare watch icon. */}
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-900">Travel</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/travel/miles" data-miles-link="" aria-label="Nights & Miles" title="Nights & Miles"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 sm:h-9 sm:min-h-0 sm:min-w-0">
            <Award size={18} aria-hidden="true" className="shrink-0" />
            <span className="hidden sm:inline">Nights &amp; Miles</span>
          </Link>
          {/* The fare watch (home airports, this month's searches) behind an icon in the corner (owner 2026-12-27). */}
          {fares !== null ? <FareWatchButton><FareHomeAirports settings={fares} /></FareWatchButton> : null}
          {/* TR1aw: the household's home city, the start and end of every car trip's Route. */}
          <TravelHomeCity home={home.home} />
        </div>
      </div>
      {/* Above the map (owner 2026-12-31): the World | US switch on the left, the Year select and the list switch on the
          right. They still filter only the list below the map; the map ignores the year (TR1j). */}
      <div data-header="filters" className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {mapData !== null ? <PlacesMapSwitch map={view.map} bucket="countries" who={who} tab={view.tab} year={view.year} className="" /> : <span />}
        <TripsTabs tab={listView.tabs === null ? view.tab : listView.tab} tabs={listView.tabs} year={view.year} map={view.map} who={who} years={forWho === null ? undefined : yearChoices(forWho, view.year)} />
      </div>
      {mapData === null ? (
        <p data-map-error="" className="mb-4 text-red-500 text-sm">Travel could not be loaded. Reload the page to try again.</p>
      ) : (
        // The member chips share the legend row under the map: chips left, legends right (owner 2026-12-31).
        <PlacesMap beside={memberChips} view={view.map} members={members} visits={travelVisits(mapData.map.facts)} who={who} facts={mapData.map.facts} cityFacts={mapData.map.cityFacts} />
      )}
      <TravelMoneyScope newestFirst={servedNewestFirst(listView.tab)} initialOrder={rememberedOrder}>
      <TripItemAddControl members={listMembers} today={today} history={history} moneyToggle={roll !== null || (forYear !== null && forYear.some(showsMoney))}
        sortToggle={listGroups !== null && listGroups.dated.length >= 2 ? { newestFirst: servedNewestFirst(listView.tab) } : null} />
      {/* The year's roll-up follows the same budgets icon as the rows (owner 2026-12-31): hidden until it is pressed. */}
      {roll !== null ? <div data-rollup-money="" className="hidden group-data-[money=shown]/money:block"><TripRollup r={roll} tab={view.tab} map={view.map} who={who} /></div> : null}
      {forYear === null ? (
        <p data-list-error="" className="mb-4 text-red-500 text-sm">The list could not be loaded. Reload the page to try again.</p>
      ) : (
        <TripItemsList groups={listGroups ?? groupForTab(listView.tab, [])} tab={listView.tab} members={listMembers} year={view.year} newPlaces={newMarks} />
      )}
      </TravelMoneyScope>
    </div>
  );
}
