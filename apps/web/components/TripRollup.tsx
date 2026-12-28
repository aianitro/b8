// Trips (TR1a) — the year's roll-up on /trips: the planned total of the trips that START in the chosen
// year, beside the Travel category's budget, and the gap between them (SPEC.md S5, S6). Since TR1c a
// trip counts at its own budget when it has one, else at its planned items; the server decides, and
// the footnote says so in words.
//
// THE BUDGET IS ONE FIGURE WITH NO YEAR. `budget_categories.annual_budget` is the category's current
// annual figure, so the block says so in words rather than implying a budget for the year chosen.
// NO BUDGET IS "—", never zero dollars and never a gap computed against zero. Every figure is the
// payload's text, formatted; nothing is added or subtracted here.
//
// TV1b (SPEC-TV1b.md Q5): the roll-up sits on the Travel page, whose rows are travel items (trips, converted visits and
// plans alike), so the count says "item(s)" and the footnote says that an undated item is never counted. The year links
// go to `/travel`, keeping the tab and nothing else. The figures are unchanged.
//
// TR1j (SPEC.md D7): the year is now shared with the lists' filter, so ‹ › also move the filter. Given the page's `map`
// and `who`, the links are `travelHref` with them kept, so stepping a year does not drop the map view or the focused
// person; given only `r` and `tab` (the existing callers) they are the TV1b links, byte for byte.

import Link from 'next/link';
import type { TripRollupResponse } from '@b8/contracts/trips';
import type { PlaceMapView } from '@b8/contracts/places';
import { TRIP_YEAR_MAX, TRIP_YEAR_MIN } from '@b8/contracts/trips';
import { formatMoney, isNegative } from '@/lib/domain/trips';
import { ROLLUP_FOOTNOTE, rollupCountLabel, rollupYearHref, travelHref, type TravelTab } from '@/lib/travel/travelPage';

export default function TripRollup({ r, tab, map, who = null }: { r: TripRollupResponse; tab: TravelTab; map?: PlaceMapView; who?: number | null }) {
  const href = (y: number) => (map === undefined ? rollupYearHref(tab, y) : travelHref({ map, tab, year: y, who }));
  const gapText = r.gap === null || r.budget === null
    ? 'No Travel budget set'
    : isNegative(r.gap)
      ? `planned ${formatMoney(r.planned)}, ${formatMoney(r.gap.slice(1))} over the Travel budget`
      : `planned ${formatMoney(r.planned)} of the Travel budget, ${formatMoney(r.gap)} not yet planned`;
  return (
    <section data-rollup={r.year} aria-label="Year roll-up" className="mb-6 rounded-xl border border-gray-200 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Planned for {r.year}</h2>
        <div className="flex items-center gap-1 text-sm">
          {r.year > TRIP_YEAR_MIN && <Link href={href(r.year - 1)} aria-label="Previous year" className="rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100">‹ {r.year - 1}</Link>}
          {r.year < TRIP_YEAR_MAX && <Link href={href(r.year + 1)} aria-label="Next year" className="rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100">{r.year + 1} ›</Link>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="min-w-0">
          <p className="text-xs text-gray-400">{rollupCountLabel(r.tripCount)}</p>
          <p data-figure="planned" className="font-mono text-lg font-semibold text-gray-900 break-words">{formatMoney(r.planned)}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-gray-400">Travel budget (current annual figure)</p>
          <p data-figure="budget" className="font-mono text-lg font-semibold text-gray-900 break-words">{r.budget === null ? '—' : formatMoney(r.budget)}</p>
        </div>
        <p data-figure="gap" className={`col-span-2 self-end text-sm sm:col-span-1 ${r.gap !== null && isNegative(r.gap) ? 'text-red-600' : 'text-gray-600'}`}>
          {gapText}
        </p>
      </div>
      <p className="mt-2 text-xs text-gray-400">{ROLLUP_FOOTNOTE}</p>
    </section>
  );
}
