// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md Goal, DQ12, DQ13, DQ15 to DQ17) — the "Flights" section of
// /travel/[id], between the item's head and its Route: the item's flights by date (DQ8: date, then id), each typed one edited
// in place and removable with an Undo, each Nights & Miles leg attached to the item shown read-only with a Detach.
//
// A SERVER COMPONENT THAT PREPARES THE ROWS. The airport table is server-only (`airportLookup.ts`), so the labels are looked
// up HERE for this item's own airports and handed to the client part (`TripFlightsEdit`) as plain props: a city name per
// endpoint (the airport's name when the table has none), or null for a code the table does not hold, which then shows as its
// bare code with no city and no error (DQ12). No other airport ever reaches the page or a client bundle.
//
// WHAT A ROW CARRIES is the contract's seven flight keys plus those labels and the date as '5 Jun 2087': never a
// confirmation code (full or masked), a member, a program or a state (DQ16). A flight belongs to the whole item, so there is
// no member picker and no member colour.
//
// WHEN IT IS DRAWN. The page passes `undefined` when the flights read failed, and then neither this section nor the Route is
// drawn (DQ17, the page's own rule); an empty list is a real answer and draws the heading with the Add control only.
// Attach is offered only on a dated item (DQ4): an undated item has no window, so it has no candidates.

import { tripPlaceDateLabel } from '@b8/contracts/trips';
import type { TripFlight } from '@b8/contracts/tripFlights';
import { airportByCode } from '@/lib/travel/airportLookup';
import type { FlightPeriod } from '@/lib/travel/flightEdit';
import TripFlightsEdit, { type FlightRow } from './TripFlightsEdit';

/** An endpoint's place name for the row: the airport's city, else its name; null for a code the table does not hold. */
function placeOf(code: string): string | null {
  const a = airportByCode(code);
  return a === null ? null : a.city ?? a.name;
}

/** The rows the client part draws, in the order given (the store's DQ8 order). */
export function flightRows(flights: readonly TripFlight[]): FlightRow[] {
  return flights.map((f) => ({ ...f, dateLabel: tripPlaceDateLabel(f.date), originPlace: placeOf(f.origin), destinationPlace: placeOf(f.destination) }));
}

export default function TripFlights({ tripId, flights, period }: { tripId: number; flights: readonly TripFlight[] | undefined; period: FlightPeriod }) {
  if (flights === undefined) return null;
  return (
    <section data-trip-flights="" className="mb-6 min-w-0">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">Flights</h2>
      <TripFlightsEdit tripId={tripId} rows={flightRows(flights)} period={period} canAttach={period !== null} />
    </section>
  );
}
