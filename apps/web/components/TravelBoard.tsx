'use client';

// Nights & Miles (P8-42a; four tabs since P8-42i) — the /travel page body: the title and its one
// "Add" control, the four tabs, and the open tab's content. Exactly one tab's content is in the page.
//
// Everything here arrives as server props with member numbers MASKED (`loadOverview`). Nothing is
// fetched on render; each edit is a write in an event handler followed by `router.refresh()`.
//
// THE TAB IS THE URL'S (`tab`), passed through by the page as it read it, so a reload and a
// `router.refresh()` after an edit land on the same tab. An absent, empty, repeated or unknown `tab`
// opens Balances. (The Balances `filter` parameter was retired in P8-42i11; an old link shows every row.)
//
// BALANCES (the default) is one table with a row per membership (`TravelBalancesTable`). Nothing above
// it is amber or counts anything beside the title (D3): the "needs a screenshot" box, the always-on
// expiry section and the elite section are gone from the page (D2). Their surviving behaviour is in
// the rows: the dot and the server's reason sentence, each finding's words and details, and the
// inactivity rule form in each row's expansion.
//
// TRIPS carries the existing per-trip sections unchanged, in their existing order: hotel stays,
// flights, redemptions, the stay-to-charge links and the transfers between programs. Each is still
// optional and drawn only when its payload has something to show; when none draws anything, the
// tab says so in one line (an empty sibling before it is what shows the line, so no section's rule is
// restated here).
//
// CERTIFICATES carries the certificates and credits list, and INBOX the loyalty inbox panel (polling,
// forwarding, coverage and the reading queue), both unchanged.

import type { LoyaltyBookings, LoyaltyOverview } from '@b8/contracts/loyalty';
import type { LoyaltyFlights } from '@b8/contracts/loyalty';
import type { LoyaltyRedemptions } from '@b8/contracts/loyalty';
import type { LoyaltyStayCharges } from '@b8/contracts/loyalty';
import type { LoyaltyTransfers } from '@b8/contracts/loyalty';
import type { LoyaltyExpiry } from '@b8/contracts/loyalty';
import { travelTab, type QueryValue } from '@/lib/loyaltyBalancesView';
import LoyaltyAddPanel from './LoyaltyAddPanel';
import LoyaltyInstrumentList from './LoyaltyInstrumentList';
import LoyaltyInboxPanel from './LoyaltyInboxPanel';
import LoyaltyStaysSection from './LoyaltyStaysSection';
import LoyaltyFlightsSection from './LoyaltyFlightsSection';
import LoyaltyRedemptionsSection from './LoyaltyRedemptionsSection';
import LoyaltyChargesSection from './LoyaltyChargesSection';
import LoyaltyTransfersSection from './LoyaltyTransfersSection';
import TravelTabs from './TravelTabs';
import TravelBalancesTable from './TravelBalancesTable';

export default function TravelBoard({ overview, bookings, flights, redemptions, charges, transfers, expiry, tab, today }: {
  overview: LoyaltyOverview;
  bookings?: LoyaltyBookings;
  flights?: LoyaltyFlights;
  redemptions?: LoyaltyRedemptions;
  charges?: LoyaltyStayCharges;
  transfers?: LoyaltyTransfers;
  expiry?: LoyaltyExpiry;
  /** The URL's `tab` as the page received it. */
  tab?: QueryValue;
  /** `YYYY-MM-DD`, for a test to fix the age words; the device's calendar day otherwise. */
  today?: string;
}) {
  const open = travelTab(tab);
  const holderOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto">
      <div className="mb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-900">Nights &amp; Miles</h1>
          <p className="text-xs text-gray-400 mt-1">
            {overview.cards.length === 0
              ? 'No memberships yet'
              : `${overview.cards.length} program${overview.cards.length === 1 ? '' : 's'} · ${holderOf.size} membership${holderOf.size === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>
      {/* The tab row (P8-42i13): the tabs on the left, the one Add control at the right end, centred on the
          tab pill, on every tab. The title line above holds the title and the count only. */}
      <div data-header="tabs" className="mb-4 flex items-center justify-between gap-2">
        <TravelTabs tab={open} />
        <div className="shrink-0">
          <LoyaltyAddPanel overview={overview} />
        </div>
      </div>
      {open === 'balances' && (
        <TravelBalancesTable overview={overview} expiry={expiry} transfers={transfers} today={today} />
      )}
      {open === 'trips' && (
        <div>
          <div className="peer">
            {bookings && <LoyaltyStaysSection bookings={bookings} overview={overview} />}
            {flights && <LoyaltyFlightsSection flights={flights} overview={overview} />}
            {redemptions && <LoyaltyRedemptionsSection redemptions={redemptions} overview={overview} />}
            {charges && <LoyaltyChargesSection charges={charges} overview={overview} />}
            {transfers && <LoyaltyTransfersSection transfers={transfers} overview={overview} />}
          </div>
          <p className="hidden text-sm text-gray-400 peer-empty:block">Nothing here yet.</p>
        </div>
      )}
      {open === 'certificates' && (
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Certificates &amp; credits</h2>
          <LoyaltyInstrumentList instruments={overview.instruments} holderOf={holderOf} />
        </div>
      )}
      {open === 'inbox' && <LoyaltyInboxPanel overview={overview} />}
    </div>
  );
}
