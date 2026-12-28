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

import Link from 'next/link';
import type { PlaceBucketKey, PlaceMapView } from '@b8/contracts/places';
import { placesHref } from '@/lib/places/params';

const MAP_LABEL: Record<PlaceMapView, string> = { world: 'World', us: 'US' };

const tab = (current: boolean) =>
  `flex min-h-11 sm:min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium ${current ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`;

export function PlacesMapSwitch({ map, bucket, who = null, tab: openTab, year }: {
  map: PlaceMapView; bucket: PlaceBucketKey; who?: number | null;
  /** TV1b: the Travel page's open tab and roll-up year, kept by the switch. TR1j: `null` is All years, written as no `year`. */
  tab?: 'upcoming' | 'ongoing' | 'past' | 'all'; year?: number | null;
}) {
  return (
    <nav aria-label="Map" className="mb-3 inline-grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
      {(['world', 'us'] as const).map((m) => (
        <Link key={m} href={placesHref({ map: m, bucket, who, tab: openTab, year })} data-map-link={m} aria-current={m === map ? 'page' : undefined} className={tab(m === map)}>
          {MAP_LABEL[m]}
        </Link>
      ))}
    </nav>
  );
}

