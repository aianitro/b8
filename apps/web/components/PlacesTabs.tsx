'use client';

// Places (PL1) — the two URL-driven switches of /places: World or US above the map, and the three
// buckets (Countries, US states, US national parks) above the list. Links, drawn as the Trips page
// draws its tabs (a segmented control), so a reload and a `router.refresh()` after an edit stay on
// the same view; each link keeps the other switch's value. The current one is marked `aria-current`.
//
// PL1a: both switches also keep the focused member (`who`), already resolved by the page, so moving
// between World and US or between the lists does not drop the focus. Without one the hrefs are PL1's.
//
// PL1d's "Show: Everyone | member" switch was removed by the owner on 2026-12-24: it repeated the
// member chips under the map, which already set `who`.
//
// TV1d: the bucket switch above the old visited list went with that list; only the map switch stays,
// and it still carries `bucket` in its links because the URL keeps that parameter (the page ignores it).
//
// A click also remembers the map in this browser (`lib/places/mapPref.ts`), so a /travel URL with no `map` opens on it.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Globe } from 'lucide-react';
import type { PlaceBucketKey, PlaceMapView } from '@b8/contracts/places';
import { placesHref } from '@/lib/places/params';
import { countryFlag } from '@/lib/places/flag';
import { rememberMap } from '@/lib/places/mapPref';

// PL1l: icons in place of the words — a globe for World, the US flag for US; the word stays as the
// link's accessible name and hover title. The flag is the emoji from `countryFlag`, like the lists.
const MAP_LABEL: Record<PlaceMapView, string> = { world: 'World', us: 'US' };

const MAP_ICON: Record<PlaceMapView, ReactNode> = {
  world: <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden />,
  us: <span aria-hidden className="text-base leading-none">{countryFlag('US')}</span>,
};

const tab = (current: boolean) =>
  `flex h-11 w-11 sm:h-7 sm:w-9 items-center justify-center rounded-full transition-colors ${current ? 'bg-white text-gray-900 shadow-sm ring-1 ring-black/5' : 'text-gray-500 opacity-60 grayscale hover:opacity-100 hover:grayscale-0 hover:text-gray-900'}`;

export function PlacesMapSwitch({ map, bucket, who = null, tab: openTab, year, className = 'mb-3' }: {
  map: PlaceMapView; bucket: PlaceBucketKey; who?: number | null;
  /** TV1b: the Travel page's open tab and roll-up year, kept by the switch. TR1j: `null` is All years, written as no `year`. */
  tab?: 'upcoming' | 'ongoing' | 'past' | 'all'; year?: number | null;
  /** Spacing outside the switch; /travel passes '' because its filter row spaces it (owner 2026-12-31). */
  className?: string;
}) {
  return (
    <nav aria-label="Map" className={`${className} inline-grid grid-cols-2 gap-0.5 rounded-full bg-gray-100 p-0.5`.trim()}>
      {(['world', 'us'] as const).map((m) => (
        <Link key={m} aria-label={MAP_LABEL[m]} title={MAP_LABEL[m]} href={placesHref({ map: m, bucket, who, tab: openTab, year })} data-map-link={m} onClick={() => rememberMap(m)} aria-current={m === map ? 'page' : undefined} className={tab(m === map)}>
          {MAP_ICON[m]}
        </Link>
      ))}
    </nav>
  );
}

