export const dynamic = 'force-dynamic';

// Places (PL1) — /places: which household member has visited which country, US state and US national
// park, on a bundled map with the three lists below it.
//
// TWO URL PARAMETERS, both optional: `map` (`world` or `us`) and `bucket` (`countries`, `states` or
// `parks`). An absent or unknown value falls back to `world` and `countries` through
// `resolvePlacesParams`; a page has nobody to refuse a bad value to, so it never errors on one.
// PL1a adds a third, `who`, the member the map is focused on; it is resolved by `resolveWho` against
// the members just loaded, after the load, and anything that is not a current member is Everyone.
//
// THE PAYLOAD IS THE API'S. The page reads exactly what `GET /api/v1/places` answers, from the same
// store function, so the two cannot disagree; the map, the member strip and the lists are drawn from
// it and nothing on the page counts or reorders anything (SPEC.md S12).
//
// NO LEDGER DATA. Visits and pin colours are household data, the same for both people; the page reads
// nothing of the ledger, so the gift surface check classifies it `no-transaction-data`.
//
// A FAILED LOAD SAYS SO in one line rather than drawing zeros: a count of 0 is a real count here, and
// it must never stand in for "could not be read". The failure also goes to the server log
// (REVIEW-1 N2) as the error's class and Postgres code only: never its message, which could quote a
// stored value, and never a member's name. The page tier has no logger of its own, so this is a
// plain `console.error` with one JSON line, the shape `lib/logger.ts` writes.
//
// THE ORDER IS THE OWNER'S (option C, A6): the title, the map with its World/US switch, the members
// as one row of chips, then the bucket tabs and the list, at every width, so the pins are on the
// first screen of a phone.
//
// PLANNED VISITS (PL2) come from `loadPlans`, the store function `GET /api/v1/places/plans` calls, with
// the database's `today` in the same payload, so nothing on the page reads a clock. They are loaded
// apart from the visits: a failed plans load shows one sentence where the Planned section would be,
// and the map, the chips and the lists still render (without hollow pins). The `who` the page resolved
// is handed to the plan filter (`plansForWho`) and to the map, so the Show switch filters plans
// exactly as it filters visits. The Planned section sits under the member chips, above the lists.
//
// TRIP OPTIONS (PL2b, SPEC.md Q9) are a third load, `loadTripOptions`: the trips that have not ended,
// five fields each (id, name, period label, first and last day), read from `trips` alone, so the page
// stays `no-transaction-data`. They feed the plan form's Trip field and nothing else. A failed load is
// `null`: the plans still render and the field says "Trips could not be loaded." instead of offering an
// empty list, and a save from the form keeps the plan's stored trip.

// FARE WATCHING (FW1, SPEC.md Q7) is a fourth load: the household's fare settings (home airports, whether
// the server holds a source key, this month's searches against the cap) and a summary per watched plan,
// from `lib/fareWatchStore.ts`, page data rather than a route, so no plan answer changes. Both read fare
// tables and `place_plans` only, so the page stays `no-transaction-data`. A failed load is `null`: the
// plans render exactly as before, with no fare line and no home-airports control, and the failure goes
// to the server log as one fixed line with the error's class only.

import { loadPlaces } from '@/lib/placesStore';
import { loadPlans } from '@/lib/placePlansStore';
import { loadTripOptions } from '@/lib/placePlansStore';
import { plansForWho } from '@/lib/places/planPins';
import type { PlanTripOption, PlansResponse } from '@b8/contracts/placePlans';
import PlacePlans from '@/components/PlacePlans';
import FareHomeAirports from '@/components/FareHomeAirports';
import { loadFareSettings, loadFareSummaries } from '@/lib/fareWatchStore';
import { fareServerFacts } from '@/lib/fareWatch';
import { createLogger } from '@/lib/logger';
import type { FareSettingsResponse, FareSummaries } from '@b8/contracts/fares';
import { resolvePlacesParams, resolveWho, type PlacesSearchParams } from '@/lib/places/params';
import { visitsOfKind } from '@/lib/places/fill';
import type { PlacesResponse } from '@b8/contracts/places';
import PlacesMembers from '@/components/PlacesMembers';
import PlacesMap from '@/components/PlacesMap';
import PlacesList from '@/components/PlacesList';
import { PlacesBucketTabs, PlacesMapSwitch } from '@/components/PlacesTabs';

type PageProps = { searchParams?: Promise<PlacesSearchParams> };

export default async function PlacesPage({ searchParams }: PageProps = {}) {
  const { map, bucket, kind } = resolvePlacesParams(await searchParams);
  let data: PlacesResponse | null = null;
  try {
    data = await loadPlaces();
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
    console.error(JSON.stringify({ level: 'error', scope: 'places', message: 'places page load failed', error: err instanceof Error ? err.name : typeof err, code }));
    data = null;
  }
  let plans: PlansResponse | null = null;
  try {
    plans = await loadPlans();
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
    console.error(JSON.stringify({ level: 'error', scope: 'places', message: 'place plans load failed', error: err instanceof Error ? err.name : typeof err, code }));
    plans = null;
  }
  let trips: PlanTripOption[] | null = null;
  try {
    trips = await loadTripOptions();
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
    console.error(JSON.stringify({ level: 'error', scope: 'places', message: 'plan trip options load failed', error: err instanceof Error ? err.name : typeof err, code }));
    trips = null;
  }
  let fares: { settings: FareSettingsResponse; summaries: FareSummaries } | null = null;
  try {
    fares = { settings: await loadFareSettings(fareServerFacts()), summaries: await loadFareSummaries() };
  } catch (failure) {
    createLogger('places').error('fare watch load failed', { error: failure instanceof Error ? failure.name : typeof failure });
    fares = null;
  }
  const who = data === null ? null : resolveWho(await searchParams, data.members.map((m) => m.id));
  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-gray-900">Places</h1>
        <p className="text-xs text-gray-400 mt-1">Tick the countries, states and national parks each of you has visited.</p>
      </div>
      {data === null ? (
        <p className="text-red-500 text-sm">Places could not be loaded. Reload the page to try again.</p>
      ) : (
        <>
          <PlacesMapSwitch map={map} bucket={bucket} who={who} />
          <PlacesMap view={map} members={data.members} visits={data.visits} who={who} plans={plans?.plans} />
          <PlacesMembers members={data.members} map={map} bucket={bucket} who={who} />
          {plans === null ? (
            <p data-plans-error="" className="mb-4 text-red-500 text-sm">Planned visits could not be loaded. Reload the page to try again.</p>
          ) : (
            <PlacePlans today={plans.today} plans={plansForWho(plans.plans, who)} members={data.members} trips={trips} fares={fares} who={who} />
          )}
          {fares !== null ? <FareHomeAirports settings={fares.settings} /> : null}
          <PlacesBucketTabs map={map} bucket={bucket} who={who} />
          <PlacesList
            key={bucket}
            kind={kind}
            members={data.members.map((m) => ({ id: m.id, displayName: m.displayName }))}
            visits={visitsOfKind(data.visits, kind)}
          />
        </>
      )}
    </div>
  );
}
