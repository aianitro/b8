# TR1c-trip-budget — contract surface (G1)

Author: contract-guardian. Lease: open for TR1c-trip-budget. Date: 2026-12-15.

## Change class (BUILD.md section 9.2)

**Additive.** One nullable column on `trips`, one optional nullable request key on two schemas, two required response keys on two
schemas. No existing column, constraint, index, type or export is changed, renamed, widened or removed. The response keys are new
required keys, so every typed consumer fixture must gain them (SPEC S4 and S8; the orchestrator's `tsc` run proves it). Nothing here
writes `transactions`, `budget_categories`, `trip_lines`, `trip_charges` or `trip_dismissals`. No backfill: existing rows read NULL,
which means "no budget". The only data-loss path is the migration's `down`, which discards typed budgets; its header specifies the
`\copy` backup to take first (a path outside the repo).

## Files changed

- `migrations/1794000000000_trip_budget.sql` (new)
- `db/schema.sql` (the column and its named CHECK added inside `CREATE TABLE trips`)
- `packages/contracts/trips.ts` (new `TripBudgetRequestSchema`; `budget` on create and patch; `budget` and `budgetDifference` on the shared
  trip core; null-together refine on summary and detail; header comment and PATCH comment rewritten)
- `packages/contracts/trips.test.ts` (S1 to S4 edits; T1C-C1 to T1C-C4 appended; every other line kept)

Not touched, by design: `TripRollupResponseSchema` (and every other schema), `packages/contracts/index.ts` (`export * from './trips'` already
carries the new export), the registry and the gift script, applied migrations `1793800000000_trips.sql` and
`1793900000000_trip_dismissals.sql`, and every file outside the contract surface.

## Column

`trips.budget NUMERIC(12,2)`, nullable, no default, named constraint `trips_budget_nonnegative CHECK (budget >= 0)`.

## Rationale per invariant

- **Null is not zero.** No DEFAULT and no NOT NULL: a default of zero would make every existing trip read as a zero budget. `"0.00"` is a
  real budget. The CHECK is `>= 0`, so zero is storable; NULL passes a CHECK.
- **Scale and range in the database.** `NUMERIC(12,2)` states the scale (a third decimal is rounded on write, and the contract refuses it
  first) and refuses 11 whole digits with `22003`. The CHECK refuses a negative with `23514`, so the rule holds for a raw write too.
- **Request text is the estimate rule, nullable.** `TripBudgetRequestSchema = TripEstimateTextSchema.nullable()`: up to 10 whole digits, at
  most 2 decimals, no sign, exponent, separator or JSON number, and `""` is refused. Create: absent or `null` both mean none. Patch: absent
  means unchanged, `null` clears. The existing patch "nothing to change" rule tests for `undefined` only, so `{ budget: null }` is a real
  change and `{}` or `{ budget: undefined }` is still refused. The patch and create objects stay strict.
- **Response keys travel together.** `budget` is `TripEstimateMoneyTextSchema.nullable()` (two decimals, never negative). `budgetDifference`
  is `TripMoneyTextSchema.nullable()` (two decimals, may be negative, never `-0.00`). A `.refine` on both `TripSummarySchema` and
  `TripDetailSchema` makes them null together, as `TripRollupResponseSchema` and `TripLinkSchema` already do. Zod 4 keeps the object type
  through `.refine`, so `.shape` and strictness are unchanged.
- **Nothing derived is stored.** No budget difference, no left-or-over flag, no per-viewer figure: the difference depends on the viewer's
  masked `actual`, so a stored copy would go stale and could leak a gift amount.
- **Roll-up contract unchanged.** The roll-up's `budget` and `gap` are still the Travel CATEGORY's annual budget; the contribution rule
  (budget when set, else line sum) is server arithmetic, not a schema.
- **Stale sentences removed.** The header sentence "which a trip must not have" and the PATCH comment sentence about a trip-level budget
  being refused are rewritten (acceptance 22). The header now documents the budget semantics once.

## Exports an implementer imports (from `@b8/contracts` or `packages/contracts/trips`)

New: `TripBudgetRequestSchema` (nullable estimate text; for form or route reuse if wanted).
Changed shapes (inferred types follow): `TripCreateRequest` and `TripPatchRequest` gain `budget?: string | null`; `TripSummary` and
`TripDetail` gain `budget: string | null` and `budgetDifference: string | null`.
Unchanged and reused: `TripEstimateTextSchema`, `TRIP_ESTIMATE_PATTERN`, `TripEstimateMoneyTextSchema`, `TripMoneyTextSchema`.
The decimal subtraction and the roll-up contribution are the implementer's pure code (T1C-U1 to U3); the contract carries only shapes.

## Test edits (acceptance 15, contracts test deletions capped at 4)

- S1: test title reworded and the create `budget: '100.00'` assertion removed (2 deleted lines); the `estimate` stray-key assertion stays.
- S2: the patch `{ budget: '1.00' }` refusal removed (1 line).
- S3: the summary `budget` extra-key refusal removed (1 line).
- S4: `core` fixture gains `budget: null` and `budgetDifference: null` (additions only).
- Total deleted lines: 4. T1C-C1 to C4 appended after the last TR1b case.

## Verification (run by the orchestrator; the guardian had no shell, nothing below was executed)

All in bash from `/Users/andreianpilogov/Documents/b8/app`.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts); echo "exit=$?"` | `exit=0`; T1C-C1 to C4 and every T1A-C and T1B-C case pass |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l \| tr -d ' ')` | `0` |
| 3 | `dropdb --if-exists b8_tr1c_throwaway; createdb b8_tr1c_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1c_throwaway npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1794000000000_trip_budget` in the applied list |
| 4 | SPEC acceptance 9 and 10 verbatim | type `numeric\|12\|2\|YES\|none`, CHECK refuses a negative, zero stored as `0.00` and not null, down removes only the column, up repeats |
| 5 | SPEC acceptance 11 | `1` |
| 6 | SPEC acceptance 15 contracts line, and 22's two greps | `ok ... deletions=4 max=4` (a different count means a stray deletion); `0` and `0` |
| 7 | `git diff HEAD -- migrations/1793800000000_trips.sql migrations/1793900000000_trip_dismissals.sql \| wc -l` | `0` |

Risks to check first: (a) `apps/web` consumers of `TripSummarySchema`/`TripDetailSchema` that call something an effect-wrapped schema lacks
(Zod 4 should keep them, but `tsc` in acceptance 1 is the proof); (b) typed fixtures in `tripsUi.test.ts` and `tripSuggestUi.test.ts` (S8)
fail `tsc` until they gain the two keys, which is intended and the implementer's edit; (c) the contracts test's deletions count (exactly 4,
the cap, so any further deletion fails acceptance 15); (d) `db/schema.sql` trips block still loads in one pass (the column sits between
`end_text` and `created_at`; the migration appends it last, so column order differs between a migrated DB and a schema.sql load, which is
harmless because every statement names its columns).
