# TR1a-trips — contract surface (G1)

Author: contract-guardian. Lease: open for TR1a-trips. Date: 2026-12-15.

## Change class (BUILD.md section 9.2)

**Additive.** Three new tables, one new contract module, one barrel line. No existing column, constraint, index, trigger, type or
export is changed, renamed, widened or removed. Nothing here writes `transactions` or `budget_categories`. No backfill is needed,
so no CSV backup is specified for data correction; the only data-loss path is the migration's `down`, which discards the new
tables' own rows, and the migration header specifies the `\copy` backups to take before running it.

## Files changed

- `migrations/1793800000000_trips.sql` (new)
- `db/schema.sql` (appended: the three tables, mirrored)
- `packages/contracts/trips.ts` (new)
- `packages/contracts/trips.test.ts` (new)
- `packages/contracts/index.ts` (one added line: `export * from './trips';`, like gifts and loyalty; not added to `CONTRACT_SCHEMAS`)

Not touched, by design: the registry (`apps/web/lib/giftSurfaceRegistry.ts`) and the gift-script (`apps/web/scripts/gifts-surface-check.mjs`)
rows belong to the implementer.

## Tables and columns

`trips`: `id`, `name` (trimmed, 1 to 80), `note` (NULL or trimmed 1 to 500), `precision` (`day`|`month`|`year`), `start_text`, `end_text`,
`created_at`, `updated_at`.
`trip_lines`: `id`, `trip_id` (FK trips, cascade), `kind` (flight, hotel, car_rental, tickets, other), `label` (trimmed, 1 to 80),
`estimate` NUMERIC(12,2) CHECK >= 0, `created_at`, `updated_at`; UNIQUE `(id, trip_id)`.
`trip_charges`: `id`, `trip_id` (FK trips, cascade), `line_id` (nullable), `transaction_id` (FK transactions, cascade), `created_at`.

Constraint and index names: `trips_precision_check`, `trips_start_text_shape`, `trips_end_text_shape`, `trips_end_not_before_start`,
`trips_start_text`; `trip_lines_kind_check`, `trip_lines_estimate_nonnegative`, `trip_lines_id_trip_key`, `trip_lines_trip`;
`trip_charges_transaction_key` (UNIQUE), `trip_charges_line_same_trip_fkey` (composite FK), `trip_charges_trip_line`, `trip_charges_line`.

## Rationale per invariant

- **One link per transaction, in the database.** `UNIQUE (transaction_id)`. A read-then-write in the route would let two concurrent
  requests link one transaction twice; the constraint decides, and the loser gets 23505 (the route turns a move into a single
  statement or maps the conflict). Tested by T1A-I7 with a raw second insert.
- **A link's line belongs to the same trip, in the database.** Composite FK `(line_id, trip_id)` to `trip_lines (id, trip_id)`, enabled by
  `UNIQUE (id, trip_id)` on `trip_lines`. With `line_id` NULL the key is not checked (MATCH SIMPLE), which is the unplaced case.
- **Deleting a trip never deletes a transaction.** Both trip foreign keys cascade only towards `trip_lines` and `trip_charges`. The
  only FK towards `transactions` is `trip_charges.transaction_id`, which cascades the OTHER way (a sync removal takes its link
  with it, leaving no orphan in any total). Nothing cascades from a trip to a transaction.
- **Deleting a line leaves its charges on the trip, unplaced.** The composite FK is `ON DELETE SET NULL (line_id)`. A plain `SET NULL`
  would also null `trip_id` (NOT NULL), making a line undeletable; the column list needs PostgreSQL 15 or later (the repo documents 16).
- **Precision stored with start and end as text.** A month is not a day; storing `2027-04` as `2027-04-01` could not be told from a
  day trip on the first. Two CHECKs force both ends into the one precision with years 2000 to 2100 and valid month and day ranges;
  `end_text >= start_text` is chronological because each column has one fixed-width layout. That a day exists in its month (the
  30th of February) is not a stable CHECK and is the contract's rule (`tripUnitProblem`) and the route's.
- **Estimates are exact.** NUMERIC(12,2), zero allowed, never negative. A refund is a charge with a negative amount, never an estimate.
- **Nothing derived is stored.** No trip estimate, actual, difference, period-as-days, tab or "past" column: each goes stale (the tab
  changes every midnight). No CHECK reads CURRENT_DATE.
- **Household-wide.** No user column, as with the budget (SPEC.md S8).
- **Nullable semantics.** `trip_charges.line_id` NULL means unplaced on the trip, NOT inheriting and not "some default line"; the
  column comment says so. `trips.note` NULL means none and is never `''`.

## Exports an implementer imports (from `@b8/contracts` or `packages/contracts/trips`)

Constants: `TRAVEL_CATEGORY_NAME`, `TRIP_MAX_LINES` (50), `TRIP_CANDIDATES_CAP` (100), `TRIP_PICKER_OPTIONS_CAP` (200), `TRIP_NAME_MAX`,
`TRIP_NOTE_MAX`, `TRIP_LINE_LABEL_MAX`, `TRIP_YEAR_MIN`, `TRIP_YEAR_MAX`, `TRIP_LINE_KINDS`, `TRIP_PRECISIONS`, `TRIP_TABS`,
`TRIP_ESTIMATE_PATTERN`.
Pure helpers (one derivation, so the domain module does not clone them): `tripDaysInMonth(year, month)`, `tripUnitProblem(precision, text)`,
`tripPeriodProblem(precision, start, end)` (a PATCH handler must call it on the merged triple).
Requests: `TripCreateRequestSchema`, `TripPatchRequestSchema`, `TripLineCreateRequestSchema`, `TripLinePatchRequestSchema`,
`TripListQuerySchema`, `TripRollupQuerySchema`, `TripLinkPutRequestSchema`, `TripIdSchema` (path ids), `TripEstimateTextSchema`.
Responses (each is the `data` payload; wrap with `apiResponseSchema`): `TripListResponseSchema`, `TripSummarySchema`, `TripDetailSchema`,
`TripLineSchema`, `TripChargeSchema`, `TripUnplacedSchema`, `TripDeleteResponseSchema`, `TripRollupResponseSchema`,
`TripCandidatesResponseSchema`, `TripCandidateSchema`, `TripLinkReadResponseSchema`, `TripLinkPutResponseSchema`,
`TripLinkDeleteResponseSchema`, `TripLinkSchema`, `TripPickerOptionSchema`, `TripPickerLineSchema`, `TripMoneyTextSchema`,
`TripEstimateMoneyTextSchema`, plus the inferred types.

Shape decisions the SPEC left open, stated so the implementer conforms: the trip payload uses `start` and `end` (text in the trip's
precision) beside `periodStart`, `periodEnd`, `periodLabel`, `spansTwoYears`, `tab`; the list payload is `{ tab, trips }`; line routes
return the whole `TripDetailSchema`; trip DELETE returns `{ id }`; the link read is `{ link | null, options }`; link DELETE returns `{ link: null }`.

## Verification

I (contract-guardian) was given only the Read, Edit, Write, Skill and SubagentHandback tools in this run and had NO shell, so none of
the commands below was executed. They are specified for the orchestrator or implementer to run; results are NOT MEASURED.

| # | Command | Result |
|---|---|---|
| 1 | `dropdb --if-exists b8_tr1a_g1; createdb b8_tr1a_g1; DATABASE_URL=postgresql://localhost/b8_tr1a_g1 npx node-pg-migrate up -m migrations` | NOT RUN |
| 2 | `DATABASE_URL=postgresql://localhost/b8_tr1a_g1 npx node-pg-migrate down -m migrations` (once), then `up` again | NOT RUN |
| 3 | raw SQL: second link for one transaction fails 23505; link to another trip's line fails 23503; `DELETE FROM trips` leaves the `transactions` row; `DELETE FROM trip_lines` leaves the link with `line_id` NULL | NOT RUN |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts)` | NOT RUN |
| 5 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts")` | NOT RUN |
| 6 | `dropdb b8_tr1a_g1` | NOT RUN |

Risks to check first when running: the `ON DELETE SET NULL (line_id)` column list requires PostgreSQL 15 or later (`psql -Atc "show server_version"`);
the table name `trips` is assumed free (no `\dt trips` check was possible); zod `.superRefine` and `z.strictObject` are used as in the sibling
modules, and `ctx.addIssue({ code: 'custom', ... })` should typecheck under either zod major version.
