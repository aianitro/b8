'use client';

// The Balances tab of /travel (P8-42i): one table of every membership, grouped by program in the order
// of `overview.cards`, right under the tabs. Attention is a mark on a row, never a section: nothing above
// the first row is amber, carries a count beside a title, or says what needs doing (D3).
//
// NO FILTER BAR (P8-42i11, owner decision): the All, kind and Needs attention chips are gone, since
// there are few programs and scrolling is no burden. Every row is always shown, and an old `filter=`
// link shows the whole table.
//
// "TODAY" FOR THE AGE WORDS is the device's calendar day, read through `useSyncExternalStore`: its
// server snapshot is null, so the server's html and the client's hydration render are the same (the
// as-of date stands in for the age), and the device's day replaces it right after hydration. No
// server clock can then disagree with the device's near midnight or across time zones, and nothing
// warns about a hydration mismatch. A test passes `today` to fix it.

import { useSyncExternalStore } from 'react';
import type { LoyaltyExpiry, LoyaltyOverview, LoyaltyTransfers } from '@b8/contracts/loyalty';
import { localIsoDate } from '@/lib/localDate';
import { balanceRows, groupRows } from '@/lib/loyaltyBalancesView';
import LoyaltyMembershipLine, { ROW_GRID } from './LoyaltyMembershipLine';

const noSubscription = () => () => {};

export default function TravelBalancesTable({ overview, expiry, transfers, today }: {
  overview: LoyaltyOverview;
  expiry?: LoyaltyExpiry;
  transfers?: LoyaltyTransfers;
  today?: string;
}) {
  const deviceDay = useSyncExternalStore(noSubscription, () => localIsoDate(), () => null);
  const day = today ?? deviceDay;
  const rows = balanceRows(overview, expiry, transfers);
  const groups = groupRows(rows);
  const programOf = new Map(overview.programs.map((p) => [p.id, p]));
  const monthsOf = new Map((expiry?.rules ?? []).map((r) => [r.programId, r.months]));
  const fromMail = new Map(overview.inboxRead.fromMail.map((f) => [f.membershipId, f]));
  // "Link a card" (P8-42b) offers the server's credit cards less the ones a membership already holds.
  const taken = new Set(rows.map((r) => r.m.cardAccountId));
  const cardChoices = overview.cardAccounts.filter((a) => !taken.has(a.id));

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">No memberships yet. Add a person, then a membership.</p>
      ) : (
        <div className="border-t border-gray-200">
          <div aria-hidden="true" className={`${ROW_GRID} hidden sm:grid border-b border-gray-200 py-2 text-xs font-medium text-gray-400`}>
            <span>Program</span><span>Member</span><span className="text-right">Balance</span><span>Updated</span>
            <span>Tier</span><span>Expires</span>
          </div>
          {groups.map((group) => group.map((row, i) => (
            <LoyaltyMembershipLine key={row.m.id} row={row} first={i === 0} today={day} program={programOf.get(row.programId)}
              cardChoices={cardChoices} fromMail={fromMail.get(row.m.id)} ruleMonths={expiry ? (monthsOf.get(row.programId) ?? null) : undefined} />
          )))}
        </div>
      )}
      {expiry?.hasMore && <p className="mt-2 text-xs text-gray-400">Showing the soonest findings only.</p>}
    </div>
  );
}
