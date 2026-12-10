'use client';

// The Balances tab of /travel (P8-42i): the filter chips, then one table of every membership, grouped
// by program in the order of `overview.cards`. Attention is a mark on a row, never a section: nothing
// above the first row is amber, carries a count beside a title, or says what needs doing (D3).
//
// THE CHIPS ARE LINKS, so the filter lives in the URL with the tab and survives a reload or a
// `router.refresh()`. All and Needs attention are always drawn, with their count even at zero; a
// program-kind chip is drawn only when a membership of that kind exists, so a kind chip never reads 0.
// Every count is over all rows, whatever filter is open.
//
// "TODAY" FOR THE AGE WORDS is the device's calendar day, read through `useSyncExternalStore`: its
// server snapshot is null, so the server's html and the client's hydration render are the same (the
// as-of date stands in for the age), and the device's day replaces it right after hydration. No
// server clock can then disagree with the device's near midnight or across time zones, and nothing
// warns about a hydration mismatch. A test passes `today` to fix it.

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Car, CreditCard, Hotel, Plane, Tag, Wallet, type LucideIcon } from 'lucide-react';
import type { LoyaltyExpiry, LoyaltyOverview, LoyaltyProgramKind, LoyaltyTransfers } from '@b8/contracts/loyalty';
import { localIsoDate } from '@/lib/localDate';
import { balanceRows, chipCounts, KIND_FILTERS, visibleGroups, type BalanceFilter } from '@/lib/loyaltyBalancesView';
import LoyaltyMembershipLine, { ROW_GRID } from './LoyaltyMembershipLine';

const CHIP_LABEL: Record<LoyaltyProgramKind | 'attention', string> = {
  hotel: 'Hotels', airline: 'Airlines', card_currency: 'Card points', travel_cash: 'Travel cash', car: 'Car', other: 'Other',
  attention: 'Needs attention',
};
const noSubscription = () => () => {};

/**
 * The program kinds as icons in their filter chips (P8-42i9). The word stays in the chip as a visually
 * hidden label and as its `title`, so the chip's accessible name and text content are still
 * `<Label> <count>`; only the eye sees the icon. `All` and `Needs attention` keep their words.
 */
const KIND_ICON: Record<LoyaltyProgramKind, LucideIcon> = {
  hotel: Hotel, airline: Plane, card_currency: CreditCard, travel_cash: Wallet, car: Car, other: Tag,
};

function Chip({ value, label, count, active, icon: Icon }: { value: string; label: string; count: number; active: boolean; icon?: LucideIcon }) {
  const href = value === 'all' ? '/travel?tab=balances' : `/travel?tab=balances&filter=${value}`;
  const look = `inline-flex min-h-8 items-center rounded-full px-3 text-xs font-medium whitespace-nowrap ${active ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`;
  if (Icon === undefined) {
    return (
      <Link href={href} data-filter={value} aria-current={active ? 'true' : undefined} className={look}>
        {`${label} ${count}`}
      </Link>
    );
  }
  return (
    <Link href={href} data-filter={value} aria-current={active ? 'true' : undefined} title={label} className={`${look} gap-1`}>
      <Icon size={16} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">{label}</span>
      <span>{` ${count}`}</span>
    </Link>
  );
}

export default function TravelBalancesTable({ overview, expiry, transfers, filter, today }: {
  overview: LoyaltyOverview;
  expiry?: LoyaltyExpiry;
  transfers?: LoyaltyTransfers;
  filter: BalanceFilter | null;
  today?: string;
}) {
  const deviceDay = useSyncExternalStore(noSubscription, () => localIsoDate(), () => null);
  const day = today ?? deviceDay;
  const rows = balanceRows(overview, expiry, transfers);
  const counts = chipCounts(rows);
  const groups = visibleGroups(rows, filter);
  const programOf = new Map(overview.programs.map((p) => [p.id, p]));
  const monthsOf = new Map((expiry?.rules ?? []).map((r) => [r.programId, r.months]));
  const fromMail = new Map(overview.inboxRead.fromMail.map((f) => [f.membershipId, f]));
  // "Link a card" (P8-42b) offers the server's credit cards less the ones a membership already holds.
  const taken = new Set(rows.map((r) => r.m.cardAccountId));
  const cardChoices = overview.cardAccounts.filter((a) => !taken.has(a.id));

  return (
    <div>
      <nav aria-label="Filter memberships" className="mb-3 flex flex-wrap gap-2">
        <Chip value="all" label="All" count={counts.all} active={filter === null} />
        {KIND_FILTERS.filter((k) => counts.kinds.has(k)).map((k) => (
          <Chip key={k} value={k} label={CHIP_LABEL[k]} count={counts.kinds.get(k) ?? 0} active={filter === k} icon={KIND_ICON[k]} />
        ))}
        <Chip value="attention" label={CHIP_LABEL.attention} count={counts.attention} active={filter === 'attention'} />
      </nav>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">No memberships yet. Add a person, then a membership.</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-gray-400">Nothing matches this filter.</p>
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
