// Places (PL1) — the two URL-driven switches of /places: World or US above the map, and the three
// buckets (Countries, US states, US national parks) above the list. Links, drawn as the Trips page
// draws its tabs (a segmented control), so a reload and a `router.refresh()` after an edit stay on
// the same view; each link keeps the other switch's value. The current one is marked `aria-current`.
//
// PL1a: both switches also keep the focused member (`who`), already resolved by the page, so moving
// between World and US or between the lists does not drop the focus. Without one the hrefs are PL1's.
//
// PL1d: a third switch, "Show: Everyone | <member> …", sits beside World/US so the person filter is
// visible rather than hidden behind a tap on a chip. It writes the same `who` the chips do; each
// member option carries their pin colour as a dot. It scrolls sideways inside itself when the names
// do not fit a phone, so the page never does.

import Link from 'next/link';
import { PIN_PALETTE, type PlaceBucketKey, type PlaceMapView, type PlaceMember } from '@b8/contracts/places';
import { placesHref } from '@/lib/places/params';

const MAP_LABEL: Record<PlaceMapView, string> = { world: 'World', us: 'US' };
const BUCKET_LABEL: Record<PlaceBucketKey, string> = { countries: 'Countries', states: 'US states', parks: 'National parks' };

const tab = (current: boolean) =>
  `flex min-h-11 sm:min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium ${current ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`;

export function PlacesMapSwitch({ map, bucket, who = null }: { map: PlaceMapView; bucket: PlaceBucketKey; who?: number | null }) {
  return (
    <nav aria-label="Map" className="mb-3 inline-grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
      {(['world', 'us'] as const).map((m) => (
        <Link key={m} href={placesHref({ map: m, bucket, who })} data-map-link={m} aria-current={m === map ? 'page' : undefined} className={tab(m === map)}>
          {MAP_LABEL[m]}
        </Link>
      ))}
    </nav>
  );
}

export function PlacesWhoSwitch({ map, bucket, who = null, members }: { map: PlaceMapView; bucket: PlaceBucketKey; who?: number | null; members: PlaceMember[] }) {
  if (members.length === 0) return null;
  return (
    <nav aria-label="Show places of" className="mb-3 flex min-w-0 max-w-full items-center gap-2">
      <span className="shrink-0 text-sm text-gray-500">Show</span>
      <div className="flex min-w-0 gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        <Link href={placesHref({ map, bucket, who: null })} data-who-link="all" aria-current={who === null ? 'page' : undefined} className={`${tab(who === null)} shrink-0`}>
          Everyone
        </Link>
        {members.map((m) => {
          const hex = (PIN_PALETTE.find((c) => c.key === m.pinColor) ?? PIN_PALETTE[0]).hex;
          return (
            <Link key={m.id} href={placesHref({ map, bucket, who: m.id })} data-who-link={m.id} aria-current={who === m.id ? 'page' : undefined} className={`${tab(who === m.id)} shrink-0 gap-1.5`}>
              <span aria-hidden="true" className="block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: hex }} />
              <span className="max-w-[8rem] truncate">{m.displayName}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function PlacesBucketTabs({ map, bucket, who = null }: { map: PlaceMapView; bucket: PlaceBucketKey; who?: number | null }) {
  return (
    <nav aria-label="Lists" className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 sm:inline-grid">
      {(['countries', 'states', 'parks'] as const).map((b) => (
        <Link key={b} href={placesHref({ map, bucket: b, who })} data-bucket-link={b} aria-current={b === bucket ? 'page' : undefined} className={tab(b === bucket)}>
          {BUCKET_LABEL[b]}
        </Link>
      ))}
    </nav>
  );
}
