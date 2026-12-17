# PL2-places-plans — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL2-places-plans BEFORE dispatching the guardian. Date: 2026-12-16.

## Change class (BUILD.md §9.2)

Expected **additive**. Two new tables, one new contract module, one barrel line, one registry data entry per new route. Nothing existing is changed, renamed, widened or removed. In particular `packages/contracts/places.ts`, `placesCatalog.ts`, `PlacesResponseSchema`, `place_visits` and `household_members` stay byte-identical (the plans are a separate GET and separate tables; PL1's strict response would otherwise break). State the chosen class in the file you return. The Down migration discards plans (not lossless); the migration header must give the `\copy` backup from SPEC.md "Rollback". No CSV is needed for the Up (nothing existing is rewritten).

## Files changed

- `migrations/1794200000000_place_plans.sql` (new; the next free timestamp after `1794100000000_places.sql`, which is the highest present; both `-- Up Migration` and `-- Down Migration`)
- `db/schema.sql` (the two tables mirrored, with the same comments)
- `packages/contracts/placePlans.ts` (new)
- `packages/contracts/placePlans.test.ts` (new; cases PL2-C1 to PL2-C8 of SPEC.md)
- `packages/contracts/index.ts` (one added line `export * from './placePlans';` after `./placesCatalog`; not added to `CONTRACT_SCHEMAS`)

Not touched, by design: `packages/contracts/places.ts`, `placesCatalog.ts`, the registry, the routes, the store, the page, the components (the implementer's).

## Database requirements

Names are fixed by SPEC.md acceptance #8 to #12; say so if you change one.

`place_plans`: `id` SERIAL primary key; `place_kind` TEXT NOT NULL, CHECK in `country`, `state`, `park` (name `place_plans_kind_check`); `place_code` TEXT NOT NULL with the same shape rule as `place_visits.place_code`: two uppercase letters for `country` and `state`, four lowercase letters for `park` (`place_plans_code_shape`; no membership check, no foreign key to a catalog: the catalogs live in code, as in PL1 S1); `plan_date` DATE NOT NULL, CHECK between `1900-01-01` and `2100-12-31` inclusive (`place_plans_date_range`); `plan_precision` TEXT NOT NULL, CHECK in `day`, `month` (`place_plans_precision_check`); CHECK that a `month` plan's `plan_date` is the first day of its month (`place_plans_month_first_day`: `plan_precision = 'day' OR EXTRACT(DAY FROM plan_date) = 1`); `created_at`, `updated_at` TIMESTAMPTZ NOT NULL DEFAULT NOW(); UNIQUE `(place_kind, place_code, plan_date, plan_precision)` (`place_plans_place_date_key`). No `CHECK` that reads the current date (not immutable; "not in the past" is the route's rule through the contract's pure function, as PL1's year ceiling). No notes, status, trip or user column. No `done`/`visited` flag: a resolved plan is deleted.

`place_plan_members`: `plan_id` INTEGER NOT NULL REFERENCES `place_plans(id)` ON DELETE CASCADE; `member_id` INTEGER NOT NULL REFERENCES `household_members(id)` ON DELETE CASCADE; PRIMARY KEY `(plan_id, member_id)` (so a member appears once per plan); an index on `member_id` (the primary key leads with `plan_id`, so a `who` filter and the member cascade need their own; say which index you add).

Invariant to enforce in the database: when a member's deletion leaves a plan with no members, that plan is removed too; a plan with other members keeps them. Mechanism is yours (an AFTER DELETE trigger on `place_plan_members` that removes the plan when no member row remains is one option; take care that deleting a plan cascades its member rows and must not fail or loop). The database does NOT forbid inserting a plan row with no members (the route inserts the plan, then its members, in one transaction; a deferred check is optional and must not break that order); the route-level rule and the acceptance #11 cover the observable behaviour. State which you chose and why.

Risk to check first: the member-delete cleanup must work for a bulk delete and for the cascade from `household_members` (acceptance block C), and must not take locks that break the existing test cleanup order in `places.test.ts` or the loyalty tests that delete members. Check `grep -rn "place_plans\|place_plan_members" db migrations packages apps/web --include=*.sql --include=*.ts` first: the names must be unused.

Down order that works with data present: `place_plan_members` (and its trigger and function), then `place_plans`. Nothing else on any other table is touched.

Invariants and why:
- **One row per `(place, date, precision)`.** The route inserts in one statement and maps the unique violation (SQLSTATE 23505) to 400; two concurrent creates are decided by the database.
- **Month plans are the first of the month.** One stored date column serves sorting and comparison; a month plan with another day would sort inconsistently with the contract's `planStart`.
- **Date range 1900 to 2100.** Matches the visit year bounds so the marked-visit year (`EXTRACT(YEAR FROM plan_date)`) always satisfies `place_visits_year_range`.
- **Members in a join table.** A plan's shared date is one write; a member's deletion removes only their membership.
- **No catalog foreign key.** A catalog change needs no migration; an orphan plan is invisible and deletable, as for visits.

## `packages/contracts/placePlans.ts`

Layering as `places.ts`: `zod`, `./places` and `./placesCatalog` only; no `next/*`, no `pg`, no `lib/**`. No clock: nothing reads `Date` (no `new Date(`, `Date.now`, `Date.UTC`); days-in-month and the leap-year rule are arithmetic. Header comment states the endpoints once.

Endpoints (all under `/api/v1`, envelope `apiResponseSchema(...)`, every schema named `...ResponseSchema` is the schema of its `data`; error codes `INVALID_INPUT` 400 and `NOT_FOUND` 404 only, plus 401 and 403 `INSUFFICIENT_SCOPE`):

```
GET    /places/plans                 —                       → PlansResponseSchema        { today, plans }
POST   /places/plans                 PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }   (201)
PUT    /places/plans/[id]            PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }   (200; absent id 404)
DELETE /places/plans/[id]            —                       → PlanDeleteResponseSchema   { removed } (absent id 200 removed:false)
POST   /places/plans/[id]/visited    (no body)               → PlanVisitedResponseSchema  { marked, visits }
```

Constants:
- `PLACE_PLAN_PRECISIONS = ['day', 'month'] as const`; `PlacePlanPrecisionSchema`; type `PlacePlanPrecision`.
- `PLACE_PLAN_MAX_MEMBERS = 50`.

Pure functions (signatures; none reads a clock; every malformed date argument to a function other than `parsePlanDate` and `planDateProblem(date, ...)` throws `RangeError`):

```ts
export interface ParsedPlanDate {
  precision: PlacePlanPrecision;       // 'day' for YYYY-MM-DD, 'month' for YYYY-MM
  year: number;                        // 1900..2100
  month: number;                       // 1..12
  day: number | null;                  // null for a month
  start: string;                       // 'YYYY-MM-DD'; the first of the month for a month
}

/** Strict parse. Accepts exactly ^\d{4}-\d{2}-\d{2}$ and ^\d{4}-\d{2}$, years 1900..2100, a real Gregorian calendar day (leap years by the 4/100/400 rule, no `Date`). Anything else (spaces, 'T00:00', '2027-3-5', month 00 or 13, day 00, 2027-02-29, 2100-02-29, a non-string) is null. */
export function parsePlanDate(date: unknown): ParsedPlanDate | null;

/** Why `date` may not be a NEW plan's date given `today` ('YYYY-MM-DD', the database's CURRENT_DATE), or null. Unparseable -> a 'malformed' problem. Day: problem when date < today (today itself is fine). Month: problem when the month < the month of today (the current month is fine, whatever the day of the month). `today` that does not parse as a day throws RangeError. */
export function planDateProblem(date: string, today: string): string | null;

/** Whether an existing plan is past (the "Did you go?" state): day plan when date < today; month plan when its month < the month of today. Today and the current month are NOT past. Malformed date or today throws RangeError. */
export function planIsPast(date: string, today: string): boolean;

/** The plan's sort key and the stored date: 'YYYY-MM-DD'. A month plan gives its first day. */
export function planStart(date: string): string;

/** The calendar year of the plan; the year a marked visit gets when none exists. */
export function planYear(date: string): number;

/** '12 Mar 2027' for a day (day without zero pad), 'Mar 2027' for a month. Abbreviations are the fixed English list Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec, not Intl. */
export function formatPlanDate(date: string): string;

/** Total order = P11: planStart ascending, then day before month, then kind (country, state, park), then code in byte order, then id. Must equal the database ORDER BY used by the store. */
export function comparePlans(
  a: Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date'>,
  b: Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date'>,
): number;

/** The first-visit year a marked visit ends with: `existingYear` when it is an integer 1900..2100 (an existing year is NEVER overwritten, even when later than the plan's), otherwise `planYear(planDate)`. `existingYear` null or undefined means no year. Any other value (0, a fraction, a string) throws RangeError. The SQL of mark-visited must agree (COALESCE of the existing year then the plan's year); integration tests assert both. */
export function yearForMarkedVisit(existingYear: number | null | undefined, planDate: string): number;
```

Schemas (all `z.strictObject`, like `places.ts`):
- `PlanDateSchema`: a string accepted only when `parsePlanDate` is non-null (issue message "must be YYYY-MM-DD or YYYY-MM"). Contains no today-dependent rule.
- `PlanMemberIdsSchema`: array of positive int4 ids, length 1 to `PLACE_PLAN_MAX_MEMBERS`, all distinct (a duplicate is refused with a message that does not echo the value).
- `PlanWriteRequestSchema`: `{ kind: PlaceKindSchema, code: string, date: PlanDateSchema, memberIds: PlanMemberIdsSchema }` with a `superRefine` that the code is in the kind's catalog (reuse `isPlaceInCatalog` from `./places`; issue on `code`). Strict: an extra or missing key is refused.
- `PlanSchema`: `{ id: positive int4, kind, code, date: PlanDateSchema, memberIds: ascending distinct non-empty positive ints }`; `superRefine` that the code is in its catalog. Type `PlacePlan`. No `userId`, no member names (the page joins names from the members it already has).
- `PlansResponseSchema`: `{ today: 'YYYY-MM-DD' (a real calendar day, via `parsePlanDate` with precision day), plans: PlanSchema[] }`.
- `PlanCreateResponseSchema`: `{ plan: PlanSchema }` (used for POST and PUT).
- `PlanDeleteResponseSchema`: `{ removed: boolean }`.
- `PlanVisitedResponseSchema`: `{ marked: boolean, visits: PlaceVisitSchema[] }` (reuse `PlaceVisitSchema` from `./places`; `visits` is empty when `marked` is false; ordered by `memberId`).
- `PlanIdSchema`: reuse `PlaceIdSchema` from `./places` (positive int4 from path text); do not duplicate it.
- Inferred types for each.

Shape and semantic decisions the spec fixed, stated so you conform:
- The wire date is `YYYY-MM-DD` or `YYYY-MM`; precision is derived from the shape, never a separate field.
- "Not in the past" is NOT in any schema (it needs `today`); it is `planDateProblem(date, today)` called by the route with the database's `CURRENT_DATE`, on every POST and PUT.
- `GET /places/plans` returns `plans` ordered by `comparePlans`, `memberIds` ascending; a plan whose code is not in the catalog is not returned.
- Mark visited (`POST /places/plans/[id]/visited`) is one statement: for each member of the plan upsert `place_visits (member_id, place_kind, place_code, first_year)` with `first_year = COALESCE(existing non-null first_year, EXTRACT(YEAR FROM plan_date))`, then delete the plan and its member rows; it runs only for a past, in-catalog plan (a plan that is not past, or an orphan: 400 `INVALID_INPUT`, nothing written); an absent plan answers 200 `{ marked: false, visits: [] }`; the answer is the upserted visits.
- Error codes are `INVALID_INPUT` and `NOT_FOUND` only; a body member id that does not exist is 400, not 404; `PUT` of an absent plan is 404.

## Test file `packages/contracts/placePlans.test.ts`

Cases PL2-C1 to PL2-C8 of SPEC.md "Named test cases", with every `today` a literal string. The test file reads no clock. A self-check inside the test that `planIsPast` and `planDateProblem` agree on every plan date of a table of 60 sample dates against 5 values of `today` (the same sign for "past" and "problem" on the pairs where the date is valid), so the two functions cannot drift.

## Rationale per invariant

- **Dates are strings with a derived precision.** One value serves the form, the request, the sort and the display; a separate precision field could disagree with the string.
- **`today` is a parameter.** The route reads Postgres `CURRENT_DATE`; the contract has no clock, so tests inject `today` and cannot flake near midnight or a month end.
- **Month plan = first of the month, stored as a date.** One column, one ordering rule, no `YYYY-MM` text column to parse in SQL.
- **Existing non-null year is never overwritten.** A recorded first visit is the household's earlier fact; a plan made later cannot make it later.
- **Separate GET.** `PlacesResponseSchema` is strict and PL1's tests pin it; adding a key would break PL1 and every consumer for no gain.
- **No notes, no trip link, no status.** Owner decision D4 and the spec's non-goals; a resolved plan is deleted, not flagged.

## Verification (to be run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_pl2_g1; createdb b8_pl2_g1; DATABASE_URL=postgresql://localhost/b8_pl2_g1 npx node-pg-migrate up -m migrations` | exit 0, `1794200000000_place_plans` applied |
| 2 | SPEC.md acceptance #8 and blocks A to D against `b8_pl2_g1` (substitute the database name in `P` and `U`) | `2`; `seed=0` and eight `exit=1`; `first=0 dup=1 month=0 daymonth=0`; `1\|0\|1` then `exit=0`; `0\|0`, `exit=0`, `0` |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/placePlans.test.ts)` | passes, PL2-C1 to C8 |
| 4 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 5 | `git diff --quiet HEAD -- packages/contracts/places.ts packages/contracts/placesCatalog.ts; echo "exit=$?"` | `exit=0` |
| 6 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_pl2_g1 npx vitest run --config vitest.integration.config.mts app/api/v1/places/places.test.ts app/api/v1/loyalty)` | passes (the PL1 places suite and the existing loyalty suites that delete or insert members are unaffected by the new trigger and tables) |
| 7 | `dropdb b8_pl2_g1` | exit 0 |

Check first: `psql -Atc "show server_version"` (the trigger syntax you use must work on the repo's documented Postgres); that `place_plans` and `place_plan_members` are unused names; and that zod `strictObject`, `superRefine` and `ctx.addIssue({ code: 'custom', ... })` typecheck as in `packages/contracts/places.ts`.
