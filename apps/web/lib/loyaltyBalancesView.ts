// The /travel balances table (P8-42i) — what the page's URL asks for, and which marks each
// membership row carries. Pure: it reads the payloads the page already loads and the two query
// values, and nothing else. No database, no `next/*`, no clock.
//
// ─── EVERY MARK IS THE SERVER'S ───────────────────────────────────────────────────────────────
//
// A row carries at most three marks, and each is read from a server list or flag, never decided here:
//
//   the dot      — the membership's id is in `overview.inboxRead.screenshotDue` (decided in Postgres);
//   expiry       — a 42g finding whose `membershipId` is this membership's id, in payload order;
//   the tag      — an open transfer the server flags `overdue`, on the row its present side is placed on.
//
// No date is compared and no window or delay constant appears here. A finding is matched on its own
// `membershipId`, never on its program, so an inactivity finding on one member of a two-member program
// marks that member's row only. An overdue transfer whose side is not placed on a membership
// (`membershipId` null) marks no row: it stays visible in the Trips tab's transfers section.
//
// ─── COUNTS ARE OVER EVERY ROW, BEFORE THE FILTER ─────────────────────────────────────────────
//
// The chip counts are taken over all memberships whatever filter is open, so a chip says what it would
// show. "Needs attention" counts rows that carry at least one mark, so a row with two marks counts once.
//
// ─── THE URL IS THE STATE ─────────────────────────────────────────────────────────────────────
//
// The tab and the filter live in the query string, so a reload and a `router.refresh()` after an edit
// land on the same view. A value is taken only when it is exactly one of the known strings: absent,
// empty, repeated (`?tab=a&tab=b` arrives as an array), wrongly cased or unknown means the default.

import type {
  LoyaltyExpiry,
  LoyaltyFinding,
  LoyaltyInstrument,
  LoyaltyMembership,
  LoyaltyOverview,
  LoyaltyProgramKind,
  LoyaltyTransfers,
  LoyaltyUnit,
} from '@b8/contracts/loyalty';

export const TRAVEL_TABS = ['balances', 'trips', 'certificates', 'inbox'] as const;
export type TravelTab = (typeof TRAVEL_TABS)[number];

/** The kind chips in the order they are drawn; each is drawn only when a membership of that kind exists. */
export const KIND_FILTERS = ['hotel', 'airline', 'card_currency', 'travel_cash', 'car', 'other'] as const satisfies readonly LoyaltyProgramKind[];
export type BalanceFilter = LoyaltyProgramKind | 'attention';

/** A query value as the page receives it: absent, one string, or an array when the key is repeated. */
export type QueryValue = string | string[] | undefined;

/** The open tab: the value when it is exactly one of the four, Balances otherwise. */
export function travelTab(value: QueryValue): TravelTab {
  return typeof value === 'string' && (TRAVEL_TABS as readonly string[]).includes(value) ? (value as TravelTab) : 'balances';
}

/** The Balances filter: a program kind or `attention` when the value is exactly one, null (all rows) otherwise. */
export function balanceFilter(value: QueryValue): BalanceFilter | null {
  if (typeof value !== 'string') return null;
  if (value === 'attention' || (KIND_FILTERS as readonly string[]).includes(value)) return value as BalanceFilter;
  return null;
}

/** One membership row with its program and the marks the server's payloads put on it. */
export type BalanceRow = {
  m: LoyaltyMembership;
  programId: number;
  programName: string;
  programKind: LoyaltyProgramKind;
  defaultUnit: LoyaltyUnit;
  /** In `screenshotDue`. */
  due: boolean;
  /** The findings whose `membershipId` is this row's, in payload order. */
  findings: LoyaltyFinding[];
  /** An overdue open transfer's present side is placed on this membership. */
  lateTransfer: boolean;
  /** At least one of the three marks. */
  attention: boolean;
  /**
   * The membership's unused certificates and credits (`usedOn` null; P8-42i6), soonest expiry first,
   * unknown expiry last, then by id. A display list only: it marks nothing and counts toward no chip.
   */
  unused: LoyaltyInstrument[];
};

/** Soonest expiry first, unknown expiry last, then by id: `YYYY-MM-DD` text compares as dates. */
export function bySoonestExpiry(a: LoyaltyInstrument, b: LoyaltyInstrument): number {
  if (a.expiresOn !== b.expiresOn) {
    if (a.expiresOn === null) return 1;
    if (b.expiresOn === null) return -1;
    return a.expiresOn < b.expiresOn ? -1 : 1;
  }
  return a.id - b.id;
}

/**
 * One row per membership, in the order of `overview.cards` and of each card's memberships. A card
 * whose program is missing from `overview.programs` is skipped (its default unit would be guessed),
 * exactly as the old program cards skipped it; the server never sends one.
 */
export function balanceRows(overview: LoyaltyOverview, expiry?: LoyaltyExpiry, transfers?: LoyaltyTransfers): BalanceRow[] {
  const due = new Set(overview.inboxRead.screenshotDue);
  const unitOf = new Map(overview.programs.map((p) => [p.id, p.defaultUnit]));
  const findingsOf = new Map<number, LoyaltyFinding[]>();
  for (const f of expiry?.findings ?? []) findingsOf.set(f.membershipId, [...(findingsOf.get(f.membershipId) ?? []), f]);
  const unusedOf = new Map<number, LoyaltyInstrument[]>();
  for (const i of overview.instruments) if (i.usedOn === null) unusedOf.set(i.membershipId, [...(unusedOf.get(i.membershipId) ?? []), i]);
  const late = new Set<number>();
  for (const t of transfers?.transfers ?? []) {
    if (!t.overdue) continue;
    for (const side of [t.from, t.to]) if (side !== null && side.membershipId !== null) late.add(side.membershipId);
  }
  return overview.cards.flatMap((card) => {
    const defaultUnit = unitOf.get(card.programId);
    if (defaultUnit === undefined) return [];
    return card.memberships.map((m) => {
      const findings = findingsOf.get(m.id) ?? [];
      const row = { m, programId: card.programId, programName: card.programName, programKind: card.programKind, defaultUnit };
      const marks = { due: due.has(m.id), findings, lateTransfer: late.has(m.id) };
      const unused = [...(unusedOf.get(m.id) ?? [])].sort(bySoonestExpiry);
      return { ...row, ...marks, attention: marks.due || findings.length > 0 || marks.lateTransfer, unused };
    });
  });
}

/** Every chip's count, over all rows (never after the filter). */
export function chipCounts(rows: BalanceRow[]): { all: number; attention: number; kinds: Map<LoyaltyProgramKind, number> } {
  const kinds = new Map<LoyaltyProgramKind, number>();
  for (const r of rows) kinds.set(r.programKind, (kinds.get(r.programKind) ?? 0) + 1);
  return { all: rows.length, attention: rows.filter((r) => r.attention).length, kinds };
}

/** Whether a row is shown under a filter; null shows every row. */
export const matchesFilter = (row: BalanceRow, filter: BalanceFilter | null) =>
  filter === null || (filter === 'attention' ? row.attention : row.programKind === filter);

/**
 * The visible rows grouped by program, in order. A program whose rows are all filtered out has no
 * group (so no orphan heading), and the group's first VISIBLE row is the one that carries the
 * program's name, whichever membership it is.
 */
export function visibleGroups(rows: BalanceRow[], filter: BalanceFilter | null): BalanceRow[][] {
  const groups = new Map<number, BalanceRow[]>();
  for (const r of rows.filter((x) => matchesFilter(x, filter))) groups.set(r.programId, [...(groups.get(r.programId) ?? []), r]);
  return [...groups.values()];
}
