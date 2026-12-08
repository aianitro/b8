// The four tabs of /travel (P8-42i, D1): Balances, Trips, Certificates, Inbox, drawn as a segmented
// control of links. The open tab is the page's URL (`?tab=…`), never component state, so a reload and
// a `router.refresh()` after an edit stay on it. A tab link carries no filter: the Balances filter is
// that tab's own, and switching away and back starts from All.
//
// No badge, count or amber mark on any tab (D3): attention lives on the rows of the Balances table.

import Link from 'next/link';
import { TRAVEL_TABS, type TravelTab } from '@/lib/loyaltyBalancesView';

const LABEL: Record<TravelTab, string> = { balances: 'Balances', trips: 'Trips', certificates: 'Certificates', inbox: 'Inbox' };

export default function TravelTabs({ tab }: { tab: TravelTab }) {
  return (
    <nav aria-label="Nights and miles sections" className="mb-4 grid grid-cols-4 gap-1 rounded-lg bg-gray-100 p-1 sm:inline-grid">
      {TRAVEL_TABS.map((t) => (
        <Link key={t} href={`/travel?tab=${t}`} data-tab={t} aria-current={t === tab ? 'page' : undefined}
          className={`flex min-h-8 items-center justify-center rounded-md px-3 text-sm font-medium ${t === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
          {LABEL[t]}
        </Link>
      ))}
    </nav>
  );
}
