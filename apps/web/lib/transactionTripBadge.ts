// Trip badge (TR1g) — the one SQL expression that gives a /transactions row its `trip` value. The
// page selects it, and the integration suite (`app/api/v1/trips/tripBadge.test.ts`) runs this same
// text against real Postgres, so the masking and row-count rules it proves are the page's rules and
// not a test-only copy of them.
//
// The query itself stays in `app/transactions/page.tsx`: `giftMarkWiring` M4 requires `giftHoldSql`
// to be selected by the page, and moving the statement here would break that guard for no gain.

import type { TripBadgeRef } from '@/lib/domain/tripBadge';

export type { TripBadgeRef };

/** A SQL identifier this module will interpolate: letters, digits and underscores only. */
function alias(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error('transactionTripBadge: invalid alias');
  return name;
}

/**
 * The trip the row `a` is linked to, as jsonb `{"id": …, "name": …}`, or NULL. `a` must be an alias
 * of `visibleTransactions(viewer)`, never of `transactions` itself: the expression reads that
 * relation's `gift_masked` column, and `transactions` has none, so pointing it at the raw table is a
 * statement that fails rather than one that leaks.
 *
 * MASKED IS NULL, IN THE STATEMENT. `NOT a.gift_masked AND …` is the idiom `has_receipt` uses on the
 * same page: a row held from this viewer selects no trip at all, so neither the trip's id nor its name
 * is ever in the result set, and therefore never in the page's flight data. Masking only in the table
 * would still ship both to the browser of the person the gift is for. The mask is the gift read
 * path's own, evaluated against Postgres's `CURRENT_DATE` in the same statement, so the badge and the
 * masked merchant beside it cannot disagree about which day it is.
 *
 * AT MOST ONE VALUE PER ROW, AND NO ROW ADDED. Both lookups are scalar subqueries, never a table
 * added to the row query's FROM list: `trip_charges.transaction_id` is UNIQUE, so the inner one
 * yields at most one trip id, and `trips.id` is the primary key, so the outer one yields at most one
 * object. A trip with ten linked rows or with several planned lines changes nothing about how many
 * rows the page lists. `trip_lines` is not read: the badge needs the trip's id and name only.
 *
 * NO ELIGIBILITY FILTER. A hidden row, a transfer half, a row of any category: if it is linked and
 * not masked, it carries its trip. The detail sheet's picker shows a link on an ineligible row (TR1a:
 * a link is never invisible), and the badge agrees with it.
 *
 * Read at query time from `trips`, so a renamed trip shows its new name and a deleted trip (whose
 * links cascade away) shows none.
 */
export function tripBadgeSql(a: string): string {
  const t = alias(a);
  return `(SELECT jsonb_build_object('id', tr.id, 'name', tr.name)
             FROM trips tr
            WHERE NOT ${t}.gift_masked
              AND tr.id = (SELECT tc.trip_id FROM trip_charges tc WHERE tc.transaction_id = ${t}.id))`;
}
