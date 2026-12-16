# TR1b-trips-suggest — contract surface (G1)

Author: contract-guardian. Lease: open for TR1b-trips-suggest. Date: 2026-12-15.

## Change class (BUILD.md section 9.2)

**Additive.** One new table with one index, three new constants, two new response schemas. No existing column, constraint, index,
trigger, type, schema or export is changed, renamed, widened or removed (`TripSummarySchema`, `TripDetailSchema`,
`TripCandidatesResponseSchema` and every TR1a constant are untouched). Nothing here writes `transactions`, `trip_charges` or
`trip_lines`. No backfill is needed, so no data-correction CSV is specified; the only data-loss path is the migration's `down`,
which discards dismissals, and the migration header specifies the `\copy` backup to take first.

## Files changed

- `migrations/1793900000000_trip_dismissals.sql` (new)
- `db/schema.sql` (appended: the table and its index, mirrored)
- `packages/contracts/trips.ts` (additive block placed after `TripCandidatesResponseSchema`; no existing line changed)
- `packages/contracts/trips.test.ts` (imports extended; T1B-C1 to T1B-C4 appended; every TR1a case kept)

Not touched, by design: `packages/contracts/index.ts` (`export * from './trips'` already carries the new exports), the registry
(`apps/web/lib/giftSurfaceRegistry.ts`) and the gift script (`apps/web/scripts/gifts-surface-check.mjs`), which belong to the implementer.

## Table and columns

`trip_dismissals`: `trip_id` (FK trips, ON DELETE CASCADE), `transaction_id` (FK transactions, ON DELETE CASCADE), `created_at`.
Primary key `trip_dismissals_pkey` on `(trip_id, transaction_id)`. Index `trip_dismissals_transaction` on `(transaction_id)`.
No user column, no id column, no copy of any ledger value or of the window.

## Rationale per invariant

- **One row per pair, in the database.** The composite primary key. PUT is idempotent and race-safe because the key decides
  (`INSERT ... ON CONFLICT DO NOTHING`), never a read-then-insert; five concurrent PUTs leave one row (T1B-I5, I9).
- **Household-wide.** No user column, as trips and trip links. The only per-viewer difference is gift masking, evaluated at read time.
- **Trip delete and transaction delete cascade, and only those.** Both foreign keys cascade away from the dismissal. Nothing cascades
  towards `transactions` or another trip's dismissal of the same charge. A sync removal of a transaction takes its dismissals with it, no error.
- **Nothing derived is stored.** No window, no category, no eligibility, no "current". A dismissal for a charge that is linked, hidden,
  a transfer, untracked, masked, non-Travel or outside the window stays stored and dormant, and reappears when the charge qualifies again.
- **Index on `transaction_id`.** The primary key leads with `trip_id` and serves the per-trip read; the extra index serves the cascade from `transactions`.
- **`total` is a count, not money.** `z.number().int().nonnegative()`. No money arithmetic exists in this task. Empty lists are `[]` and `total` 0, never null.
- **Window ends are text.** `windowFrom` and `windowTo` reuse the existing internal `DayTextSchema` (`YYYY-MM-DD`, shape only). Whether the
  day exists is the server's arithmetic, not a schema rule, as for `date` on `TripCandidateSchema`.

## Exports an implementer imports (from `@b8/contracts` or `packages/contracts/trips`)

Constants: `TRIP_SUGGESTIONS_CAP` (25), `TRIP_SUGGESTION_MONTHS_BEFORE` (12), `TRIP_SUGGESTION_DAYS_AFTER` (7).
Schemas and inferred types: `TripSuggestionsResponseSchema` / `TripSuggestionsResponse`, `TripDismissalResponseSchema` / `TripDismissalResponse`.
Reuse, not new: `TripCandidateSchema` (item shape of both lists), `TripIdSchema` (path ids), `TRAVEL_CATEGORY_NAME`, `tripDaysInMonth`.
The month and day arithmetic for the window is the implementer's pure code (T1B-U1 to U5); the contract carries only the constants.

## Verification (run by the orchestrator; the guardian had no shell, nothing below was executed)

All in bash from `/Users/andreianpilogov/Documents/b8/app`.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts); echo "exit=$?"` | `exit=0`; T1B-C1 to C4 and every T1A-C case pass |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `dropdb --if-exists b8_tr1b_throwaway; createdb b8_tr1b_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1b_throwaway npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1793900000000_trip_dismissals` in the applied list |
| 4 | `U=postgresql://localhost/b8_tr1b_throwaway; DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations && DATABASE_URL=$U npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`; `trips`, `trip_lines`, `trip_charges` survive the down |
| 5 | raw SQL on the scratch DB: a second row for one pair fails `23505`; an unknown trip or transaction fails `23503`; `DELETE FROM trips` removes only that trip's dismissals; `DELETE FROM transactions` removes its dismissals with no error | as stated |
| 6 | `psql -d b8_tr1b_throwaway -Atc "select count(*) from information_schema.columns where table_name='trip_dismissals' and column_name in ('user_id','created_by','viewer_id')"` | `0` |

Risks to check first: a trailing-comma or import-order slip in `trips.test.ts` (the import list was extended by hand); that `DayTextSchema`
is declared before the new block (it is, above Requests); that `db/schema.sql` still loads in one pass (the new table follows `trips` and references `transactions`, both defined earlier).
