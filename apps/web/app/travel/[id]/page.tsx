export const dynamic = 'force-dynamic';

// Travel (TV1b) — /travel/[id]: one travel item (plan/tasks/TV1-travel-unify/SPEC-TV1b.md Q2, Q9, Q10, Q11). It replaces
// /trips/[id] (which redirects here) with everything that page had — the figures strip, the planned lines against what was
// charged, the charges, "Suggested" and "Add charges" — read by the same store functions for the same viewer, so the page
// and `GET /api/v1/trips/[id]`, its candidates and its suggestions agree row for row. The head adds what a travel item is
// besides money: its places and who went, editable with the dates (including "No date"), "We already went", and the
// "Did you go?" answers of a pending item. TR1w: every value is edited in place, field by field (no Edit mode); an item with
// no budget is offered "Set budget" (`TripBudgetSet`) inside the Expenses part, outside the figures strip.
//
// THE ID. `TripIdSchema` refuses anything that is not a positive decimal id, and an unknown id has no detail: both are
// `notFound()`, 404. `/travel/miles` is a static segment and wins over this dynamic one.
//
// TODAY IS POSTGRES'S `CURRENT_DATE`, for the form's "We already went" offer; no clock is read here.
//
// EXPENSES ARE OPTIONAL (owner 2026-12-30): an item with no budget, line or charge (`showsMoney` false) shows one
// "Track expenses" row instead of the money sections (`TripExpenses`); the data is still read so the row can count
// waiting suggestions and the sections open without a reload.
//
// THE FARE BLOCK (TV1c, SPEC-TV1c.md Q12) is read only for an UPCOMING item: its summary (`loadTripFareSummary`, null
// when unwatched) and the household's fare settings (whether the server holds a key, the home airports). Its state is
// `tripFareBlock` over the server's item, today and whether a watch exists, so the page decides nothing of its own:
// Watch fares on a watchable item, the fare line and Fares on a watched one, the one sentence on a year item, history
// and Turn off only on a watched item that cannot be searched, nothing on a Past item. Either read failing is one fixed
// log line and NO fare block at all (never a Watch fares button over an unknown watch); the rest of the page renders.
// A failed members read leaves the head without names (its places still show) rather than failing the page.
//
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R9, R10, R13). The Places box marks a country,
// state or park that is a member's first visit, which needs every earlier item of the household, so the page reads both
// lists exactly as /travel does (`listTrips` for Upcoming and for Past, the store calls `GET /api/v1/trips` makes), whole and
// unfiltered, and hands them down only through `newPlaceHistory` (ids, first days, tabs, members and held places; no name,
// note or money). Each read failing is one fixed log line and a `null` history: the head then draws no mark and no badge and
// says nothing about it, because an unknown history read as an empty one would call every place new.
//
// THE ROUTE (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md C1, C2, E1). After the head, before the fare block, the item's
// places and cities in visit order on the bundled outline map (`TripRouteMap`), drawn only with two or more stops. The
// detail carries no city coordinates, so the points of this item's resolved cities are one extra read of `trip_places`
// (`loadTripRoutePoints`, no ledger table); the stops and the geometry are derived here on the server (`routeStops`,
// `routeMap`), and an inline edit's refresh re-derives them. `undefined` is a failed read: one fixed log line and no Route at
// all, never a route drawn from the catalog places while the towns are silently missing. An empty map is a read that found
// no resolved city, which is a real answer.
//
// FLIGHTS (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md DQ15, DQ17, S4 as amended). Between the head and the Route, the
// item's flights (`TripFlights`): typed ones and attached Nights & Miles legs, read by `listFlights` only after `tripDetail`
// returned the item, so a flight is visible exactly when its item is. Their airports also become Route stops: each code is
// looked up in the server-only airport table here (`routeFlightsOf` with `airportByCode`) and the resolved points join the
// stops. A failed flights read is one fixed log line and `undefined`, and then NEITHER the Flights section NOR the Route is
// drawn (a Route without the flights would be a partial one drawn as if whole); an empty list is a real answer. The TR1as
// lines that derive the Route are kept as they were: `routePoints` is `undefined` when either read failed, and the page's
// local `routeStops` passes this item's resolved flights to the shared derivation.
//
// HOME (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R7 to R11, DQ7, DQ8). A typed item's Route starts and ends at home
// (`routeStart`): a car item at the household's home city (`loadHomeCity`, read only for a car item, with its bundled point),
// an air item at its stored departure airport resolved in the server-only airport table. An untyped item passes no start and
// its Route is exactly what it was. A start that cannot be drawn gives today's Route plus a hint (`TripRouteHint`). A FAILED
// home read for a car item is one fixed log line and neither a Route nor a hint, since a Route drawn without its start would
// be partial (the points read is then treated as failed); an air item does not read the home at all. The fare-watch home
// airports are read for an item of ANY tab, by the loader fare watch itself uses, because the head's Trip type control offers
// them (R11): an Upcoming item reuses the fare block's read, a Past item makes its own; the fare block is unchanged.
//
// TEXT-BEARING for the gift surface check: charges and candidates carry ledger labels, read through `visibleTransactions`
// for this viewer (`pageViewer`), so a charge masked from the viewer is neither listed nor counted. H26 of
// `scripts/gifts-surface-check.mjs` proves it over real HTTP.

import { notFound } from 'next/navigation';
import db from '@/lib/db';
import { pageViewer } from '@/lib/giftViewer';
import { candidates, listTrips, suggestions, tripDetail } from '@/lib/tripsStore';
import { loadTravelMemberNames, type TravelMemberName } from '@/lib/travelStore';
import { loadFareSettings, loadTripFareSummary } from '@/lib/fareWatchStore';
import { fareServerFacts } from '@/lib/fareWatch';
import { showsMoney, tripFareBlock } from '@/lib/travel/travelPage';
import { TripIdSchema } from '@b8/contracts/trips';
import type { FareSettingsResponse, FareSummary } from '@b8/contracts/fares';
import type { TripListResponse } from '@b8/contracts/trips';
import { newPlaceHistory } from '@/lib/travel/newPlaces';
import { loadTripRoutePoints } from '@/lib/travel/routePoints';
import { routeFlightsOf, routeShown, routeStartFor, routeStops as deriveRouteStops, type RoutePoints } from '@/lib/travel/routeStops';
import { routeMap } from '@/lib/places/routeMap';
import { airportByCode } from '@/lib/travel/airportLookup';
import { listFlights } from '@/lib/tripFlightsStore';
import type { TripFlight } from '@b8/contracts/tripFlights';
import TripRouteMap, { TripRouteHint } from '@/components/TripRouteMap';
import { repeatedCityLineKeys, routePlaceNumbers } from '@/lib/travel/routeNumbers';
import { loadHomeCity } from '@/lib/travelHomeStore';
import type { BundledCity } from '@/lib/places/cityList';
import TripFlights from '@/components/TripFlights';
import { flightPeriodOf } from '@/lib/travel/flightEdit';
import TripItemHeader from '@/components/TripItemHeader';
import FareWatchSummary from '@/components/FareWatchSummary';
import TripFigures from '@/components/TripFigures';
import TripLines from '@/components/TripLines';
import TripCharges from '@/components/TripCharges';
import TripSuggestions from '@/components/TripSuggestions';
import TripCandidates from '@/components/TripCandidates';
import TripExpenses from '@/components/TripExpenses';
import { TripBudgetSet } from '@/components/TripBudgetEdit';

/** The one fixed failed-load line: the error's class and Postgres code only. */
function logFailure(message: string, err: unknown): void {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
  console.error(JSON.stringify({ level: 'error', scope: 'travel', message, error: err instanceof Error ? err.name : typeof err, code }));
}

export default async function TravelItemPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const parsed = TripIdSchema.safeParse(raw);
  if (!parsed.success) notFound();
  const id = parsed.data;
  const viewer = await pageViewer(`/travel/${id}`);
  const [trip, waiting, near, today] = await Promise.all([
    tripDetail(viewer, id), candidates(viewer, id), suggestions(viewer, id),
    db.query<{ d: string }>('SELECT CURRENT_DATE::text AS d').then((r) => r.rows[0].d),
  ]);
  if (!trip || !near.ok) notFound();
  // `undefined` is a failed read (no fare block at all), `null` an item with no watch; the two are never confused.
  const [members, fare, fareSettings, upcoming, past, pointsRead, flights, home, pastSettings] = await Promise.all([
    loadTravelMemberNames().catch((err: unknown): TravelMemberName[] => { logFailure('travel members load failed', err); return []; }),
    trip.tab === 'upcoming'
      ? loadTripFareSummary(id).catch((err: unknown): FareSummary | null | undefined => { logFailure('trip fare load failed', err); return undefined; })
      : Promise.resolve(undefined),
    trip.tab === 'upcoming'
      ? loadFareSettings(fareServerFacts()).catch((err: unknown): FareSettingsResponse | undefined => { logFailure('fare settings load failed', err); return undefined; })
      : Promise.resolve(undefined),
    listTrips(viewer, 'upcoming').catch((err: unknown): TripListResponse | null => { logFailure('travel history load failed', err); return null; }),
    listTrips(viewer, 'past').catch((err: unknown): TripListResponse | null => { logFailure('travel history load failed', err); return null; }),
    loadTripRoutePoints(id).catch((err: unknown): RoutePoints | undefined => { logFailure('travel route load failed', err); return undefined; }),
    listFlights(id).catch((err: unknown): TripFlight[] | undefined => { logFailure('travel flights load failed', err); return undefined; }),
    // TR1aw: `undefined` is a failed read (DQ8), `null` no home city; read only for a car item.
    trip.mode === 'car'
      ? loadHomeCity().catch((err: unknown): BundledCity | null | undefined => { logFailure('travel home load failed', err); return undefined; })
      : Promise.resolve(null),
    // TR1aw (R11): the head's airport select needs the home airports on a Past item too; an Upcoming item already read them.
    trip.tab === 'upcoming'
      ? Promise.resolve(undefined)
      : loadFareSettings(fareServerFacts()).catch((err: unknown): FareSettingsResponse | undefined => { logFailure('fare settings load failed', err); return undefined; }),
  ]);
  const homeAirports = (trip.tab === 'upcoming' ? fareSettings : pastSettings)?.homeAirports ?? null;
  // TR1aw DQ8: a failed home read for a car item is a failed Route read: no Route, and no hint either.
  const { start, hint, homeFailed } = routeStartFor(trip, home, airportByCode);
  const cityPoints = homeFailed ? undefined : pointsRead;
  // TR1at DQ17: no Route when either read failed; the flights' airports resolved on the server, an unknown code to null.
  const routePoints = flights === undefined ? undefined : cityPoints;
  const routeFlights = flights === undefined ? [] : routeFlightsOf(flights, airportByCode);
  const routeStops = (t: typeof trip, p: RoutePoints) => deriveRouteStops(t, p, routeFlights, start);
  const stops = routePoints === undefined ? [] : routeStops(trip, routePoints);
  const route = routePoints === undefined ? null : routeMap(stops);
  // One list (owner 2027-01-01): the Places box carries each line's stop number; the Route draws no list of its own.
  // TR1ay: a city held more than once is numbered per visit (`repeatedCityLineKeys`), so an absorbed visit shows none.
  const stopNumbers = routePlaceNumbers(stops, route !== null && routeShown(stops), start !== null, repeatedCityLineKeys(trip.cities));
  const history = upcoming === null || past === null ? null : newPlaceHistory([...upcoming.trips, ...past.trips]);
  const fareState = fare === undefined || fareSettings === undefined ? 'none' : tripFareBlock(trip, today, fare !== null);
  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <TripItemHeader trip={trip} members={members} today={today} history={history} homeAirports={homeAirports} stopNumbers={stopNumbers} />
      <TripFlights tripId={id} flights={flights} period={flightPeriodOf(trip)} />
      <TripRouteMap stops={stops} map={route} />
      <TripRouteHint hint={hint} />
      {fare !== undefined && fareSettings !== undefined ? (
        <FareWatchSummary tripId={id} name={trip.name} state={fareState} summary={fare} settings={fareSettings} />
      ) : null}
      <TripExpenses startOpen={showsMoney({ budget: trip.budget, lineCount: trip.lines.length, chargeCount: trip.chargeCount })}
        suggestionCount={near.value.windowFrom === null ? 0 : near.value.total}>
        <TripBudgetSet tripId={trip.id} budget={trip.budget} />
        <TripFigures trip={trip} />
        <TripLines trip={trip} />
        <TripCharges trip={trip} />
        <TripSuggestions trip={trip} data={near.value} />
        <TripCandidates trip={trip} candidates={waiting.ok ? waiting.value.candidates : []} />
      </TripExpenses>
    </div>
  );
}

