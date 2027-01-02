// Gifts (P7-41b) — THE SURFACE REGISTRY. Every page and every API route in the app, classified by
// what it can carry of a ledger row, with the scenario that proves it behaves; and the files allowed
// to touch a row's text or write a row outside the read path.
//
// Data only, read by the tests: `lib/giftSurfaceWiring.test.ts` fails when a `page.tsx` or
// `route.ts` exists that is not listed here (W4), when a reader outside `READ_PATH_FILES` and
// `EXEMPT_FILES` reads a protected column from `transactions` (W1), and when the set of files that
// write rows differs from `GUARDED_WRITERS` (W12). `app/api/v1/gifts/giftSurfaces.test.ts` sweeps
// every `text-bearing` GET route here as every viewer (X1).
//
// A NEW SURFACE IS ADDED HERE BY A PERSON WHO HAS DECIDED WHAT IT SHOWS. That is the point: the
// failure W4 produces for an unlisted file is the moment someone has to answer "can this carry a
// gift's merchant, and if so, which test proves it is masked".
//
// The classes (SPEC.md W4):
//   text-bearing        — can show a row's name, merchant, note, enrichment or a gift's criteria;
//                          must read through `visibleTransactions`, and names its sweeping scenario.
//   guarded-write       — changes a row; refuses a held one (`lib/giftLock.ts`).
//   numeric-only        — sums, counts, balances, settings; carries no row text, and its figures are
//                          the same for every viewer (X5, H2).
//   no-transaction-data — reads nothing about ledger rows at all.

export type SurfaceClass = 'text-bearing' | 'guarded-write' | 'numeric-only' | 'no-transaction-data';

export interface Surface {
  /** Path from `apps/web`. */
  file: string;
  /** Every class the file's handlers fall in; a file with a GET and a PATCH may be two. */
  classes: SurfaceClass[];
  /** The scenario that proves it, required for `text-bearing` and `guarded-write`. */
  scenario?: string;
}

export const ROUTES: Surface[] = [
  { file: 'app/api/v1/accounts/[id]/balance/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/accounts/[id]/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/accounts/[id]/statement/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/accounts/[id]/statement/transfers/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/accounts/[id]/valuation/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/accounts/reconcile/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/accounts/reorder/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/accounts/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/agent/proposals/[id]/decide/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  { file: 'app/api/v1/auth/invitations/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/login/options/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/login/verify/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/logout/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/me/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/register/options/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/register/verify/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/auth/users/[id]/revoke/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/budget/settings/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/budget/unspent/allocate/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/budget/unspent/close/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/budget/unspent/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/cash-counts/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/cash-transfers/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  { file: 'app/api/v1/categories/[name]/balance/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/categories/reorder/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/categories/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/chat/route.ts', classes: ['text-bearing'], scenario: 'X6' },
  // Attach (P7-41c): files a row the giver names into the gift category, through `lib/giftStore.ts`,
  // which is already the registered writer; the route itself writes nothing. C1 proves the link.
  { file: 'app/api/v1/gifts/[id]/attach/route.ts', classes: ['guarded-write'], scenario: 'C1' },
  { file: 'app/api/v1/gifts/[id]/cancel/route.ts', classes: ['guarded-write'], scenario: 'G8' },
  // The rows a giver could attach (P7-41c): real ledger text, served to the giver alone; X1 sweeps it.
  { file: 'app/api/v1/gifts/[id]/candidates/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/gifts/[id]/choose/route.ts', classes: ['guarded-write'], scenario: 'G7' },
  { file: 'app/api/v1/gifts/[id]/route.ts', classes: ['text-bearing'], scenario: 'G2' },
  { file: 'app/api/v1/gifts/route.ts', classes: ['text-bearing'], scenario: 'G2' },
  { file: 'app/api/v1/import/csv/route.ts', classes: ['numeric-only'] },
  // Loyalty (P8-42a): members, programs, memberships, balance readings and instruments. A domain of
  // its own beside the ledger — nothing in it reads transactions (SPEC.md S2–S8), so it can carry no
  // row text. The member-number route returns a full number to a browser session, which is a
  // different secret from a gift's and is pinned by its own scenario (C4), not by this registry.
  // P8-42b: the four routes that answer with a membership view became numeric-only — the view now
  // carries a linked card's annual-fee date, read through `visibleTransactions` and identical for
  // every viewer (a gift-held row is never a fee). The other seven still read no ledger row.
  // P8-42c1: the inbox poll reads the environment and the five inbox tables and writes the inbox
  // tables alone. Collected mail is not a ledger row, and the poll answers counts and a code only.
  { file: 'app/api/v1/loyalty/elite-targets/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/inbox/bookings/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/inbox/flights/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/inbox/poll/route.ts', classes: ['no-transaction-data'] },
  // P8-42c2: reading the stored mail and acting on a queued reading. Both touch the inbox tables and
  // the balance observations only, never a ledger row, and answer counts or a state.
  { file: 'app/api/v1/loyalty/inbox/read/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/inbox/readings/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/instruments/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/instruments/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/members/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/members/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/memberships/[id]/member-number/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/memberships/[id]/observations/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/loyalty/memberships/[id]/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/loyalty/memberships/[id]/screenshot/confirm/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/loyalty/memberships/[id]/screenshot/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/memberships/route.ts', classes: ['numeric-only'] },
  // P8-42g: the inactivity rule route writes loyalty_inactivity_rules alone and answers a program id
  // and a number of months; no ledger row is read.
  { file: 'app/api/v1/loyalty/programs/[id]/inactivity/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/programs/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/programs/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/redemptions/[id]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/redemptions/[id]/screenshot/confirm/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/redemptions/[id]/screenshot/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/loyalty/segments/route.ts', classes: ['no-transaction-data'] },
  // P8-42e2c: the stay-charge route answers with a ledger row's posted date, amount and account name,
  // read through `visibleTransactions(null)` with gift-held rows excluded for everyone, and never the
  // row's text: numeric-only, and identical for every viewer.
  { file: 'app/api/v1/loyalty/stays/[id]/charge/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/loyalty/stays/route.ts', classes: ['no-transaction-data'] },
  // P8-42f: the typed transfer and the transfer actions write loyalty_transfers alone and answer
  // program and membership ids, point amounts and dates; no ledger row is read.
  { file: 'app/api/v1/loyalty/transfers/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/loyalty/transfers/[id]/route.ts', classes: ['no-transaction-data'] },
  // MR1. Two published national mortgage rates read from an outside source: no ledger row is read.
  { file: 'app/api/v1/mortgage-rates/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/overview/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/plaid/create-link-token/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/plaid/exchange-token/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/properties/[id]/balance/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/properties/[id]/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/properties/[id]/tenant-funds/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/properties/[id]/valuation/[valuationId]/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/properties/[id]/valuation/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/properties/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/push/web/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/push/web/status/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/rules/apply/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  // Photographed receipts (receipt-watch). Personal: every read is scoped to the photographer, and a
  // linked charge is read through the read path. Each GET is swept by X1 as every viewer; the writes
  // copy a photo onto a transaction only under the note lock, which receipt-watch.test.ts pins.
  { file: 'app/api/v1/receipts/[id]/candidates/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/receipts/[id]/image/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/receipts/[id]/route.ts', classes: ['guarded-write'], scenario: 'R1' },
  { file: 'app/api/v1/receipts/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/rules/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  // Counts and account names only (S23); the run's figures, never a row.
  { file: 'app/api/v1/sync/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/transactions/[id]/counterparts/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  // A receipt photo shows exactly what was bought, so it is text-bearing though it is an image: the
  // giver alone sees a held row's receipt (X1 probes its bytes), and it takes the note's lock for
  // attach and remove, which `transactions/[id]/receipt/receipt.test.ts` pins.
  { file: 'app/api/v1/transactions/[id]/receipt/route.ts', classes: ['text-bearing', 'guarded-write'], scenario: 'X1' },
  { file: 'app/api/v1/transactions/[id]/route.ts', classes: ['text-bearing', 'guarded-write'], scenario: 'X2' },
  // TR1a: a row's link to a trip, for the sheet's picker. It answers trip names, line labels and ids,
  // never the row's own text, and writes trip_charges alone (no transactions column). A row masked
  // from the viewer is the same 404 as a missing one on every method (T1A-I9, H26).
  { file: 'app/api/v1/transactions/[id]/trip/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/transactions/bulk/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  { file: 'app/api/v1/transactions/route.ts', classes: ['text-bearing'], scenario: 'X3' },
  { file: 'app/api/v1/transfers/route.ts', classes: ['guarded-write'], scenario: 'X12' },
  // Trips (TR1a). The list and the roll-up carry trip names, the household's estimates and the actual
  // figures this viewer may see, never a ledger row's text: numeric-only. A trip's detail and its
  // candidates carry ledger labels read through `visibleTransactions(viewer)`, swept by X1 as every
  // viewer. The line routes answer the same detail (`tripDetail(viewer, …)`, the builder X1 sweeps
  // through GET /trips/[id]), so they are text-bearing on the same scenario. Nothing here writes a
  // transactions row.
  // Places (PL1). Household members' pin colours: no ledger row is read or written, so nothing here can
  // carry a gift. The visit and plan routes and the old GET went with the old place model (TV1d).
  { file: 'app/api/v1/places/members/[id]/route.ts', classes: ['no-transaction-data'] },
  // Fare watching (FW1, re-keyed to the travel item by TV1c). Home airports, an item's fare watch, its fare checks and
  // deals: the fare tables, the item's name, period columns and flags, and a count of its members only, never a ledger
  // row or a figure of the item, so nothing here can carry a gift. (The planned visit's fare-watch route is removed.)
  { file: 'app/api/v1/trips/[id]/fare-watch/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/fares/settings/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/trips/[id]/cover/route.ts', classes: ['no-transaction-data'] },
  // TR1am: one city's list flag (identity and a boolean in, the city out); no ledger row is read or written.
  { file: 'app/api/v1/trips/[id]/city-list/route.ts', classes: ['no-transaction-data'] },
  // TR1at: an item's flights (typed: a date, two airports, an optional airline and number; linked: a Nights & Miles leg read
  // live, its seven flight keys only, never its code), their candidates and attach. No ledger row is read or written.
  { file: 'app/api/v1/trips/[id]/flights/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/trips/[id]/flights/[flightId]/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/trips/[id]/flights/attach/route.ts', classes: ['no-transaction-data'] },
  { file: 'app/api/v1/trips/[id]/flights/candidates/route.ts', classes: ['no-transaction-data'] },
  // Travel (TV1a). The map derived from travel items: member ids, pin colour keys, place codes, item ids and
  // period labels. It reads household_members, trips' period columns and flags, trip_places and trip_members,
  // never a ledger row, an item name, a note or a figure, so nothing here can carry a gift.
  { file: 'app/api/v1/travel/map/route.ts', classes: ['no-transaction-data'] },
  // Travel cities (PL4). The city search reads the generated bundled-city list only, no database row at all, and answers
  // a key, a name, a parent and a label per city: nothing here can carry a gift or a figure.
  { file: 'app/api/v1/travel/cities/search/route.ts', classes: ['no-transaction-data'] },
  // TR1aw: the household's one home city (a bundled-list key stored in travel_settings; the answer is a key, a name, a parent
  // and a label, never a coordinate). No ledger row is read or written, and both people get the same body.
  { file: 'app/api/v1/travel/home/route.ts', classes: ['no-transaction-data'] },
  // Retirement projection (RT1). The household's projection inputs, the investment accounts the picker offers (RT3) and each
  // linked account's latest balance reading: accounts and their valuations, never a ledger row, so the figures are the
  // same for every viewer and nothing here can carry a gift.
  { file: 'app/api/v1/retirement/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/trips/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/trips/rollup/route.ts', classes: ['numeric-only'] },
  { file: 'app/api/v1/trips/[id]/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/trips/[id]/candidates/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/trips/[id]/lines/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/trips/[id]/lines/[lineId]/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  // TR1b. The suggestions carry ledger labels read through `visibleTransactions(viewer)` (the same item
  // shape as the candidates), swept by X1 and C1 as every viewer and by H27 over HTTP. The dismissal
  // routes answer ids and a boolean only and write `trip_dismissals` alone, never a transactions column
  // (the `transactions/[id]/trip` precedent); a masked row is the same 404 as a missing one (H27 probe 4).
  { file: 'app/api/v1/trips/[id]/suggestions/route.ts', classes: ['text-bearing'], scenario: 'X1' },
  { file: 'app/api/v1/trips/[id]/dismissals/[transactionId]/route.ts', classes: ['numeric-only'] },
];

export const PAGES: Surface[] = [
  { file: 'app/accounts/[id]/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  { file: 'app/accounts/page.tsx', classes: ['numeric-only'] },
  { file: 'app/budget/page.tsx', classes: ['numeric-only'] },
  { file: 'app/categories/[name]/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  { file: 'app/categories/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/dashboard/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  // The findings digest (P5-36): sums and counts the producers already show, no row text (T36-L4).
  { file: 'app/digest/page.tsx', classes: ['numeric-only'] },
  { file: 'app/gifts/page.tsx', classes: ['text-bearing'], scenario: 'H10' },
  { file: 'app/import/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/insights/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/login/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/net-worth/page.tsx', classes: ['numeric-only'] },
  { file: 'app/offline/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/page.tsx', classes: ['no-transaction-data'] },
  { file: 'app/profit-loss/page.tsx', classes: ['numeric-only'] },
  { file: 'app/properties/[id]/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  { file: 'app/properties/page.tsx', classes: ['numeric-only'] },
  { file: 'app/receipts/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  // Retirement projection (RT1): account balance readings projected by age; no ledger row is read.
  { file: 'app/retirement/page.tsx', classes: ['numeric-only'] },
  { file: 'app/rules/page.tsx', classes: ['text-bearing'], scenario: 'H6' },
  { file: 'app/sandbox/page.tsx', classes: ['numeric-only'] },
  // Since UX2 the giver's held rows carry a mark naming the recipient and the reveal date. H24 proves
  // the giver sees it and that the recipient's and a third viewer's HTML and flight data are
  // byte-identical to the render before the mark existed.
  { file: 'app/transactions/page.tsx', classes: ['text-bearing'], scenario: 'H2' },
  // Nights & Miles (P8-42a): loyalty balances and masked member numbers (H11). Since P8-42b each
  // linked card's line carries the posted date of its annual fee, found in the ledger through the
  // read path, and a state derived from it: a date, never a row's text or amount, and the same for
  // every viewer because a gift-held row is never a fee for anyone (H12). TV1b moved it, unchanged, to
  // /travel/miles, a child page of Travel.
  { file: 'app/travel/miles/page.tsx', classes: ['numeric-only'] },
  // Travel (TV1b; it replaced Trips and Places, whose pages are gone and whose URLs redirect here): the
  // map and the travel items' names, places and figures, no ledger text; an item's page shows its
  // charges' labels through the read path, proven over HTTP by H26.
  { file: 'app/travel/page.tsx', classes: ['numeric-only'] },
  { file: 'app/travel/[id]/page.tsx', classes: ['text-bearing'], scenario: 'H26' },
];

/**
 * The read path: the only files that read a protected column of `transactions` directly for a
 * viewer. Every export that yields rows takes a non-optional `viewer` (W11).
 */
export const READ_PATH_FILES = ['lib/giftReadPath.ts'];

/** Exported functions of the read path that are predicates over one row, not row sources (W11). */
export const READ_PATH_PREDICATES = ['giftMaskedSql', 'giftHeldSql', 'giftLinkedSql'];

/** Files outside the read path that may read protected columns, each with its reason (W3). */
export const EXEMPT_FILES: { file: string; reason: string }[] = [
  {
    file: 'lib/sync.ts',
    reason:
      'Ingest and internal comparison: it writes rows from Plaid, re-identifies reissued ids by name, '
      + 'and reads the rows it just inserted for the gift matcher. Its output is links and counts; '
      + 'no row text leaves it, in a response or a log line.',
  },
];

/**
 * Every file that UPDATEs a viewer-visible column of `transactions` or DELETEs from it, outside the
 * sync's ingest (W12), and the scenario proving it refuses a held row.
 */
export const GUARDED_WRITERS: { file: string; scenario: string }[] = [
  { file: 'app/api/v1/transactions/[id]/route.ts', scenario: 'X12' },
  { file: 'app/api/v1/transactions/bulk/route.ts', scenario: 'X12' },
  { file: 'app/api/v1/transfers/route.ts', scenario: 'X12' },
  { file: 'lib/cashTransferStore.ts', scenario: 'X12' },
  { file: 'app/api/v1/rules/route.ts', scenario: 'X12' },
  { file: 'app/api/v1/rules/apply/route.ts', scenario: 'X12' },
  { file: 'lib/proposalStore.ts', scenario: 'X12' },
  // The gift's own writer: filing a held row and restoring it exactly on choose, cancel and expiry.
  // Its guard is the gift itself — it touches only rows linked to the giver's own gift.
  { file: 'lib/giftStore.ts', scenario: 'G7' },
];
