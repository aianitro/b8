# RT1-retirement-projection — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for RT1-retirement-projection BEFORE dispatching the guardian (CONTINUITY lesson, 2026-12-11). Date: 2026-12-30.

## Change class (BUILD.md §9.2)
- Migration `migrations/1795100000000_retirement_projection.sql`: **additive**. Two new tables, nothing existing altered, no row seeded (the repository is public and the data is the household's own). The Down drops both tables and is NOT lossless (the saved settings are gone); say so in the Down comment. Highest present migration is `1795000000000_trip_territories.sql`, so this is the next free timestamp. Both `-- Up Migration` and `-- Down Migration`.
- `packages/contracts/retirement.ts` (new) and the one re-export line in `packages/contracts/index.ts` (beside `export * from './fares'`): **additive**.
- State the chosen class per file in what you return. No consumer can break: nothing existing changes.

## Files changed
- `migrations/1795100000000_retirement_projection.sql` (new)
- `db/schema.sql` (the two tables, with their constraints and comments, in the same style as `fare_settings`)
- `packages/contracts/retirement.ts` (new), `packages/contracts/index.ts` (one line)
- `packages/contracts/retirement.test.ts` (new; cases RT1-C1 to RT1-C9 of SPEC.md "Named test cases")

Not touched, by design: `accounts`, `account_valuations` (derived reads only; no column, no trigger), the stores, routes, page, components, `accountTypes.ts`.

## Database requirements
1. **A household settings table, one row at most.** Precedent: `fare_settings` (`singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton)`). No row means "not set" and the page shows its empty state. Columns, all NOT NULL:
   - `birth_year` integer, CHECK between 1900 and 2200 (the "not after today" rule depends on `CURRENT_DATE` and belongs to the route and the pure function, not to a CHECK).
   - `birth_month` integer, CHECK between 1 and 12.
   - `retirement_age` integer, CHECK between 18 and 100, default 60 in the contract, not in the column (the form prefills it; a row only exists when saved).
   - `withdrawal_age` integer, CHECK between 18 and 100, default 65 likewise.
   - A table CHECK `retirement_age <= withdrawal_age` (equal is allowed; strictly greater is rejected).
   - `growth_bp` integer, CHECK between 0 and 2500 (basis points, 700 = 7.00%; never a float or NUMERIC percent).
   - `updated_at timestamptz NOT NULL DEFAULT now()` is optional; add it only if you can say what reads it. Prefer none.
2. **The linked accounts as a set.** One row per linked account: `account_id TEXT` referencing `accounts(id)` `ON UPDATE CASCADE` (the same as `account_valuations`; Plaid may re-key an account id) and `ON DELETE CASCADE`, primary key on `account_id` (so a duplicate is impossible). No link row may exist without a settings row: tie it to the singleton and cascade, or give an equivalent guarantee, and say which. A cap of 20 links is enforced in the contract and the route; add a DB-side guard only if it is cheap (tell me if not).
3. **No stored derived value.** No balance, start value, projection, milestone value or age column. "Current value" stays a derived read over the append-only `account_valuations` through the existing reducer (BUILD.md §5.3). Whether an account is a plausible retirement account is NOT a DB constraint (an account's `type` can change); the route validates at write time, so state in a comment that the check is at write time only.
4. **Money:** this task stores none (basis points are a rate). State that in the table comment.
5. **Inheriting columns:** none.
6. `db/schema.sql` must mirror the migration; the file runs top to bottom on an empty database, so the tables go after `accounts`.

## Contract module `packages/contracts/retirement.ts` (zod, strict)
Layering as `fares.ts` (read it for the response envelope and strictness conventions). Export:
- Constants: `RETIREMENT_MIN_AGE = 18`, `RETIREMENT_MAX_AGE = 100`, `RETIREMENT_MIN_BIRTH_YEAR = 1900`, `RETIREMENT_MAX_GROWTH_BP = 2500`, `RETIREMENT_MAX_ACCOUNTS = 20`, and the defaults object `{ retirementAge: 60, withdrawalAge: 65, growthBp: 700 }`.
- `RetirementSettingsRequestSchema` (strict, no unknown keys): `birthYear`, `birthMonth`, `retirementAge`, `withdrawalAge`, `growthBp` (all integers within the bounds above), `accountIds` (array of 0 to 20 distinct non-empty strings), with a refinement refusing `retirementAge > withdrawalAge` (issue path on `retirementAge`). The "birth not after today" rule is NOT in the schema (it needs the database date); the route and the pure function enforce it.
- `RetirementSettingsResponseSchema`: `settings` (the same fields, or `null` when no row), `accounts` (the eligible choices: id, name, type, subtype — `investment` accounts that are not liabilities, and only those), and for each linked account its latest reading as `{ accountId, valueCents: integer | null, valuedAt: string | null }`. A reading is `null` when there is none; never 0 as a stand-in.
- A pure helper turning percent text into basis points: exact decimal parse of the string (no `parseFloat * 100`), at most two decimals, digits and an optional single dot only; "7.35" gives 735, "7" gives 700, "0" gives 0; "7.355", "7,5", "", "abc", "-1", "1e1" and values above 25 are refused (return a refusal, not a rounded number). Its home is this file because the form and the route share the rule. If you place it elsewhere, say why.
- No code for the projection here: the pure projection function is the implementer's, in `apps/web/lib/domain/`.

## Questions back to the orchestrator
- If the singleton-plus-link-table shape cannot give "no link without a settings row" cleanly, return with the alternative (one table with an array column was avoided on purpose: an array cannot carry a foreign key).
- If you find a consumer that enumerates tables (backup, export, test reset helpers), name it so the implementer can add the two new tables.
