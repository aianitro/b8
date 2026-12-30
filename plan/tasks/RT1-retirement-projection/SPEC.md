# RT1-retirement-projection — Retirement projection page
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-30, decisions D1-D4 in ITEM.md, treated as fixed)
**Status:** DRAFT
**Author:** spec-writer

## Goal
A new page `/retirement`, reachable from the sidebar, projects the household's retirement-account money forward at a steady yearly growth rate and plots it by age. The owner picks one or more existing investment accounts on the page. The starting value is the sum of each linked account's latest balance reading, read through the existing shared reducer over `account_valuations`. It is never a typed figure, so the projection moves by itself when the ledger's balance changes. The owner also stores a birth year and birth month, a retirement age (default 60), a first-withdrawal age (default 65) and a growth rate (default 7%, stored as whole basis points). The page shows three headline figures: today, at the retirement age and at the withdrawal age. It also shows a line or area chart of value by age from today to the withdrawal age, with a "Retire" marker at the retirement age, a "401k withdrawals" marker at the withdrawal age and today's point marked. The page states that figures are nominal (not adjusted for inflation) and that the projection is growth only (no contributions, no withdrawals). Every input is editable on the page. Until settings are saved, the page shows an empty state with a short form. The projection itself is one pure, tested function that takes "today" as an argument.

## Non-goals
- No contributions, employer match, Social Security, IRA/Roth tax treatment, inflation-adjusted view, Monte Carlo or withdrawal-phase drawdown (ITEM.md "Out of scope"). No input, column, label or hint for any of them.
- No chart or figure beyond the withdrawal age. Nothing is projected after withdrawals begin.
- No typed starting balance, and no stored balance, projection or "value at 60" column anywhere. Derived values are never stored.
- No second "latest balance of an account" reducer. No use of an account's ledger running balance (`beginning_balance` + transactions). No `ORDER BY valued_at ... LIMIT 1` or `DISTINCT ON` in any new file.
- No per-user settings and no multiple scenarios. One household row.
- No reading of any `transactions` row, category, `hidden` or `exclude_from_budget` flag. No gift-mask exposure.
- No demo-seed change and no fixture holding the owner's real balance, rate or birth date. Tests seed their own fabricated accounts.
- No dependency change (`package.json`, `package-lock.json`). Recharts is already installed.
- No generic "sections" framework or plugin point for future sources. The page is simply composed so a later step can add a section. Do not build the abstraction now.
- No new push, e-mail, scheduler or alert. No outbound call of any kind.
- No edit to the Sidebar beyond one new nav entry, no edit to `accountTypes.ts`'s existing entries, and no change to how any other page reads balances.
- No "clear all" or DELETE route.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1795100000000_retirement_projection.sql` | new tables: one household settings row, and the set of linked accounts. No row is seeded. Nothing existing is altered. | additive |
| `db/schema.sql` | mirrors the two new tables | additive |
| `packages/contracts/retirement.ts` (new) | settings request/response schemas, bounds and defaults, percent-text to basis-points parser | additive |
| `packages/contracts/index.ts` | one re-export line | additive |

Details are in CONTRACT.md.

## Conventions this task must honor
- **Sign:** every amount on this page is a positive magnitude of money the household holds. Only accounts of type `investment` that are NOT `is_liability` may be linked, so no liability and no negative-signed balance enters the sum. The projection does not clamp or abs() a reading. A reading of exactly 0 is a real reading and projects to 0 everywhere. Rounding is half away from zero, which equals half up for the normal non-negative case.
- **Units and rounding:** all money inside the projection is an integer number of cents. A reading's NUMERIC(14,2) value is converted to integer cents per account, then the cents are added as integers (never summing floats). Each reported value is computed independently from the starting cents with ONE rounding at the end (`round(startCents × (1 + rate)^(n/12))`, `n` = whole months from now to that point). No value is derived from another rounded value, so the chart point at an age and the headline figure for that age are the same integer. The rate is whole basis points (700 = 7.00%), never a float. Input "7.35" must store 735 (not 734, which `7.35*100` would give), and a percent with more than two decimals is rejected, not rounded.
- **Compounding rule for the fractional first year (the one the owner must be able to read):**
  1. Time is measured in whole calendar months. `ageMonths = (todayYear*12 + todayMonth) - (birthYear*12 + birthMonth)`. The birth day is not stored and today's day is ignored.
  2. A person reaches age `A` in the birth month of year `birthYear + A`. The months from now to age `A` are `n_A = 12*A - ageMonths`.
  3. The value after `n` months is `startCents × (1 + rate)^(n/12)`. That is the same as compounding monthly at `(1+rate)^(1/12) - 1`, so exactly 12 months equals exactly one annual growth step and 6 months is the square root of one step. Neither "simple interest for the part-year" nor "no growth until the first full year" is allowed.
  4. Worked example, fabricated: today = 2026-12-30, birth = 1967-06, retirement age 60, withdrawal age 61, rate 700 bp, start = 10,000,000 cents. `ageMonths` = 59*12 + 6 = 714. Retirement: `n` = 720 - 714 = 6 months, year 2027, month 6, value 10,344,080 (the square root of 1.07 is about 1.0344080433). Withdrawal: `n` = 18, year 2028, month 6, value 11,068,166 (1.07^1.5 is about 1.1068166063). The points are exactly three: today (age 59 years 6 months, 10,000,000), age 60 (10,344,080), age 61 (11,068,166).
  5. Whole-year example: today = 2026-12-30, birth = 1966-12, retirement age 60, withdrawal age 62, rate 700 bp, start 10,000,000. `ageMonths` = 720, so the retirement milestone is `now` (n = 0, value 10,000,000). The age-61 point is 10,700,000 and the age-62 point is 11,449,000, both exact.
- **Time source:** "today" is passed into the pure function. The page reads it from the database (`CURRENT_DATE`, as `YYYY-MM-DD` text), never from the JS clock. Tests pass literal dates.
- **Landscape + exclusions:** not applicable. The page reads no transaction, so `hidden` and `exclude_from_budget` have no meaning here, and `landscape` is not a filter. The link set is the household's explicit choice among investment accounts, whichever landscape each is in.
- **Null semantics:** "no balance reading" is `null`, never 0, and shows as "—".
  - No linked account, or no linked account with a reading: no starting value. Headline figures show "—". The chart draws no series. The page says which of the two reasons applies.
  - Some linked accounts with a reading, some without: the value is the sum of those with a reading, and the page names the count without one ("not counting N account(s) with no balance yet"). It never silently counts them as 0.
  - A milestone whose age is already passed (`n_A < 0`) is `passed`: no value and no marker, shown as "Reached". `n_A = 0` is `now`: value equals today's start and the marker sits on today's point. A value above 9,007,199,254,740,991 cents is `null` ("—"), never a precision-damaged integer.
- **Birth/age edge rules:** if both milestones are `passed`, the chart shows only today's point and the page says both ages are reached. If only the retirement age is passed, the "Retire" marker is absent, the withdrawal marker and series remain, and the retirement headline shows "Reached". A birth year-month later than today's year-month is invalid (rejected on save, and returned by the function as an invalid-birth result, never a negative age).
- **Validation (save):** birth year 1900 to today's year, birth month 1 to 12, retirement age and withdrawal age whole numbers 18 to 100, retirement age greater than the withdrawal age rejected (equal is allowed), growth rate 0 to 2500 bp whole, linked accounts 0 to 20 distinct ids, each an existing `investment` account that is not `is_liability`. A refused body echoes nothing from the input.
- **Display:** a rate shows as a percent with at most two decimals ("7%", "7.25%"). Every input field is `text-base sm:text-sm` and the page has no sideways scroll at 390 px. Copy on the page contains the words "not adjusted for inflation" and "no contributions".

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB (tree before the task) | **yes** | `npx node-pg-migrate` | `createdb b8_rt1_probe && DATABASE_URL=postgresql://localhost/b8_rt1_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_rt1_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_rt1_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | after the new migration only: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt1_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/fares/fares.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | The four new test files and `packages/contracts/retirement.ts` do NOT exist yet | **yes** (created by this task) | n/a | `ls packages/contracts/retirement.ts apps/web/lib/domain/retirementProjection.test.ts 2>&1 \| grep -c "No such file"` prints `2` | filled at G0 |
| T5 | `migrations/1795000000000_trip_territories.sql` is the highest migration | **yes** | n/a | `ls migrations \| sort \| tail -1` prints `1795000000000_trip_territories.sql` | filled at G0 |
| T6 | Network access, a live Plaid call, a wall clock | **NO** | no command may need any | n/a | n/a |

## Acceptance commands
`U=postgresql://localhost/b8_rt1_throwaway`. Test files the implementer must create: `packages/contracts/retirement.test.ts` (cases RT1-C1..), `apps/web/lib/domain/retirementProjection.test.ts` (RT1-P1..), `apps/web/lib/retirementUi.test.ts` (RT1-U1..), `apps/web/app/api/v1/retirement/retirement.test.ts` (RT1-I1.., integration). All test data is fabricated. Test titles must begin with their case id.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 3 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts ../../packages/contracts/retirement.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt1-unit.txt \| grep -E "^ +Tests "; grep -oE "RT1-[CPU][0-9]+" /tmp/rt1-unit.txt \| sort -u \| wc -l)` | the `Tests` line shows `passed` and no `failed`; the id count is at least `40` |
| 4 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts --reporter=verbose 2>&1 \| grep -E "RT1-P(1\|2\|3\|4\|5\|6\|7\|8\|9\|10\|11\|12\|13\|14) ")` | one passing line for each of RT1-P1 to RT1-P14 (see "Named test cases") |
| 5 | `dropdb --if-exists b8_rt1_throwaway; createdb b8_rt1_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"; psql -d b8_rt1_throwaway -Atc "select name from pgmigrations order by id desc limit 1"` | `up=0`, then `1795100000000_retirement_projection` |
| 6 | `DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"; DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up2=$?"; psql -d b8_rt1_throwaway -Atc "select count(*) from information_schema.tables where table_name like 'retirement%'"` | `down=0`, `up2=0`, then `2` |
| 7 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt1-int.txt \| grep -E "^ +Tests "; grep -oE "RT1-I[0-9]+" /tmp/rt1-int.txt \| sort -u \| wc -l)` | `Tests` line shows `passed`, no `failed`; id count at least `14` |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts; echo "exit=$?")` | `exit=0`, no failed file. Known pre-existing, record and nothing else: the seven `travelYear.test.ts` failures (H-PL4-a) |
| 9 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")` | `exit=0` |
| 10 | `grep -c "app/retirement/page.tsx" apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs` | `…giftSurfaceRegistry.ts:1` and `…gifts-surface-check.mjs:1`. The route `app/api/v1/retirement/route.ts` must also have exactly one registry entry: `grep -c "app/api/v1/retirement/route.ts" apps/web/lib/giftSurfaceRegistry.ts` prints `1` |
| 11 | `grep -c "href: '/retirement'" apps/web/components/Sidebar.tsx` | `1` |
| 12 | `grep -rlE "latestValuationByAccount" apps/web/lib apps/web/app/retirement apps/web/app/api/v1/retirement --include=*.ts --include=*.tsx \| grep -c retirement` | at least `1` |
| 13 | `grep -rnE "DISTINCT ON\|ORDER BY +valued_at\|beginning_balance" $(git ls-files -mo --exclude-standard apps/web packages \| grep -i retirement \| grep -v "\.test\.") \| wc -l` | `0` (no second reducer, no ledger balance in any new retirement file) |
| 14 | `git ls-files -mo --exclude-standard \| grep -vE "\.(png\|ico\|svg)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in a changed or new file) |
| 15 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 16 | `npm run build; echo "exit=$?"` | `exit=0` |
| 17 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files`/`Tests` against the GATES.md baseline plus the new files. Known pre-existing: `yearEndMoves.test.ts` fails on the 1st of a month; `loyaltyRedemptions.test.ts` can trip on a log timestamp containing `22.22` |

### Named test cases
Pure function, `retirementProjection.test.ts` (today and every date literal; no `Date.now`, no fake timers needed):
- RT1-P1 worked example 1 above: milestones n = 6 and 18, values exactly 10,344,080 and 11,068,166, years 2027 and 2028, exactly 3 points in that order.
- RT1-P2 worked example 2: retirement milestone `now`, points exactly today / 61 / 62 with 10,000,000 / 10,700,000 / 11,449,000.
- RT1-P3 NEGATIVE control, fractional-year rule: for example 1 the value at 6 months is NOT 10,350,000 (simple part-year), NOT 10,000,000 (no part-year growth), NOT 10,700,000 (full-year credit); the value at 18 months is NOT 11,074,500 (annual compounding then simple).
- RT1-P4 rounding once: for start 3,333,333 cents, 700 bp, each point equals `Math.round(start * Math.pow(1.07, n/12))` computed in the test from the same inputs; the headline milestone integer equals the chart point of the same age; and the points are NOT equal to a chain that rounds each month (a test builds that chain and shows at least one differing point for a start and n chosen so it differs).
- RT1-P5 zero rate: every value equals start exactly (no power drift). Zero start: every value 0, not null.
- RT1-P6 NEGATIVE control, null vs 0: start null gives null milestone values, an empty point list and no throw. Start 0 gives 0, not null. A single test asserts the two results are different.
- RT1-P7 passed milestone: birth 1960-01 today 2026-12-30, ages 60/65: both `passed`, null values, exactly one point (today).
- RT1-P8 retirement passed, withdrawal ahead: birth 1963-01 today 2026-12-30, ages 60/65: retirement `passed` (null value), withdrawal `future` with n = 13, points exactly today / 64 / 65 where the age-64 point has n = 1.
- RT1-P9 equal ages: retirement = withdrawal = 65 gives one point at age 65 and both milestones carrying the same value.
- RT1-P10 NEGATIVE control, order: retirement age greater than withdrawal age is refused (rejection result or throw, pinned by the test), never swapped silently.
- RT1-P11 NEGATIVE control, future birth: a birth year-month after today's gives an invalid-birth result, never a negative age or a projection.
- RT1-P12 point set: for birth 1980-06, today 2026-12-30, defaults 60/65, 700 bp: points have strictly increasing age, no point at or before today except today's own, the last point is age 65, the retirement age 60 is present, the age-47 point has the year 2027, and there are exactly 19 points (today + ages 47..65).
- RT1-P13 overflow: a start and rate that exceed 9,007,199,254,740,991 cents give null for that point, not a rounded wrong integer.
- RT1-P14 the sum of linked balances is done in integer cents: two readings of 0.10 and 0.20 sum to exactly 30 cents.

Contracts, `retirement.test.ts` (RT1-C):
- C1 accepts defaults.
- C2 rejects retirement age greater than withdrawal age.
- C3 rejects birth month 0 and 13, birth year 1899.
- C4 rejects age 17 and 101.
- C5 rejects rate 2501 and -1.
- C6 rejects 21 account ids and a duplicate id.
- C7 rejects an unknown key (strict).
- C8 percent text "7.35" gives 735 exactly, "7" gives 700, "0" gives 0.
- C9 NEGATIVE control, percent: "7.355", "7,5", "", "abc", "-1" and "1e1" are rejected, never rounded or coerced.

Page and form, `retirementUi.test.ts` (RT1-U, source scans plus pure view logic):
- U1 chart component is `'use client'`, uses `ResponsiveContainer` height 260, `CartesianGrid`, tick font size 12, a `Tooltip` formatter, exactly two `ReferenceLine`s with the labels "Retire" and "401k withdrawals", and contains no `fetch(` (data flows server to client).
- U2 every `input`, `select` in the settings form carries `text-base sm:text-sm`.
- U3 the page source contains "not adjusted for inflation" and "no contributions".
- U4 view logic: null start renders "—" in all three headline slots and no series.
- U5 partial readings render the "not counting N account(s)" notice with the correct N.
- U6 `passed` renders "Reached".
- U7 rate display "7.25%".
- U8 the empty state shows the form when no settings row exists, with ages and rate prefilled 60 / 65 / 7 and birth blank.
- U9 the page reads "today" from the database date, not the JS clock: `grep` of the page and store sources for `new Date(` finds none used for age.

Integration, `retirement.test.ts` (RT1-I; real handler, store, scratch Postgres; fabricated accounts):
- I1 GET with no row returns settings `null` and the eligible list.
- I2 PUT then GET round-trips every field; a second PUT replaces (still one row, links replaced).
- I3 the start value is the LATEST reading by `valued_at`: reading A (older date, inserted second, higher id) and reading B (newer date, inserted first). The start is B. NEGATIVE control: last-inserted wins would give A.
- I4 two linked accounts: start is the sum of integer cents of each account's own latest reading.
- I5 NEGATIVE control, eligibility: PUT with a `depository` account, an `investment` account with `is_liability` true, and a nonexistent id is each refused with the fixed sentence, nothing stored, and the sentence does not contain the offending input.
- I6 an `investment` account with no reading: reported `null`, not 0; the others still sum.
- I7 a ledger-mode `investment` account with transactions and a `beginning_balance` but no valuation row reads `null`, NOT its running balance.
- I8 NEGATIVE control, validation: retirement age 66 with withdrawal 65, birth year 2999, birth month 13, rate 2501 are each 400, no row written.
- I9 401 with no credential, 403 for a read-scope token on PUT, 200 for a read-scope GET.
- I10 the account list in the answer holds only `investment` accounts; a `checking` account seeded in the same test is absent (NEGATIVE control).
- I11 a PUT with zero accounts is accepted and the page's start is `null`.
- I12 PUT is atomic: an invalid third account id leaves the previous settings and links unchanged.
- I13 deleting a linked account (if the app permits it, otherwise removing its row directly in the test) leaves no dangling link and GET answers 200.
- I14 no response body contains the string of any seeded account number or token; the answer carries ids, names, subtypes, cents and dates only.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Part-year growth compounds, not simple and not skipped | 6 months at 700 bp on 10,000,000 must NOT equal 10,350,000, 10,000,000 or 10,700,000 | RT1-P3, acceptance #4 |
| 2 | One rounding at the end | a month-by-month rounded chain must differ from the reported points | RT1-P4 |
| 3 | No reading is "—", zero is a number | null start vs start 0 give different results | RT1-P6, RT1-I6 |
| 4 | Latest reading wins by date, not arrival | an older reading inserted later must lose | RT1-I3 |
| 5 | Ledger running balance is never the balance | ledger-mode account with transactions and no reading reads null | RT1-I7, acceptance #13 |
| 6 | Only non-liability investment accounts are linkable | depository, liability investment and nonexistent ids | RT1-I5, RT1-I10 |
| 7 | Retirement age may not exceed withdrawal age | 66 vs 65 | RT1-P10, RT1-C2, RT1-I8 |
| 8 | Birth cannot be in the future or malformed | birth 2999, month 0 and 13, year 1899 | RT1-P11, RT1-C3, RT1-I8 |
| 9 | Rate is whole basis points, no float, no rounding of extra decimals | "7.355", "7,5", "1e1", "-1", 2501 | RT1-C5, RT1-C9 |
| 10 | A passed age produces no value and no marker | birth making age 60 already past | RT1-P7, RT1-P8, RT1-U6 |
| 11 | Overflow never shows a damaged integer | value above the safe-integer range | RT1-P13 |
| 12 | No second reducer, no wall clock, no real figure | `DISTINCT ON`, `ORDER BY valued_at`, `beginning_balance` in new files; `new Date(` for age; a dollar-digit figure in a changed file | acceptance #13, #14, RT1-U9 |
| 13 | The chart gets its data from the server | `fetch(` in the chart component | RT1-U1 |
| 14 | A refused body echoes nothing | the offending input must not appear in the refusal | RT1-I5, RT1-I8 |
| 15 | Both gift-surface tables list the page and the route | missing entry in either | acceptance #9, #10 |

## Evidence required
- The printed output of the pure function for worked examples 1 and 2 (milestones and points) pasted in GATES.md.
- The `Tests` and `Test Files` lines of acceptance #3, #7, #8 and #17, each with its before/after count.
- Migration up / down / up log from acceptance #5 and #6.
- Headless screenshots shrunk with `sips -Z 900`: desktop, and phone at 390 px showing no sideways scroll (document `scrollWidth` equals `clientWidth`). Taken against a scratch database with fabricated accounts only. The empty-state screenshot too. None may show the owner's real balance.
- A short list of the 401k-like accounts the picker would offer, by type and subtype counts, taken from a scratch database. Real ledger data is not needed and must not be pasted.
- The `scripts/gifts-surface-check.mjs` PAGES entry diff.

## Failure modes to test
- Age off by one month: the milestone month is the birth month of year `birthYear + A`, not the month before or after. Check with `ageMonths` 714 (example 1).
- Today's day or the birth day leaking in: only year and month are used. A date of 2026-12-01 and 2026-12-31 must give identical results.
- Fractional first year treated as simple interest, as zero growth, or as a whole year; the exponent `n/12` using integer division.
- Rounding per month or per year, so the chart point and headline for the same age differ by a cent.
- `7.35 * 100` float drift storing 734; percent text with a locale comma.
- Sum of balances done on floats (0.1 + 0.2 = 0.30000000000000004).
- A zero reading treated as "no reading", or no reading shown as 0 (the app shows "—" rather than a wrong zero).
- "Latest reading" taken by row order or by `id` instead of `valued_at` (a back-dated entry inserted later), or a second reducer written that drifts from the shared one.
- A ledger-mode account's running balance used because it is non-null.
- A linked account in `account_valuations` with several sources: any source counts, none is filtered; an implementation filtering on `source = 'manual'` would miss Plaid readings.
- Account eligibility checked only in the UI picker, not on save; a liability accepted; an account deleted after linking breaking the page.
- Both ages passed, equal ages, retirement passed with withdrawal ahead: markers drawn at x of the past, a point list with a point before today, or a division by zero.
- Marker labels hard-coded "60" and "65" instead of following the stored ages; x axis showing months instead of age.
- Empty list vs null for the series: the chart rendering a flat zero line when no balance exists.
- Chart `ReferenceLine` x not on the axis domain when the age is fractional today (59.5) and the marker at 60; domain must include the markers.
- A JOIN of accounts to valuations multiplying a row, double counting a balance (a fanout); the start must equal the sum of one latest reading per account.
- Settings PUT not atomic (settings replaced but links not), a second settings row, a stale link row left after the settings row is replaced.
- Refusal sentence echoing user input; a read-scope token able to PUT.
- Page reading the JS clock: an age that changes with the server's time zone at midnight.
- A figure from the owner's real ledger in a test, comment, screenshot or commit message.
- Phone: sideways scroll at 390 px, an input under 16 px causing iOS zoom, the chart's tick labels overlapping.

## Rollback
Revert the commit. The migration's Down drops the two new tables (links first). That loses the saved birth month, ages, rate and account links, which are re-enterable on the page in under a minute. No other table, no ledger row and no balance reading is touched, so no CSV restore is needed. Before the production deploy the owner needs no backup. After rollback `/retirement` is gone, and the sidebar entry, registry entries and the PAGES entry are removed with the commit (the wiring tests prove the registry and the page agree).
