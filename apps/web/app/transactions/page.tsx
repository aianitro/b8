export const dynamic = 'force-dynamic';

import { loadSuggestions } from '@/lib/categorySuggester';
import { Suspense } from 'react';
import Link from 'next/link';
import { ReceiptText, Upload } from 'lucide-react';
import db from '@/lib/db';
import type { Transaction } from '@b8/contracts/types';
import { loadCategoryOptions } from '@/lib/categoryOptionsRead';
import TransactionFilter from '@/components/TransactionFilter';
import TransactionTable from '@/components/TransactionTable';
import { giftHoldSql, visibleTransactions, type GiftHold, type GiftViewer } from '@/lib/giftReadPath';
import { pageViewer } from '@/lib/giftViewer';
import { tripBadgeSql, type TripBadgeRef } from '@/lib/transactionTripBadge';

type GroupPeer = { account_name: string; amount: string };

type TxRow = Transaction & {
  account_name: string;
  account_landscape: string;
  transfer_group_id: number | null;
  group_peers: GroupPeer[] | null;
  /** Explicit tag; null means the attribution is inherited from the account. */
  property_id: number | null;
  /** Nickname of the property this lands on either way — null if it lands on none. */
  effective_property: string | null;
  // Plaid's enrichment (P6-40b), for the row's mark and detail line. Display only.
  logo_url: string | null;
  authorized_date: string | null;
  location_city: string | null;
  location_region: string | null;
  has_receipt: boolean;
  /**
   * The giver's hold on this row (UX2): set only when the viewer gave the gift holding it and it is
   * not yet revealed. As selected it is NULL on every other row; `getData` then removes the key, so
   * a row with no hold reaches the table with no `gift_hold` key at all — see the note there.
   */
  gift_hold?: GiftHold;
  /**
   * The trip this row is linked to (TR1g), for the badge beside the merchant. ALWAYS PRESENT, unlike
   * `gift_hold`: `null` on a row with no link and `null` on a row gift-masked for this viewer, the
   * same value in both cases, so the key itself says nothing about gifts. See `tripBadgeSql`.
   */
  trip: TripBadgeRef | null;
};

type AccountOption = { id: string; name: string; landscape: string };

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

/**
 * `2026-09-23` as `Sep 23, 2026` — or `Sep 21` when it is the opening half of a range that ends
 * in the same year, where repeating the year twice in one heading says nothing twice.
 *
 * Parsed by hand rather than through `new Date(iso)`. That constructor reads a bare `YYYY-MM-DD`
 * as UTC midnight and then renders it in the local zone, so west of Greenwich every date in this
 * heading would come out a day early — the classic off-by-one, and one nobody notices until a
 * heading and the rows under it disagree about which day they are.
 */
/** Whether two `YYYY-MM-DD` strings fall in the same calendar year. */
function sameYear(a: string, b: string): boolean {
  return a.slice(0, 4) === b.slice(0, 4);
}

function prettyDate(iso: string, withYear = true): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const short = MONTH_NAMES[m - 1]?.slice(0, 3) ?? iso;
  return withYear ? `${short} ${d}, ${y}` : `${short} ${d}`;
}

async function getData(
  /** Who is looking (P7-41b) — see the note on the two queries below. */
  viewer: GiftViewer,
  uncategorizedOnly: boolean,
  watchedOnly: boolean,
  accountId: string | null,
  categories: string[],
  month: number | null,
  search: string | null,
  dateFrom: string | null,
  dateTo: string | null,
  amountMin: number | null,
  amountMax: number | null,
  transferGroup: number | null,
  /** Exact payee, case- and whitespace-insensitive — see the note at the WHERE clause. */
  merchant: string | null,
) {
  const conds: string[] = [];
  const args: (string | number | string[])[] = [];

  if (accountId) {
    args.push(accountId);
    conds.push(`t.account_id = $${args.length}`);
  }
  if (uncategorizedOnly) conds.push('t.mapped_category IS NULL AND t.hidden = FALSE');
  // No `hidden = FALSE` here, unlike the uncategorized filter above. Hiding a transaction says
  // "do not count this"; watching one says "I am not finished with this". Both can be true of the
  // same row — a charge excluded from the budget while its refund is chased is exactly that — and
  // dropping hidden rows from this filter would lose the entry that most needs chasing.
  if (watchedOnly) conds.push('t.watched_at IS NOT NULL');
  // One branch for one category and for many: `= ANY($n)` over a text[] is the same plan as `=`
  // for a single element, and a second branch would be a second place for the predicate to drift.
  if (categories.length > 0) {
    args.push(categories);
    conds.push(`t.mapped_category = ANY($${args.length})`);
  }
  if (month) {
    args.push(month);
    conds.push(`EXTRACT(MONTH FROM t.date) = $${args.length}`);
    conds.push(`EXTRACT(YEAR FROM t.date) = EXTRACT(YEAR FROM CURRENT_DATE)`);
  }
  if (search) {
    args.push(`%${search}%`);
    const n = args.length;
    const num = parseFloat(search.replace(/,/g, ''));
    if (!isNaN(num)) {
      args.push(`${Math.abs(num)}%`);
      const m = args.length;
      conds.push(`(t.merchant_name ILIKE $${n} OR t.name ILIKE $${n} OR ABS(t.amount)::text LIKE $${m})`);
    } else {
      conds.push(`(t.merchant_name ILIKE $${n} OR t.name ILIKE $${n})`);
    }
  }
  if (dateFrom) {
    args.push(dateFrom);
    conds.push(`t.date >= $${args.length}`);
  }
  if (dateTo) {
    args.push(dateTo);
    conds.push(`t.date <= $${args.length}`);
  }
  if (amountMin !== null) {
    args.push(amountMin);
    conds.push(`ABS(t.amount) >= $${args.length}`);
  }
  if (amountMax !== null) {
    args.push(amountMax);
    conds.push(`ABS(t.amount) <= $${args.length}`);
  }
  if (merchant) {
    args.push(merchant);
    // EXACT, matching `lib/domain/categoryRules.ts` rather than the substring `search` above. This
    // is how the /rules page opens the rows behind a payee rule's count, and a substring would show
    // rows that rule does not cover — "Tony's" would bring back "Tony's Auto Body", and the figure
    // on the rules page would disagree with the list it just opened.
    conds.push(`LOWER(TRIM(t.merchant_name)) = LOWER(TRIM($${args.length}))`);
  }
  if (transferGroup !== null) {
    args.push(transferGroup);
    conds.push(`t.transfer_group_id = $${args.length}`);
  }

  const where = conds.length ? `AND ${conds.join(' AND ')}` : '';

  // BOTH THE LIST AND ITS COUNTS READ THE LEDGER AS `viewer` SEES IT (P7-41b). The search and payee
  // filters above match on merchant and name, so run against `transactions` itself they would find a
  // gift's real merchant for the person it is for — an empty-looking page with "1 transaction" at
  // the top is still an answer. Through `visibleTransactions(viewer)` a held row matches as `Gift`
  // and nothing else, and it still matches an amount search. Unfiltered, every figure here is the
  // same for every viewer: amounts, categories and `hidden` are not masked. The one exception is the
  // watched chip, which counts a flag that is itself row content and so follows the list.
  const rowsSource = visibleTransactions(viewer);
  const [txns, cats, counts, accounts, props] = await Promise.all([
    db.query<Omit<TxRow, 'gift_hold'> & { gift_hold: GiftHold | null }>(
      `SELECT t.id, t.plaid_transaction_id, t.account_id, t.date::text AS date,
              t.amount, t.name, t.merchant_name, t.plaid_category, t.mapped_category,
              t.rule_applied, t.created_at, t.transfer_group_id, t.hidden,
              t.watched_at::text AS watched_at, t.note,
              -- Enrichment for display: columns only, no join, so the row set is unchanged. The
              -- authorized date as text, like the posted one, so the two compare as strings and
              -- no zone moves it on the way to the client. Never the retained raw Plaid object:
              -- it is large, and this whole result set is shipped to the browser.
              t.logo_url, t.authorized_date::text AS authorized_date,
              t.location_city, t.location_region,
              -- Whether a receipt photo is attached. False on a row a gift masks for this viewer: like the
              -- note, its existence is a fact about content that is not theirs yet.
              (NOT t.gift_masked AND EXISTS (SELECT 1 FROM transaction_receipts r WHERE r.transaction_id = t.id)) AS has_receipt,
              a.name AS account_name, a.landscape AS account_landscape,
              t.property_id,
              (SELECT p.nickname FROM properties p
                WHERE p.id = COALESCE(t.property_id, a.property_id)) AS effective_property,
              (SELECT jsonb_agg(jsonb_build_object('account_name', a2.name, 'amount', t2.amount) ORDER BY t2.id)
                 FROM transactions t2 JOIN accounts a2 ON a2.id = t2.account_id
                WHERE t2.transfer_group_id = t.transfer_group_id AND t2.id != t.id
              ) AS group_peers,
              -- The giver's mark (UX2): a recipient name and a reveal date, selected only when THIS
              -- viewer gave the gift holding the row and Postgres's CURRENT_DATE is before the reveal
              -- — the masking's own clock, in the masking's own statement. NULL for everyone else,
              -- who is therefore never sent the name. Last in the list, so removing it below leaves
              -- every other key where it was.
              ${giftHoldSql('t', viewer)} AS gift_hold,
              -- The linked trip for the row's badge (TR1g): a scalar subquery over the masked relation,
              -- so a masked row selects NULL here and the trip's id and name never reach the payload.
              -- Never removed below, unlike gift_hold, which getData still moves to the end.
              ${tripBadgeSql('t')} AS trip
       FROM ${rowsSource} t
       JOIN accounts a ON a.id = t.account_id
       WHERE 1=1 AND a.track_transactions = TRUE ${where} ORDER BY t.date DESC, t.id DESC`,
      args
    ),
    // Was this query, spelled here. Lifted to `lib/categoryOptionsRead.ts` when the dashboard's
    // row editors needed the same list: `ORDER BY name` is load-bearing for the grouping that
    // follows, and two spellings of one list eventually order differently.
    loadCategoryOptions(),
    db.query<{ total: string; uncategorized: string; watched: string; sum: string; sum_budgeted: string;
                sum_out: string; sum_in: string }>(
      `SELECT COUNT(*)::text AS total,
              COUNT(*) FILTER (WHERE mapped_category IS NULL AND t.hidden = FALSE)::text AS uncategorized,
              -- Counted over the SAME filtered set as the uncategorized count above, not over the
              -- whole table. That is this page's existing convention for a chip count, and one chip
              -- counting the world while its neighbour counts the current view would be two
              -- meanings for the same-looking number.
              COUNT(*) FILTER (WHERE t.watched_at IS NOT NULL)::text AS watched,
              COALESCE(SUM(t.amount), 0)::text AS sum,
              -- The total the budget grid computes, over the same rows: a hidden transaction is
              -- listed here (greyed) but counted nowhere in budget math, so a drilldown summing
              -- them would contradict the very cell it was opened from. Two totals rather than
              -- one, because the plain ledger view still wants every row it is showing.
              COALESCE(SUM(t.amount) FILTER (WHERE t.hidden = FALSE), 0)::text AS sum_budgeted,
              -- THE TWO SIDES, UNNETTED, for arrivals from a card that reported only one of them.
              -- A net is the right figure for the ledger view and the wrong one under a tap on
              -- "This Week", where a single credit-card payment is larger than the whole week of
              -- spending and flips the headline to money IN. Computed here rather than derived
              -- from the net, which has already lost the split by the time it arrives.
              COALESCE(SUM(t.amount) FILTER (WHERE t.amount > 0 AND t.hidden = FALSE), 0)::text AS sum_out,
              COALESCE(ABS(SUM(t.amount) FILTER (WHERE t.amount < 0 AND t.hidden = FALSE)), 0)::text AS sum_in
       FROM ${rowsSource} t JOIN accounts a ON a.id = t.account_id
       WHERE a.track_transactions = TRUE ${where}`,
      args
    ),
    db.query<AccountOption>(
      `SELECT a.id, a.name, a.landscape
       FROM accounts a
       JOIN transactions t ON t.account_id = a.id
       GROUP BY a.id, a.name, a.landscape
       ORDER BY a.name`
    ),
    db.query<{ id: number; nickname: string }>(
      'SELECT id, nickname FROM properties ORDER BY nickname'
    ),
  ]);
  return {
    // NO HOLD IS NO KEY, not a null one. These rows are serialized into the page's flight data as
    // the table's props, and a `gift_hold: null` on every row would make the recipient's payload
    // differ from what it was before the mark existed — a difference that says "this page can carry
    // something about gifts" to the one person it must say nothing to. Only the giver's held rows
    // keep the key, and it stays last, after every key the row already had.
    transactions: txns.rows.map(({ gift_hold, ...row }): TxRow => (gift_hold === null ? row : { ...row, gift_hold })),
    categories: cats,
    total: Number(counts.rows[0].total),
    uncategorized: Number(counts.rows[0].uncategorized),
    watched: Number(counts.rows[0].watched),
    sum: Number(counts.rows[0].sum),
    sumBudgeted: Number(counts.rows[0].sum_budgeted),
    sumOut: Number(counts.rows[0].sum_out),
    sumIn: Number(counts.rows[0].sum_in),
    accounts: accounts.rows,
    properties: props.rows,
  };
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Math.abs(n));

type DrillBudgetRow = {
  name: string;
  is_income: boolean;
  annual_budget: string;
  monthly_amounts: string[] | null;
};

/**
 * The plan a drilldown's transactions are measured against. The budget grid prints a month's
 * budget under its actual, and following that cell through to the transactions used to drop it —
 * the page that exists to explain a number arrived without the number it is being judged by.
 *
 * Mirrors monthsBudget() in BudgetMonthlyGrid.tsx: an explicit 12-month schedule wins, otherwise
 * the annual budget spreads evenly. Keyed on name alone, exactly as this page's own transaction
 * filter is — `mapped_category` carries no landscape, so a name resolves here the same way it
 * resolves there. No name currently spans both books; if one ever does, both rows are summed,
 * which is the same total the grid's two rows would show.
 *
 * Returns null when no drilled category carries a budget at all, which is the difference between
 * "the plan is zero" and "there is no plan" — the caller prints nothing rather than a false $0.
 */
async function getDrilldownBudget(categories: string[], month: number) {
  const { rows } = await db.query<DrillBudgetRow>(
    // The month's plan from effective_budget(), so a carry of unspent money into it counts.
    `SELECT bc.name, bc.is_income, bc.annual_budget::text, eb.monthly_amounts::text[] AS monthly_amounts
       FROM budget_categories bc
       JOIN effective_budget($2) eb ON eb.category_id = bc.id
      WHERE bc.name = ANY($1) AND bc.exclude_from_budget = FALSE`,
    [categories, new Date().getFullYear()]
  );
  if (rows.length === 0) return null;
  const budget = rows.reduce((sum, r) => {
    const schedule = r.monthly_amounts;
    return sum + (schedule && schedule.length === 12
      ? Number(schedule[month - 1])
      : Number(r.annual_budget) / 12);
  }, 0);
  // Income and expense are compared in opposite directions, so a mixed drilldown has no single
  // "over" to report. Treated as expense unless every row is income — the same rule the grid's
  // per-row colouring uses, applied to the set.
  return { budget, isIncome: rows.every((r) => r.is_income), rowCount: rows.length };
}

export default async function TransactionsPage({
  searchParams,
}: {
  // `category` is REPEATABLE — `?category=A&category=B` — rather than a comma-joined string,
  // because category names are user-typed and may contain a comma. A separator that can appear
  // inside a value is a parser that silently splits one category into two.
  searchParams: Promise<{
    filter?: string; account?: string; category?: string | string[]; month?: string; search?: string;
    dateFrom?: string; dateTo?: string; amountMin?: string; amountMax?: string; transferGroup?: string;
    merchant?: string;
    from?: string;
  }>;
}) {
  const {
    filter, account, category, month, search, dateFrom, dateTo, amountMin, amountMax, transferGroup,
    merchant,
    from,
  } = await searchParams;

  const uncategorizedOnly = filter === 'uncategorized';
  const watchedOnly = filter === 'watched';
  const accountId = account ?? null;
  const drillCategories = (Array.isArray(category) ? category : category ? [category] : [])
    .map((c) => c.trim())
    .filter(Boolean);
  const drillMonth = month ? parseInt(month, 10) : null;
  const searchQuery = search?.trim() || null;
  const dateFromValue = dateFrom || null;
  const dateToValue = dateTo || null;
  const amountMinValue = amountMin ? parseFloat(amountMin) : null;
  const amountMaxValue = amountMax ? parseFloat(amountMax) : null;
  const transferGroupValue = transferGroup ? parseInt(transferGroup, 10) : null;
  const merchantValue = merchant?.trim() || null;

  const { transactions, categories, total, uncategorized, watched, sum, sumBudgeted, sumOut, sumIn, accounts, properties } = await getData(
    await pageViewer('/transactions'),
    uncategorizedOnly, watchedOnly, accountId, drillCategories, drillMonth, searchQuery,
    dateFromValue, dateToValue,
    amountMinValue !== null && !isNaN(amountMinValue) ? amountMinValue : null,
    amountMaxValue !== null && !isNaN(amountMaxValue) ? amountMaxValue : null,
    transferGroupValue !== null && !isNaN(transferGroupValue) ? transferGroupValue : null,
    merchantValue,
  );
  // Pending category suggestions for the unfiled rows on screen — see lib/categorySuggester.ts.
  const suggestions = Object.fromEntries(
    await loadSuggestions(transactions.filter((t) => t.mapped_category === null).map((t) => t.id))
  );

  const isDrilldown = drillCategories.length > 0 && Boolean(drillMonth);
  const drillBudget = isDrilldown ? await getDrilldownBudget(drillCategories, drillMonth as number) : null;
  // `sum` is signed the ledger's way (expenses positive). Flip income so both sides of the
  // comparison below mean "counts toward this category", as they do in the grid.
  const drillActual = drillBudget?.isIncome ? -sumBudgeted : sumBudgeted;
  const drillVariance = drillBudget ? drillActual - drillBudget.budget : 0;
  const drillPct = drillBudget && drillBudget.budget > 0
    ? Math.round((drillActual / drillBudget.budget) * 100)
    : null;
  // Only a single category has one budget to edit. A multi-category drilldown sums a plan it
  // cannot send anyone to change, so it reports the total and offers no link.
  const drillEditHref = drillCategories.length === 1
    ? `/categories/${encodeURIComponent(drillCategories[0])}`
    : null;
  // Names, not a count, while they still fit a heading. "3 categories · September 2026" tells the
  // owner nothing about which three, and the whole reason they clicked was to see which.
  const drillCategoryLabel = drillCategories.length <= 3
    ? drillCategories.join(', ')
    : `${drillCategories.slice(0, 2).join(', ')} +${drillCategories.length - 2} more`;
  const drillLabel = isDrilldown
    ? `${drillCategoryLabel} · ${MONTH_NAMES[(drillMonth ?? 1) - 1]} ${new Date().getFullYear()}`
    : null;
  const isTransferGroup = Boolean(transferGroupValue !== null && !isNaN(transferGroupValue));

  /**
   * The view is EXACTLY a closed date range and nothing else — a heading and a total can then
   * speak for it.
   *
   * It was built for the dashboard's Today and This Week cards and gated on `from=dashboard`.
   * Those cards were removed on 2026-09-24, which would have left this unreachable, so the gate
   * became what it should always have been: a question about the FILTERS rather than about where
   * the reader came from. Setting the two date inputs in the bar above now gets the same heading
   * and the same split.
   *
   * Every other narrowing disqualifies it, and that is the point. "Sep 21 – Sep 23" over rows that
   * are also filtered to one merchant, one account or one category is a heading that describes a
   * third of what the reader is looking at.
   *
   * NAMED BY ITS DATES, never "Today" — the label has to survive being reopened from history
   * tomorrow, when a heading reading "Today" over yesterday's rows would be a lie the page tells
   * with a straight face.
   */
  const isMerchant = merchantValue !== null;
  const isDateRange = !isDrilldown && !isTransferGroup && !isMerchant
    && Boolean(dateFromValue && dateToValue)
    && drillCategories.length === 0 && !searchQuery && !accountId
    && !uncategorizedOnly && !watchedOnly
    && amountMinValue === null && amountMaxValue === null
    && transferGroupValue === null;
  const dateRangeLabel = isDateRange
    ? (dateFromValue === dateToValue
        ? prettyDate(dateToValue as string)
        // The year is dropped from the opening date only when both ends share one. A week running
        // Dec 28 to Jan 3 is a real week this link can produce, and "Dec 28 – Jan 3, 2027" puts
        // the wrong year on the first date by implication.
        : `${prettyDate(dateFromValue as string, !sameYear(dateFromValue as string, dateToValue as string))} – ${prettyDate(dateToValue as string)}`)
    : null;
  // Where the breadcrumb goes back to. A drilldown opened from the dashboard that offers "← Budget"
  // is a back link that lies about where the owner came from, so the origin travels in the URL
  // rather than being assumed. Budget stays the default: every link that predates `from` is one.
  const origin = from === 'dashboard'
    ? { href: '/dashboard', label: 'Dashboard' }
    : { href: '/budget?view=monthly', label: 'Budget' };

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto">
      {isDrilldown && (
        <div className="flex items-center gap-2 mb-4 text-sm">
          <a href={origin.href} className="text-slate-400 hover:text-slate-600 transition-colors flex items-center gap-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
            {origin.label}
          </a>
          <span className="text-slate-300">/</span>
          <span className="text-slate-600 font-medium">{drillLabel}</span>
        </div>
      )}

      {/* The breadcrumb needs an origin, and only `from` carries one — a range typed into the
          filter bar was not arrived at from anywhere. It earns one when it HAS an origin for a
          reason the desktop hides: an installed PWA has no back button, and iOS's edge swipe is
          a gesture rather than an affordance. */}
      {isDateRange && from && (
        <div className="flex items-center gap-2 mb-4 text-sm">
          <a href={origin.href} className="text-slate-400 hover:text-slate-600 transition-colors flex items-center gap-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
            {origin.label}
          </a>
          <span className="text-slate-300">/</span>
          <span className="text-slate-600 font-medium">{dateRangeLabel}</span>
        </div>
      )}

      {isTransferGroup && (
        <div className="flex items-center gap-2 mb-4 text-sm">
          <a href="/transactions" className="text-slate-400 hover:text-slate-600 transition-colors flex items-center gap-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
            Transactions
          </a>
          <span className="text-slate-300">/</span>
          <span className="text-violet-600 font-medium">Transfer group</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">
            {isDrilldown ? drillLabel
              : isTransferGroup ? 'Linked transfer'
              : isMerchant ? merchantValue
              : isDateRange ? dateRangeLabel
              : 'Transactions'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {total.toLocaleString()} transaction{total !== 1 ? 's' : ''}
            {/* Nothing follows an empty result. A day with no rows was reporting a dash between two
                zeroes, which is three pieces of punctuation saying what "0 transactions" already
                said — and it is the state this page is in most mornings, since Today opens it before
                the feed has anything to show. */}
            {total > 0 && <span className="text-slate-300 mx-1.5">·</span>}
            {total > 0 && (() => {
              // A drilldown is answering for a budget cell, so it totals the rows that cell counted.
              // Everywhere else this is the plain ledger view and totals every row on screen.
              //
              // EXCEPT ON A DATE-RANGE ARRIVAL, where the two sides are reported separately. The
              // reader got here by tapping a SPENDING figure, and a net can invert it outright: a
              // week holding one credit-card payment nets positive and would headline as money in.
              // Both figures below are true of the rows on screen and neither pretends to be the
              // other.
              if (isDateRange) {
                return (
                  <>
                    <span className="font-mono font-medium text-slate-700">−{fmt(sumOut)}</span>
                    <span className="text-slate-300 mx-1.5">·</span>
                    <span className="font-mono font-medium text-emerald-600">+{fmt(sumIn)}</span>
                  </>
                );
              }
              const shown = isDrilldown ? sumBudgeted : sum;
              return (
                <span className={`font-mono font-medium ${shown < 0 ? 'text-emerald-600' : 'text-slate-700'}`}>
                  {shown < 0 ? '+' : shown > 0 ? '−' : ''}{fmt(shown)}
                </span>
              );
            })()}
          </p>
        </div>
        {/* HERE RATHER THAN IN THE SIDEBAR. An import is something done to this ledger, so the way
            in sits beside the rows it adds to instead of taking a line in the nav for every page.
            NOT ON A DRILLDOWN, at the owner's request: opened from the dashboard to check one
            category's month, the page is a reading of figures, and an import has nothing to do
            with it. The account's own page carries the same button, with that account chosen. */}
        {/* Receipts sits beside it for the same reason: photographed receipts wait for a charge in
            this ledger, so the way in is here rather than a line of its own in the nav. On a phone
            both buttons shrink to their icons so the heading keeps the width. */}
        {!isDrilldown && <div className="shrink-0 flex items-center gap-2">
          <Link
            href="/receipts"
            aria-label="Receipts"
            title="Receipts"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 sm:px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <ReceiptText size={16} className="shrink-0" />
            <span className="hidden sm:inline">Receipts</span>
          </Link>
          <Link
            href="/import"
            aria-label="Import CSV"
            title="Import CSV"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 sm:px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Upload size={16} className="shrink-0" />
            <span className="hidden sm:inline">Import CSV</span>
          </Link>
        </div>}
      </div>

      {isDrilldown && drillBudget && (
        // The three figures a drilldown is opened to reconcile, in the order they are asked for:
        // what went out, what was meant to, and the gap. The gap is the one that carries colour —
        // the other two are facts, and colouring a fact just makes the row louder.
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm px-6 py-4 mb-6 flex flex-wrap items-center gap-x-10 gap-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-400">
              {drillBudget.isIncome ? 'Received' : 'Spent'}
            </div>
            <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5">{fmt(drillActual)}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-400">Budget</div>
            <div className="font-mono text-lg font-semibold text-slate-500 mt-0.5">
              {drillBudget.budget > 0 ? fmt(drillBudget.budget) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-400">
              {drillBudget.budget > 0 ? (drillVariance > 0 ? 'Over' : 'Under') : 'Variance'}
            </div>
            <div className={`font-mono text-lg font-semibold mt-0.5 ${
              drillBudget.budget === 0
                ? (drillActual !== 0 ? 'text-amber-600' : 'text-slate-300')
                // Over budget is bad on an expense and good on income; the sign means opposite
                // things on the two sides, so the colour has to read the side, not the sign.
                : (drillVariance > 0) === Boolean(drillBudget.isIncome)
                  ? 'text-emerald-600'
                  : 'text-red-600'
            }`}>
              {drillBudget.budget > 0
                ? <>{drillVariance > 0 ? '+' : '−'}{fmt(drillVariance)}
                    {drillPct !== null && <span className="text-xs font-normal text-slate-400 ml-1.5">{drillPct}%</span>}
                  </>
                // No plan and nothing spent is the ordinary state of an off-month, not a finding —
                // property tax in August. Spend against no plan is the finding, and borrows the
                // grid's word for it so the two surfaces call the same thing the same thing.
                : drillActual !== 0 ? 'off-cycle' : '—'}
            </div>
          </div>
          {drillEditHref && (
            <Link
              href={drillEditHref}
              className="ml-auto text-sm text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
            >
              Edit budget →
            </Link>
          )}
        </div>
      )}

      {!isDrilldown && !isTransferGroup && (
        <Suspense>
          <TransactionFilter
            total={total}
            uncategorized={uncategorized}
            watched={watched}
            accounts={accounts}
            activeAccount={accountId}
          />
        </Suspense>
      )}

      {transactions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
          <p className="text-slate-400 text-sm">
            {isDrilldown
              ? `No transactions for ${drillLabel}.`
              : isTransferGroup
              ? 'Transfer group not found.'
              : searchQuery
              ? `No transactions matching "${searchQuery}".`
              : uncategorizedOnly
              ? 'No uncategorized transactions — great!'
              : <>No transactions yet. <Link href="/accounts" className="underline text-blue-600">Sync an account.</Link></>}
          </p>
        </div>
      ) : (
        <TransactionTable transactions={transactions} categories={categories} accounts={accounts} properties={properties} suggestions={suggestions} />
      )}
    </div>
  );
}
