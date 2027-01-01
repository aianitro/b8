'use client';

// Travel (TR1j, plan/tasks/TR1j-travel-year-filter/SPEC.md D6) — the Year select beside the Upcoming | Past tabs of /travel:
// "All years" first, then the years the page offers, newest first. Choosing one NAVIGATES; nothing is kept here.
//
// THE URL IS THE ONLY STATE. Every option carries its full destination in `data-href`, built on the server by the page's
// one URL builder (`travelHref`) with the current map, tab and `who`, so this file builds no URL and cannot drift from the
// tabs, the map switch or the chips. The select is uncontrolled (`defaultValue`) and keyed by the year where it is drawn,
// so after the navigation lands the new page's year is what it shows; nothing is held in component state and no effect hook runs.
//
// Only a destination on `/travel?` is followed: `data-href` is ours, but `router.push` runs whatever it is given, so the
// prefix check keeps a tampered option from ever pushing a `javascript:` URL. `scroll: false` because the select sits
// below the map, and jumping to the top of the page on every choice would lose the list the owner is looking at.
//
// 16 px below `sm` (`text-base sm:text-sm`, the form-field rule, or iOS zooms on focus) and at least 44 px tall below
// `sm` (`min-h-11`), as the tabs beside it are.

// Owner 2026-12-31: the choice is also remembered in this browser (`lib/travel/listPrefs.ts`), written before the
// navigation so a destination with no `year` (All years) is served as All years, not as an older remembered year.

import { useRouter } from 'next/navigation';
import { rememberYear } from '@/lib/travel/listPrefs';

export interface TravelYearOption {
  /** The year, or `null` for "All years". */
  year: number | null;
  /** Where choosing it goes: `travelHref` with this year (none for All). */
  href: string;
}

export default function TravelYearSelect({ year, options }: { year: number | null; options: readonly TravelYearOption[] }) {
  const router = useRouter();
  return (
    <select aria-label="Year" data-year-filter="" defaultValue={year === null ? '' : String(year)}
      onChange={(e) => {
        const href = e.currentTarget.selectedOptions[0]?.dataset.href;
        if (href === undefined || !href.startsWith('/travel?')) return;
        const picked = e.currentTarget.value;
        rememberYear(picked === '' ? null : Number(picked));
        router.push(href, { scroll: false });
      }}
      className="min-h-11 sm:min-h-8 shrink-0 rounded-lg border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10">
      {options.map((o) => (
        <option key={o.year ?? 'all'} value={o.year === null ? '' : String(o.year)} data-href={o.href}>
          {o.year === null ? 'All years' : o.year}
        </option>
      ))}
    </select>
  );
}
