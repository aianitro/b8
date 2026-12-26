// The four tabs of /travel (P8-42i, D1): Balances, Trips, Certificates, Inbox, drawn as a segmented
// control of links. The open tab is the page's URL (`?tab=…`), never component state, so a reload and
// a `router.refresh()` after an edit stay on it. A tab link carries no filter: the Balances filter is
// that tab's own, and switching away and back starts from All.
//
// No badge, count or amber mark on any tab (D3): attention lives on the rows of the Balances table.
//
// THE ROW IS SHARED WITH THE ADD CONTROL (P8-42i13). Below `sm` the tabs size to their labels (`auto`
// columns that stretch into the room the Add icon leaves) with a narrower padding, so no label is cut
// at 390 px; equal columns would squeeze `Certificates` past its box. From `sm` up the pill is the
// inline grid of four equal columns it was.
//
// TV1b (SPEC-TV1b.md Q13, owner decision D14): Nights & Miles moved to `/travel/miles`, a child page of Travel, so the four
// links point there. The tab of stays, flights, redemptions, charges and transfers is labelled "Bookings", because the
// Travel page's own rows are the household's trips; its URL value stays `trips`, so every bookmark keeps working.

import Link from 'next/link';
import { TRAVEL_TABS, type TravelTab } from '@/lib/loyaltyBalancesView';

const LABEL: Record<TravelTab, string> = { balances: 'Balances', trips: 'Bookings', certificates: 'Certificates', inbox: 'Inbox' };

export default function TravelTabs({ tab }: { tab: TravelTab }) {
  return (
    <nav aria-label="Nights and miles sections" className="grid min-w-0 flex-1 grid-cols-[repeat(4,auto)] gap-1 rounded-lg bg-gray-100 p-1 sm:inline-grid sm:flex-none sm:grid-cols-4">
      {TRAVEL_TABS.map((t) => (
        <Link key={t} href={`/travel/miles?tab=${t}`} data-tab={t} aria-current={t === tab ? 'page' : undefined}
          className={`flex min-h-8 items-center justify-center rounded-md px-2 text-sm font-medium sm:px-3 ${t === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
          {LABEL[t]}
        </Link>
      ))}
    </nav>
  );
}
