'use client';

// Nights & Miles (P8-42a) — the /travel page body: the add controls, one card per program somebody
// holds, then the certificates and credits. Exactly those two parts; later steps add the rest.
//
// Everything here arrives as server props with member numbers MASKED (`loadOverview`). Nothing is
// fetched on render; each edit is a write in an event handler followed by `router.refresh()`.
//
// "Needs a screenshot" (P8-42d) sits right under the heading, before anything to add or edit: it is
// the one part of the page that asks the person to do something, and it renders nothing when nobody
// is due.
//
// "Hotel stays" (P8-42e1) follows the program cards: it is per membership too, and it renders only
// when the page passed its payload and that payload has something to show.
//
// "Flights" (P8-42e1b) follows "Hotel stays", under the same rule: optional, and drawn only when its
// payload has an airline membership, a flight or a held booking. It is a section of its own rather
// than part of the stays section, whose wording is pinned and whose count line is about nights.
//
// The redemptions and elite sections (P8-42e2) follow "Flights", each under the same rule: optional,
// and drawn only when its payload has something to show (a listed redemption; a hotel membership).
// Each has its own component and its own loader, so neither the stays nor the flights section, nor
// any payload they read, changes.
//
// The stay-charge section (P8-42e2c) follows the redemptions, under the same rule: optional, its own
// component and loader, and drawn only when a stay holds a shown link or has an offered charge.
//
// The point transfers section (P8-42f) follows the stay charges, under the same rule: optional, its own
// component and loader, and drawn when there is a transfer or when one household member holds two
// programs that can transfer (so a transfer can be typed).
//
// The expiry section (P8-42g) sits right after "Needs a screenshot" and before anything to add:
// it says what is about to be lost. Optional like the others, but drawn whenever its payload is passed,
// even with nothing due, because its inactivity rule form must be reachable before any rule exists.
//
// The "Link a card" choices (P8-42b) are the server's credit cards less the ones a membership already
// holds: one card earns into one membership, so a taken card is not offered.

import type { LoyaltyBookings, LoyaltyOverview } from '@b8/contracts/loyalty';
import type { LoyaltyFlights } from '@b8/contracts/loyalty';
import type { LoyaltyElite, LoyaltyRedemptions } from '@b8/contracts/loyalty';
import type { LoyaltyStayCharges } from '@b8/contracts/loyalty';
import type { LoyaltyTransfers } from '@b8/contracts/loyalty';
import type { LoyaltyExpiry } from '@b8/contracts/loyalty';
import LoyaltyAddPanel from './LoyaltyAddPanel';
import LoyaltyProgramCard from './LoyaltyProgramCard';
import LoyaltyInstrumentList from './LoyaltyInstrumentList';
import LoyaltyInboxPanel from './LoyaltyInboxPanel';
import LoyaltyScreenshotDue from './LoyaltyScreenshotDue';
import LoyaltyStaysSection from './LoyaltyStaysSection';
import LoyaltyFlightsSection from './LoyaltyFlightsSection';
import LoyaltyRedemptionsSection from './LoyaltyRedemptionsSection';
import LoyaltyEliteSection from './LoyaltyEliteSection';
import LoyaltyChargesSection from './LoyaltyChargesSection';
import LoyaltyTransfersSection from './LoyaltyTransfersSection';
import LoyaltyExpirySection from './LoyaltyExpirySection';

export default function TravelBoard({ overview, bookings, flights, redemptions, elite, charges, transfers, expiry }: {
  overview: LoyaltyOverview;
  bookings?: LoyaltyBookings;
  flights?: LoyaltyFlights;
  redemptions?: LoyaltyRedemptions;
  elite?: LoyaltyElite;
  charges?: LoyaltyStayCharges;
  transfers?: LoyaltyTransfers;
  expiry?: LoyaltyExpiry;
}) {
  const programOf = new Map(overview.programs.map((p) => [p.id, p]));
  const taken = new Set(overview.cards.flatMap((c) => c.memberships.map((m) => m.cardAccountId)));
  const cardChoices = overview.cardAccounts.filter((a) => !taken.has(a.id));
  // What mail said about expiries and instruments, by membership (P8-42c2).
  const fromMail = new Map(overview.inboxRead.fromMail.map((f) => [f.membershipId, f]));
  const holderOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Nights &amp; Miles</h1>
        <p className="text-xs text-gray-400 mt-1">
          {overview.cards.length === 0
            ? 'No memberships yet'
            : `${overview.cards.length} program${overview.cards.length === 1 ? '' : 's'} · ${holderOf.size} membership${holderOf.size === 1 ? '' : 's'}`}
        </p>
      </div>
      <LoyaltyScreenshotDue overview={overview} />
      {expiry && <LoyaltyExpirySection expiry={expiry} overview={overview} />}
      <LoyaltyAddPanel overview={overview} />
      {overview.cards.length === 0 ? (
        <p className="mb-8 text-sm text-gray-400">No memberships yet. Add a person, then a membership.</p>
      ) : (
        <div className="mb-8 grid gap-4">
          {overview.cards.map((card) => {
            const program = programOf.get(card.programId);
            return program ? <LoyaltyProgramCard key={card.programId} card={card} program={program} cardChoices={cardChoices} fromMail={fromMail} /> : null;
          })}
        </div>
      )}
      {bookings && <LoyaltyStaysSection bookings={bookings} overview={overview} />}
      {flights && <LoyaltyFlightsSection flights={flights} overview={overview} />}
      {redemptions && <LoyaltyRedemptionsSection redemptions={redemptions} overview={overview} />}
      {charges && <LoyaltyChargesSection charges={charges} overview={overview} />}
      {transfers && <LoyaltyTransfersSection transfers={transfers} overview={overview} />}
      {bookings && elite && <LoyaltyEliteSection bookings={bookings} elite={elite} overview={overview} />}
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Certificates &amp; credits</h2>
      <LoyaltyInstrumentList instruments={overview.instruments} holderOf={holderOf} />
      {/* P8-42c1: forwarded loyalty mail — polling, forwarding health and coverage. */}
      <div className="mt-8">
        <LoyaltyInboxPanel overview={overview} />
      </div>
    </div>
  );
}
