# CONTRACT — RT2-retirement-drawdown (brief to contract-guardian)

Author: spec-writer. Orchestrator: open the contract lease for RT2-retirement-drawdown BEFORE dispatching the guardian. Date: 2026-12-30.

## Change class (BUILD.md §9.2)
- `migrations/1795200000000_retirement_drawdown.sql` (new): **additive**. Two new columns on `retirement_settings`. The highest present migration is `1795100000000_retirement_projection.sql` (do not edit it, committed migrations are immutable). No new table, no seeded row. Both `-- Up Migration` and `-- Down Migration`.
- `db/schema.sql`: mirrors the two columns and CHECKs in the `retirement_settings` table (around line 3124), same constraint names, same order as the migration produces.
- `packages/contracts/retirement.ts`: **additive**. The request gains two OPTIONAL fields. The response `settings` gains two required fields. Both are new keys on a strict object; no existing request body becomes invalid. State the class per file in what you return.

## Files changed
- `migrations/1795200000000_retirement_drawdown.sql` (new)
- `db/schema.sql`
- `packages/contracts/retirement.ts`
- `packages/contracts/retirement.test.ts` (cases RT2-C1 to RT2-C8 of SPEC.md "Named test cases"; the implementer writes the tests, you write nothing here beyond the shape)

Not touched, by design: the RT1 migration, `RETIREMENT_DEFAULTS`, the account-eligibility rules and `RETIREMENT_SUBTYPES`, `packages/contracts/index.ts` (the module is already re-exported), `accounts`, `account_valuations`, the route file, the store, the page.

## Database requirements
1. `annual_spend_cents INTEGER` NULL, named CHECK `retirement_settings_annual_spend_range`: `annual_spend_cents IS NULL OR annual_spend_cents BETWEEN 1 AND 1000000000`. Null means no drawdown. 0 is refused by the CHECK. The maximum is a sanity bound and equals the contract constant. The value fits INTEGER (max 2,147,483,647), so the driver returns a number, not a string. If you prefer BIGINT, say why and tell the implementer the driver returns a string.
2. `inflation_bp INTEGER NOT NULL`, named CHECK `retirement_settings_inflation_bp_range`: `inflation_bp BETWEEN 0 AND 2500` (the same bound as `growth_bp`). It needs a default of 300 so the ADD COLUMN backfills the existing row. State in the migration header why this column default exists although RT1 deliberately had none: an existing row must get a value and nobody chose one. Choose either keeping the default or dropping it after the backfill; the store always writes the value explicitly. The acceptance outcome is fixed: after the Up, an existing row has `annual_spend_cents` NULL and `inflation_bp` 300 (SPEC acceptance #6).
3. **No stored derived value.** No depletion age, no "lasts until", no per-point balance, no projected value. Say so in the migration header. The spend is a typed INPUT in today's dollars, not a balance.
4. **Money.** The spend is integer cents (INTEGER). It is the household's own typed figure, in today's dollars, and it is not a reading of any account. State in the column comment that it is a planning input and that the inflation rate is a rate in whole basis points, never a float or NUMERIC percent.
5. **Null semantics in the header:** null spend means "no drawdown, page behaves as before", not 0. A stored row never holds 0 (the CHECK refuses it).
6. **Down:** `ALTER TABLE retirement_settings DROP COLUMN ...` for both columns, the CHECKs go with them. NOT lossless: say so, with the optional `\copy` backup line (SPEC "Rollback"). Revert the application code first.
7. `db/schema.sql` must produce the same columns, nullability, defaults and constraint names as the migration. SPEC acceptance #9 compares both against `information_schema` and `pg_constraint`.
8. Consumers that enumerate tables or columns (backup, export, test reset helpers): grep found none for `retirement_settings` besides the files listed in the SPEC. Confirm and name any you find.

## Contract module `packages/contracts/retirement.ts` (zod, strict, same layering as today)
- New constants: `RETIREMENT_MAX_ANNUAL_SPEND_CENTS = 1_000_000_000`, `RETIREMENT_MAX_INFLATION_BP = 2500` (may alias the growth maximum, but stay a separate export so a later change to one does not move the other), `RETIREMENT_INFLATION_DEFAULT_BP = 300`.
- **`RETIREMENT_DEFAULTS` MUST NOT change.** RT1-C1 asserts it equals exactly `{ retirementAge: 60, withdrawalAge: 65, growthBp: 700 }`. The inflation default is the separate constant above. SPEC acceptance #15 checks the line byte-for-byte.
- `RetirementSettingsRequestSchema` (strict): add `annualSpendCents` (integer, 1 to the maximum, nullable, OPTIONAL) and `inflationBp` (integer, 0 to the maximum, OPTIONAL). Omission semantics are stated in a comment: PUT replaces the whole form, so an omitted spend is stored null and an omitted inflation is stored 300. Zero, negative, fractional and string spends are refused. Every existing RT1 request body must still parse.
- `RetirementSettingsSchema` (the stored settings in the answer): add `annualSpendCents` (integer 1 to the maximum, or `null`, REQUIRED) and `inflationBp` (integer 0 to the maximum, REQUIRED). Existing RT1 test fixtures that build a settings object will need the two fields added; that is an expected, mechanical change recorded in GATES.md (SPEC acceptance #14 allows only the named `expect` lines to change).
- Two pure helpers, exact string parsing, no float:
  - `dollarsToCents(text)` returns `{ ok: true; cents } | { ok: false }`. Accepts only digits with an optional single dot followed by one or two digits (at most ten integer digits). "1234.5" is 123450, "1234.50" is 123450, "1200000" is 120000000, "0.01" is 1. Refuses "", "0", "0.00" (a spend of zero is refused, SPEC Q1), "-5", "1,200", "$5", "12.345", "1e3", surrounding spaces, "5.", ".5", non-strings, and any value above the maximum ("10000000.01"). Same shape and style as `percentToBasisPoints`.
  - `centsToDollarsText(cents)` returns the canonical edit text: whole dollars without a decimal point ("1200000"), otherwise two decimals ("1234.50", "0.01"). `dollarsToCents(centsToDollarsText(x))` returns `x` for every valid `x` (the form's prefill round-trips).
  - Home: this file, as `percentToBasisPoints` (the form and the tests share the rule). If you place them elsewhere, say why.
- Update the header comment block of the file: the PUT/GET statement gains the two fields, and the "NOTHING IS STORED THAT CAN GO STALE" paragraph notes that the spend and inflation are typed inputs, and that no depletion age or balance is stored. No money figure in any comment (AGENTS.md): use no digit sequences that look like amounts beyond the bounds already named.
- Error codes unchanged: `INVALID_INPUT` (400) besides 401/403.

## Domain invariants preserved
- **Derived, not stored:** no "current" or "latest" column is added; `account_valuations` stays append-only and untouched. The projection, the depletion instant and the "lasts until" text remain derived on read.
- **Money:** integer cents for the spend (INTEGER, no float, no NUMERIC percent); the rate is whole basis points.
- **Null semantics:** a null spend means "no drawdown", never 0; 0 is unrepresentable.
- **Inheritance:** none.

## Migration check (guardian runs and pastes verbatim)
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
against a throwaway database, plus the SPEC acceptance #6 sequence (an existing row survives the Up and backfills to spend NULL and inflation 300).

## Questions back to the orchestrator
- If you think the inflation column needs no default (for example by backfilling in the same migration with an UPDATE and then SET NOT NULL), say so; the acceptance outcome in point 2 is the only fixed requirement.
