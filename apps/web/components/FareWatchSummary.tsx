// Fare watching (FW1, re-keyed to the travel item by TV1c) — the fare block of an upcoming travel item on
// /travel/[id] (SPEC-TV1c.md Q12): for a watched item the fare line (`TripFareLine`: the current cheapest fare and its
// age, or "No fare yet", the word Deal while a deal is open, and "Last check failed" when the newest attempt failed),
// then the button that opens the fare dialog ("Fares", or "Watch fares" for an item with no watch).
//
// IT DECIDES NOTHING. The state is `tripFareBlock` over the server's item, its summary (`loadTripFareSummary`) and
// whether the item is watchable, all read by the page: this draws it. The five states:
//   start      one Watch fares button, no line;
//   watched    the line and Fares, opening the full dialog (form, Save, Turn off, deals, history);
//   needsDate  no button, the one sentence `FARE_NEEDS_DATE_SENTENCE` (a year item cannot be searched);
//   history    the line and Fares, opening history, deals and Turn off only: NO form, because a Save there would be
//              refused, and a control that can only fail is a dead one;
//   none       nothing at all (a Past item, or one awaiting "Did you go?" with no watch).
// A missing fare is the sentence "No fare yet", never a zero or a dash that looks like a price, and the deal mark is
// the word, not a colour alone.
//
// NO FARE TEXT IN A LABEL. Neither the item's name nor an airport code is ever in an `aria-label` or a `title` here;
// the visible words are the accessible ones.
//
// NOT A CLIENT MODULE. It holds no state; the dialog it renders is the client component.

import type { FareSettingsResponse, FareSummary } from '@b8/contracts/fares';
import { FARE_NEEDS_DATE_SENTENCE, type TripFareBlockState } from '@/lib/travel/travelPage';
import FareWatchDialog from './FareWatchDialog';
import TripFareLine from './TripFareLine';

/** "today", "1 day ago", "N days ago". Kept as its own copy: the unit test holds it equal to `fareAgeWords` for every age. */
export function fareAgeText(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export default function FareWatchSummary({ tripId, name, state, summary, settings }: {
  tripId: number;
  /** The item's name, shown in the dialog under its heading as text. */
  name: string;
  /** The block's state, `tripFareBlock` of the item (see the header). */
  state: TripFareBlockState;
  /** The item's summary, or `null` when the item has no watch. */
  summary: FareSummary | null;
  settings: Pick<FareSettingsResponse, 'configured' | 'homeAirports'>;
}) {
  if (state === 'none') return null;
  if (state === 'needsDate') {
    return <p data-fare-needs-date={tripId} className="mb-6 text-xs text-gray-500">{FARE_NEEDS_DATE_SENTENCE}</p>;
  }
  const watched = state !== 'start';
  return (
    <div data-fare-summary={tripId} className="mb-6 flex min-w-0 flex-wrap items-center gap-x-2">
      {watched ? <TripFareLine summary={summary} /> : null}
      <FareWatchDialog tripId={tripId} name={name} watched={watched} editable={state !== 'history'}
        configured={settings.configured} homeAirports={settings.homeAirports} />
    </div>
  );
}
