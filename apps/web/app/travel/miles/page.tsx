export const dynamic = 'force-dynamic';

import Link from 'next/link';
import TravelBoard from '@/components/TravelBoard';
import { loadOverview } from '@/lib/loyaltyStore';
import { loadBookings } from '@/lib/loyaltyBookingStore';
import { loadFlights } from '@/lib/loyaltyFlightStore';
import { loadRedemptions } from '@/lib/loyaltyRedemptionStore';
import { loadStayCharges } from '@/lib/loyaltyChargeStore';
import { loadTransfers } from '@/lib/loyaltyTransferStore';
import { loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';

// Nights & Miles (P8-42a). Reads the database directly, like app/properties/page.tsx, and hands the
// client board exactly what `GET /api/v1/loyalty` returns: member numbers MASKED, balances as
// decimal text, dates as YYYY-MM-DD text. Unlike the properties page it maps no NUMERIC through
// Number(...) and no DATE through a JS Date — the store selects both as text — so a cash balance
// keeps its cents exactly and no server time zone can move an as-of date by a day.
//
// Same for both b8 users: there is no per-user filter, because they are peers over these rows. The
// proxy has already refused a request with no session before this renders.
//
// P8-42b: a membership with a linked credit card also carries that card's fee watch — the posted
// date of its most recent annual fee and where the expected benefit stands. The store finds the fee
// through the gift read path and never as any one viewer, so a gift-held row is a fee for nobody and
// this page shows the same dates to both users. It carries a date derived from a ledger row, never
// the row's text or amount, which makes it `numeric-only` in the gift surface registry (H12). This
// page still reads no ledger table itself; `loadOverview` does.
//
// P8-42e1: the `Hotel stays` section's payload is loaded beside the overview, by its own loader, and
// never inside it: the overview's shape is pinned and unchanged. It carries stays (dates, nights and
// MASKED confirmation codes) and held bookings, all read from the loyalty tables; no ledger row.
//
// P8-42e1b: the `Flights` section's payload is loaded the same way, by its own loader, in the same
// `Promise.all`. It carries flight legs (dates, airport, carrier and flight codes, MASKED confirmation
// codes) and held flight bookings, read from the loyalty tables alone; it counts nothing.
//
// P8-42e2: the redemptions payload is loaded the same way, by its own loader, in the same
// `Promise.all`. It carries masked codes, cash prices as decimal text and instrument ids, read from the
// loyalty tables alone; no ledger row. (P8-42i removed elite progress from the page, so its loader is
// no longer called here; the loader, its route and the stored yearly target are untouched.)
//
// P8-42e2c: the `Stay charges` payload is loaded the same way, by its own loader, in the same
// `Promise.all`. It is the first payload of this page that carries ledger rows one by one: a row's id,
// posted date, amount as decimal text and account name, read through the gift read path as viewer null
// with gift-held rows excluded for everyone, and never the row's text — so it stays `numeric-only` and
// both users see the same section. This page still reads no ledger table itself; the loader does.
//
// P8-42f: the `Point transfers` payload is loaded the same way, by its own loader, in the same
// `Promise.all`. It carries program and membership ids, point amounts as stored digit text and dates,
// read from the loyalty tables alone; no ledger row, reference, evidence key or member name.
//
// P8-42g: the expiry payload (findings and rules) is loaded the same way, by its own loader, in the same
// `Promise.all`. It carries program, membership and instrument ids, day counts, dates, an instrument's
// own description and the typed rules. Its one ledger-derived fact is the fee watch's `overdue` state,
// read by the overview's own fee watch (gift-held rows excluded for everyone), so the page stays
// `numeric-only` and both users see the same section. This page still reads no ledger table itself.
//
// P8-42i: four tabs (Balances, Trips, Certificates, Inbox), and the open one is the URL's `tab`, with
// no other parameter (the Balances `filter` was retired in P8-42i11). `searchParams` is a promise in
// this Next version and is awaited here; the raw `tab` value (a string, an array when the key is
// repeated, or absent) is handed to the board, which accepts only an exact known value and falls back
// to Balances otherwise. The
// page also renders when called with no props at all, as Balances. Every payload is still loaded
// whatever the tab, so a tab switch is a plain navigation and no loader a tab needs can be skipped.
//
// TV1b (SPEC-TV1b.md Q13, owner decisions D2, D14): Nights & Miles is a child page of Travel, at `/travel/miles`, reached by
// the Travel page's button. What it renders is exactly what `/travel` rendered (same loaders, same board, same tabs); the
// one addition is the back link "‹ Travel" above the title. The board keeps its own container, so the link sits in a
// strip of the same width and padding, pulled up against the title. Old `/travel?tab=balances|trips|certificates|inbox`
// links arrive here through the Travel page's redirect with every parameter kept.
type PageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export default async function TravelPage({ searchParams }: PageProps = {}) {
  const params = (await searchParams) ?? {};
  const [overview, bookings, flights, redemptions, charges, transfers, expiry] = await Promise.all([
    loadOverview(), loadBookings(), loadFlights(), loadRedemptions(), loadStayCharges(), loadTransfers(),
    loadLoyaltyExpiry(),
  ]);
  return (
    <>
      <div className="px-4 pt-4 sm:px-8 sm:pt-8 max-w-7xl mx-auto -mb-2 sm:-mb-6">
        <Link href="/travel" data-back="travel" className="inline-flex min-h-11 items-center text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">‹ Travel</Link>
      </div>
      <TravelBoard overview={overview} bookings={bookings} flights={flights} redemptions={redemptions} charges={charges} transfers={transfers} expiry={expiry} tab={params.tab} />
    </>
  );
}
