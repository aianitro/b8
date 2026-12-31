# RT12-retirement-balance-at-age — Retirement: a "Balance at N" headline card, N set in the settings dialog (default 88)
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-31, decisions D1-D3 and proposed defaults in ITEM.md, defaults treated as fixed unless the owner corrects them at G0). Builds on RT1 `730cd19`, RT2 `f8388fc`, RT4, RT7, RT8 `d253c70`, RT9 `87031d6`, RT9d `6401216`, RT11 `fafa658`.
**Status:** FROZEN (G0 2026-12-31)
**Author:** spec-writer
**Tier:** Full (a stored setting: contract field and a migration).

## Goal
On `/retirement` one more headline card appears, last in the row: **"Balance at N"**, showing the projected total (401k plus other investments, future dollars) at the month the person turns N, which is the very figure the chart draws at age N. N is a whole-year age the household types in the "Retirement settings" dialog, in a new field "Show balance at age" placed directly after "First withdrawal at age", and it defaults to 88. The household stores it (one new non-null integer on the settings row, backfilled to 88, never below the retirement age). When the money runs out before age N the card shows `$0` with the sub-line `Ran out at age A`. With no balance, a passed age or a projection too large to hold exactly, it shows "—" with a stated reason. On desktop (lg and up) a page with a spend shows five cards across; below lg the cards sit two per row. The projection arithmetic, the chart, its markers and tooltip, and every existing card's wording are untouched.

## Non-goals
- No change to `apps/web/lib/domain/retirementProjection.ts` (growth, inflation, pool order, the gap rule, SSA, points, "lasts"): the card READS a figure the projection already produces. A diff in that file is a defect (acceptance #13).
- No chart marker for the balance age, no new tooltip content, no change to `apps/web/components/charts/RetirementProjectionChart.tsx`, to the marker list, bands, legend, domain or point values. The marker array must deep-equal what it was before for every existing case.
- No "today's dollars" version, no toggle between nominal and real, no second balance age, no list of ages, no per-pool split on the card. One age, one nominal figure (owner D1).
- No new route, no new endpoint, no change to `apps/web/app/api/v1/retirement/route.ts` (the schema change flows through it), no push, alert, digest or findings entry, no outbound call, no new dependency.
- No change to the wording, value or sub-line of the four existing cards ("Today", "At <retirement age>", "Annual spending", "Lasts until age" / "Lasts"), nor to the "Uncovered from age A to B" note. Their order and their indices 0 to 3 in the view's `headlines` array stay.
- No change to the settings dialog's tabs, the Accounts list, the SSA tab, or the existing fields' labels, validation sentences and prefills. The new field is not on a tab.
- No stored derived value: no balance, no depletion age, no "ran out" flag is a column. Everything is derived on read.
- No change to the retirement-age, withdrawal-age or age-order rules; the withdrawal age does NOT bound the balance age (the balance age may be before, equal to or after it).
- Do not reach for these shortcuts: reading the figure back from the rendered chart; computing a second projection loop for the card; clamping a too-early balance age silently instead of refusing it; storing the age in a JSON blob or a second table; a per-card Save; showing the card only with a spend; hiding the card when N is after the chart's last point (it must still show the value, "Ran out", or "—" as specified).

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `packages/contracts/retirement.ts` | New exported constant `RETIREMENT_BALANCE_AGE_DEFAULT = 88` (equals the column default). `RetirementSettingsRequestSchema` gains ONE OPTIONAL field `balanceAge`: integer, `RETIREMENT_MIN_AGE`..`RETIREMENT_MAX_AGE` (18..100), NOT nullable. An omitted `balanceAge` is stored as 88 (PUT replaces the whole form, the RT2 pattern: an omitted field never keeps the stored value). `RetirementSettingsSchema` (the answer) gains `balanceAge` (same integer bounds, required, never null). Both schemas gain one extra refinement, issue on path `['balanceAge']`, message `balance age must not be before the retirement age`, refusing an EFFECTIVE balance age (after the 88 default is applied to an omitted one) below `retirementAge`; equal is accepted. The existing age-order refinement and its message are unchanged. Header comment states: whole years, nominal, never null, 88 default, and the lower and upper bound. | additive |
| `migrations/1795500000000_retirement_balance_age.sql` | `ALTER TABLE retirement_settings ADD COLUMN balance_age INTEGER NOT NULL DEFAULT 88 CONSTRAINT retirement_settings_balance_age_range CHECK (balance_age BETWEEN 18 AND 100)`. The Up must also leave EVERY existing row valid under the contract's refinement: a pre-existing row whose `retirement_age` is above 88 must read back a `balance_age` equal to its `retirement_age`, a row at or below 88 reads back 88 (acceptance #5). Down drops the column (its CHECK goes with it); NOT lossless, the header says so and says the value is re-enterable. RT1, RT2 and RT9 migrations are not edited. | additive |
| `db/schema.sql` | Same column and constraint name in `retirement_settings`, with a comment citing RT12 and migration `1795500000000`. | additive |

No other contract file changes. `retirementStore.ts` reads and writes the column (every save writes it); that is store work, not a contract. No DB CHECK ties `balance_age` to `retirement_age` (the contract and the route refuse that; the migration's backfill keeps existing rows valid).

## Conventions this task must honor
- **Sign and units.** `balanceAge` is a whole number of years. The card's figure is the integer-cents total, non-negative, formatted by the existing `formatCents`. It is `0` only when the money has run out; it is never negative and never a stand-in for "unknown" ("—" is).
- **Rounding.** No new rounding anywhere. The card shows the SAME once-rounded, clamped reported cents the chart plots at that age (with a spend: the projection's reported balance at month `n = 12 × N − ageMonths`; with no spend: the existing growth-only `valueAfterMonths(start, growthBp, n)`). The card must equal the chart's point at age N to the cent whenever that point exists.
- **Nominal.** Future dollars, as the chart (owner D1). The RT11 Social Security surplus deposits and RT8 pool order are already inside the figure; the card does not re-derive them.
- **Landscape and exclusions.** `capital`; `hidden` and `exclude_from_budget` do not apply (the page reads accounts, readings and the retirement tables, never a transaction).
- **Null semantics.** `balanceAge` is never null. A figure that cannot be known is "—" with a sub-line, never `$0`. `$0` appears only in the ran-out case.
- **Time.** No JS clock: `n` uses the projection's `ageMonths` (year and month only, the day ignored, "today" the database's CURRENT_DATE).

### The card, fully stated
`n = 12 × N − ageMonths` (whole months from today to the month the person turns N; may be negative). Title is `Balance at N` with N the stored balance age (never a fixed 88). The card is the LAST element of the headlines: it follows "Annual spending" when there is no spend, and "Lasts until age" / "Lasts" when there is one. It is present in every `projection` view (four cards without a spend, five with one). The first branch that applies wins, in this order:

1. **No balance** (`startCents` is null: no linked account, or none has a reading): value `—`, sub `No balance yet`.
2. **Behind today** (`n < 0`): value `—`, sub `Age N is behind today`.
3. **Unknown** (a spend is set and the drawdown's `lasts` is null, an overflow): value `—`, sub `Too large to project exactly`.
4. **Ran out** (a spend is set, `lasts.kind` is `until`, and `lasts.monthsAhead <= n`, so the balance is already at 0 in month n; EQUAL counts): value `formatCents(0)`, sub `Ran out at age A`, with `A = floor(lasts.ageMonths / 12)`, the same floor the "Lasts until age" card uses.
5. **Normal**: value `formatCents` of the reported balance at month n, sub the calendar month and year of that birthday, `<Month name> <birthYear + N>` using the birth month and the same month names as the existing "At <retirement age>" card (for example `December 2054`). With a spend that is `monthlyCents[n]`; with a spend and `lasts.kind` `past` the same array holds month n (n is at most the month of age 100); with no spend it is `valueAfterMonths(startCents, growthBp, n)`. An age reached this month (`n = 0`) shows today's balance and this month's name.

Branch 3 never applies without a spend.

### Dialog field
One field, label `Show balance at age`, in the existing two-column grid directly after "First withdrawal at age", spanning both columns (like the spend), `inputMode="numeric"`, `required`, `autoComplete="off"`, with the same `FIELD` class as its neighbours (`text-base sm:text-sm`, `min-h-11 sm:min-h-0`, no field under 16 px on touch) and a caption `Whole years, from the retirement age to 100. Shown as the card "Balance at N".` The empty-state prefill is `88`; a stored value prefills as its decimal text. The value is parsed as a whole number (digits only, as `whole` does for the other age fields); a typed value that is not a whole number, or is below the typed retirement age, or above 100, is refused client-side with exactly `Type the balance age as a whole number from the retirement age up to 100.` and NOTHING is sent. The PUT body ALWAYS carries `balanceAge` (the form never omits it). The error line stays where it is (outside both tab panels).

### Layout
The card row is `grid grid-cols-2 gap-3` below lg. At lg and up a row of five cards is `lg:grid-cols-5` and a row of four stays `lg:grid-cols-4`. The class is chosen from the headlines count (4 or 5), so the existing "three cards" layout is no longer reachable on a `projection` view. The fifth card sits alone on its row below lg (no `col-span` is added); no card overflows its cell at 390 px (the figure keeps `break-words`).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `tsc` runs with `--incremental false` | **yes** | n/a | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` prints `exit=0` before the change | filled at G0 |
| T2 | The highest migration before the task is `1795400000000_trip_place_visited_on.sql`; no RT12 ids exist | **yes** | n/a | `ls migrations \| sort \| tail -1; grep -rc "RT12-" apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts apps/web/app/api/v1/retirement/retirement.test.ts` prints `1795400000000_trip_place_visited_on.sql` then three `:0` lines | filled at G0 |
| T3 | Postgres on localhost with `psql`, `createdb`, `dropdb` | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T4 | node-pg-migrate runs up and a down step on a throwaway DB | **yes** | `npx node-pg-migrate` | `dropdb --if-exists b8_rt12_probe; createdb b8_rt12_probe && DATABASE_URL=postgresql://localhost/b8_rt12_probe npx node-pg-migrate up -m migrations >/dev/null; DATABASE_URL=postgresql://localhost/b8_rt12_probe npx node-pg-migrate down -m migrations >/dev/null; echo "exit=$?"; psql -d b8_rt12_probe -Atc "select name from pgmigrations order by id desc limit 1"; dropdb b8_rt12_probe` prints `exit=0` then the name of the migration before `1795400000000_trip_place_visited_on` (the orchestrator records it at G0; this is the pre-change measurement, since the down removes the newest migration) | filled at G0 |
| T5 | The integration config accepts a database named `b8_rt12_throwaway` | **yes** | `apps/web/lib/testDbGuard.setup.ts` | after the new migration only: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt12_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts; echo "exit=$?")` prints `exit=0` | filled at G0 |
| T6 | No dataless iCloud placeholders and no `* 2.ts` copies under touched files | **yes** | n/a | `find apps/web/lib apps/web/components apps/web/app/retirement apps/web/app/api/v1/retirement packages/contracts migrations -flags +dataless \| wc -l; find apps/web packages migrations -name "* 2.*" -not -path "*/node_modules/*" -not -path "*/.next/*" \| wc -l` prints `0` then `0` | filled at G0 |
| T7 | Baseline of known pre-existing failures | **yes** | n/a | `(cd apps/web && npx vitest run app/api/v1/travel/travelPage.test.ts; echo "exit=$?")` and the `travelYear.test.ts` result under the integration config; record both | filled at G0 |
| T8 | Baselines N0 (earlier unit ids), N1 (earlier integration ids) and N2 (domain test count), measured BEFORE the change | **yes** | n/a | `N0`: `(cd apps/web && npx vitest run lib/retirementUi.test.ts ../../packages/contracts/retirement.test.ts --reporter=verbose 2>&1 \| grep -oE "RT[0-9]+[a-z]?-[PUC][0-9]+" \| sort -u \| wc -l)`; `N2`: `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts 2>&1 \| grep -E "^ +Tests ")`; `N1`: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt12_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 \| grep -oE "RT[0-9]+-I[0-9]+" \| sort -u \| wc -l)` (on a DB migrated to HEAD); record N0, N1, N2 in GATES.md | filled at G0 |
| T9 | Network, a live Plaid call, a wall clock, the dev database | **NO** | no command may need any | n/a | n/a |

## Acceptance commands
`U=postgresql://localhost/b8_rt12_throwaway`. The implementer EXTENDS the existing test files with ids `RT12-C*` (contract), `RT12-U*` (view, form and page source scans), `RT12-I*` (route, fabricated `zqrt12_` accounts, cleaned up in the file's `clear`). Titles begin with their id. The domain test file is NOT edited (the projection is untouched). Today is 2026-12-30 in every example. The view test header maps each fact below (card title, value, sub, headline count) to its field.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npx eslint packages/contracts/retirement.ts packages/contracts/retirement.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/lib/retirementStore.ts apps/web/components/RetirementSettingsForm.tsx apps/web/app/retirement/page.tsx apps/web/app/api/v1/retirement/retirement.test.ts; echo "exit=$?"` | `exit=0` (slow; run in the background) |
| 3 | `(cd apps/web && npx vitest run lib/retirementUi.test.ts ../../packages/contracts/retirement.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt12-unit.txt \| grep -E "^ +Tests "; for p in RT12-C RT12-U; do grep -oE "$p[0-9]+" /tmp/rt12-unit.txt \| sort -u \| wc -l; done; grep -oE "RT[0-9]+[a-z]?-[PUC][0-9]+" /tmp/rt12-unit.txt \| grep -v "^RT12-" \| sort -u \| wc -l)` | `Tests` line passed, no `failed`; counts of at least `6` and `16`; the last count is at least `N0` (nothing earlier stopped running) |
| 4 | `git diff -U0 HEAD -- apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts \| grep '^+' \| grep -v '^+++' > /tmp/rt12-added.txt; for s in "Balance at" "Ran out at age 62" "December 2027" "December 2054" "Age 65 is behind today" "No balance yet" "Too large to project exactly" "7_200_000\|7200000" "3_600_000\|3600000" "balance age must not be before the retirement age"; do printf '%s: ' "$s"; grep -c -- "$s" /tmp/rt12-added.txt; done` | every line ends in a number of at least `1` (the hand-checked literals of the worked examples, and the exact sentences, are in lines ADDED by this task, so a test deriving its expectation from the implementation cannot stand in and a no-op passes none of them) |
| 5 | `dropdb --if-exists b8_rt12_throwaway; createdb b8_rt12_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"; DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down1=$?"; psql -d b8_rt12_throwaway -Atc "select name from pgmigrations order by id desc limit 1"; psql -d b8_rt12_throwaway -Atc "insert into retirement_settings (singleton,birth_year,birth_month,retirement_age,withdrawal_age,growth_bp) values (true,1966,12,60,65,700)"; DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up2=$?"; psql -d b8_rt12_throwaway -Atc "select balance_age, annual_spend_cents is null, inflation_bp from retirement_settings"; DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down2=$?"; psql -d b8_rt12_throwaway -Atc "update retirement_settings set retirement_age=95, withdrawal_age=95"; DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up3=$?"; psql -d b8_rt12_throwaway -Atc "select balance_age from retirement_settings"` | `up=0`, `down1=0`, `1795400000000_trip_place_visited_on`, `INSERT 0 1`, `up2=0`, `88\|t\|300` (an existing row backfills to 88, RT2 values untouched), `down2=0`, `UPDATE 1`, `up3=0`, `95` (a row whose retirement age is above 88 backfills to its retirement age, never below it) |
| 6 | `psql -d b8_rt12_throwaway -Atc "update retirement_settings set retirement_age=60, withdrawal_age=65"; for v in 17 101 0 -1; do psql -d b8_rt12_throwaway -Atc "update retirement_settings set balance_age=$v" 2>&1 \| grep -c "retirement_settings_balance_age_range"; done; psql -d b8_rt12_throwaway -Atc "update retirement_settings set balance_age=null" 2>&1 \| grep -c "not-null constraint"; for v in 18 100 88; do psql -d b8_rt12_throwaway -Atc "update retirement_settings set balance_age=$v"; done` | `1` four times (every bad age names the CHECK), `1` (null refused: the column is NOT NULL), then `UPDATE 1` three times (18, 100 and 88 accepted) |
| 7 | `Q="select column_name\|\|':'\|\|is_nullable\|\|':'\|\|coalesce(column_default,'-') from information_schema.columns where table_name='retirement_settings' and column_name='balance_age' union all select conname from pg_constraint where conrelid='retirement_settings'::regclass and conname like '%balance_age%' order by 1"; dropdb --if-exists b8_rt12_schema; createdb b8_rt12_schema && psql -v ON_ERROR_STOP=1 -q -d b8_rt12_schema -f db/schema.sql >/dev/null; echo "schema=$?"; diff <(psql -d b8_rt12_schema -Atc "$Q") <(psql -d b8_rt12_throwaway -Atc "$Q"); echo "diff=$?"; psql -d b8_rt12_throwaway -Atc "$Q" \| wc -l; dropdb b8_rt12_schema` | `schema=0`, no diff output, `diff=0`, then `2` (one column, NOT NULL, default 88, and one named CHECK, agree between `db/schema.sql` and the migration) |
| 8 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8'); console.log(['-- Down Migration','DROP COLUMN','retirement_settings_balance_age_range','DEFAULT 88'].every(x=>s.includes(x)))" migrations/1795500000000_retirement_balance_age.sql; git diff --stat HEAD -- migrations/1795100000000_retirement_projection.sql migrations/1795200000000_retirement_drawdown.sql migrations/1795300000000_retirement_ssa_benefits.sql migrations/1795400000000_trip_place_visited_on.sql \| wc -l` | `true`, then `0` (the new file has a named constraint and a Down; the earlier migrations are untouched) |
| 9 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt12-int.txt \| grep -E "^ +Tests "; grep -oE "RT12-I[0-9]+" /tmp/rt12-int.txt \| sort -u \| wc -l; grep -oE "RT[0-9]+-I[0-9]+" /tmp/rt12-int.txt \| grep -v "^RT12-" \| sort -u \| wc -l)` | `Tests` line passed, no `failed`; RT12-I count at least `7`; the earlier-id count at least `N1` |
| 10 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts; echo "exit=$?")` | `exit=0`, no failed file. Tolerated only if also failing on clean HEAD with the T7 measurement pasted: the seven `travelYear.test.ts` failures (H-PL4-a), `travelPage.test.ts` TB-P7/TB-P10 (H-RT3-a), TB-P3 (H-TR1u-a) |
| 11 | `git diff -U0 HEAD -- apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts apps/web/app/api/v1/retirement/retirement.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| grep -vE "settings\)\.toEqual\|settings\)\.toStrictEqual\|headlines\)\.toHaveLength\|view\.headlines\.length\|grid-cols" \| wc -l` | `0` (no earlier `expect`, `it(` or `describe(` line is removed or edited, except answer-shape equality lines that gain `balanceAge`, the `headlines).toHaveLength(3 or 4)` assertions and the page-source grid-class assertion, whose counts change by design; list every edited line in GATES.md) |
| 12 | `git ls-files -mo --exclude-standard \| grep -vE '^(packages/contracts/retirement(\.test)?\.ts\|migrations/1795500000000_retirement_balance_age\.sql\|db/schema\.sql\|apps/web/lib/retirementStore\.ts\|apps/web/lib/retirementView\.ts\|apps/web/lib/retirementUi\.test\.ts\|apps/web/components/RetirementSettingsForm\.tsx\|apps/web/app/retirement/page\.tsx\|apps/web/app/api/v1/retirement/retirement\.test\.ts\|plan/)' \| wc -l` | `0` (no other file changes; `RetirementEditButton.tsx` needs no edit because the form receives `settings` whole) |
| 13 | `git diff --stat HEAD -- apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/domain/retirementDraws.baseline.fixture.json apps/web/components/charts/RetirementProjectionChart.tsx apps/web/app/api/v1/retirement/route.ts \| wc -l; (cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts 2>&1 \| grep -E "^ +Tests ")` | `0` (the projection, its tests and fixture, the chart and the route are byte-identical), then the `Tests` line equals the `N2` line recorded before the change (the projection output is unchanged) |
| 14 | `grep -c "balance_age" apps/web/lib/retirementStore.ts; grep -c "balanceAge" apps/web/lib/retirementStore.ts; grep -c "balanceAge" apps/web/components/RetirementSettingsForm.tsx; grep -c "Show balance at age" apps/web/components/RetirementSettingsForm.tsx; grep -c "lg:grid-cols-5" apps/web/app/retirement/page.tsx; grep -c "lg:grid-cols-4" apps/web/app/retirement/page.tsx` | at least `3` (SELECT, INSERT column list, UPDATE clause), at least `2` (read and write), at least `2` (prefill and PUT body), `1`, `1`, `1` (a stub that leaves the store, form or page alone fails every line) |
| 15 | `grep -nE "new Date\(\|Date\.now\(" apps/web/lib/retirementView.ts apps/web/lib/retirementStore.ts apps/web/app/retirement/page.tsx apps/web/components/RetirementSettingsForm.tsx \| wc -l; git diff -U0 HEAD -- apps/web/lib/retirementView.ts \| grep '^+' \| grep -cE "projectRetirement\("` | `0`, then `0` (no JS clock; the card does not run a second projection) |
| 16 | `git diff -U0 HEAD \| grep '^+' \| grep -v '^+++' \| grep -E '[$][0-9]{1,3}(,[0-9]{3})+\|[$][0-9]+\.[0-9]{2}' \| wc -l` | `0` (no currency-looking figure in any added line; SQL placeholders `$1` are not money shapes) |
| 17 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l; (cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")` | `0`, then `exit=0` |
| 18 | `npm run build; echo "exit=$?"` | `exit=0` |
| 19 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files` and `Tests` against the GATES.md baseline plus the new cases; tolerated failures as in #10 and `yearEndMoves.test.ts` on the 1st of a month, a `loyaltyRedemptions.test.ts` timestamp containing `22.22`, gift check H27/H-TR1w-a if still failing on clean HEAD, and source-scan timeouts under load (re-run once) |

### Worked examples (fabricated; today 2026-12-30; all amounts integer cents; birth 1966-12 gives `ageMonths` 720, age 60.0; growth 0, inflation 0 unless stated; birth 1960-01 gives 803)
Each is a named test below; its literals are asserted by acceptance #4. The view is built with `buildRetirementView`; "card" is the LAST element of `headlines`.

**B1: spend, balance still positive.** Retirement 60, withdrawal 60, other investments only: start 7,200,000, spend 3,600,000 (monthly 300,000), balance age 61 (`n = 12`). Reported balance at month 12 is 7,200,000 − 12 × 300,000 = **3,600,000**. Card: title `Balance at 61`, value `formatCents(3_600_000)`, sub `December 2027`. It equals the chart point at age 61 to the cent. Five headlines.

**B2: spend, ran out exactly at the balance age (equal counts).** Same data, balance age 62 (`n = 24`). Depletion `T = 7,200,000 / 300,000 = 24`, so `lasts.monthsAhead = 24 <= n`. Card: value `formatCents(0)`, sub `Ran out at age 62` (floor(744/12)). Not `December 2028`. Not a positive value. Wrong answers: the equal case read as "still positive" (a month sub, or a negative value); the sub age ceilinged to 63.

**B3: spend, ran out well before the balance age.** Same data, balance age 88. Card: value `formatCents(0)`, sub `Ran out at age 62`. The chart has no point at 88 (it ends at T); the card still shows. Wrong answers: the card missing, `—`, or the sub reading `Ran out at age 88`.

**B4: money lasts past 100.** Start 7,200,000, spend 0 (a real zero spend), ages 60 / 60, balance age 88 (`n = 336`). Card: value `formatCents(7_200_000)`, sub `December 2054`. Also balance age 100: value 7,200,000, sub `December 2066`. Neither is `Ran out`.

**B5: no spend, growth only, balance beyond the chart.** Start 7,200,000, annual spend null, growth 1200 bp, ages 60 / 65, balance age 88. The chart runs only to age 65, but the card shows the growth-only value at month `n = 336`, equal to `valueAfterMonths(7_200_000, 1200, 336)` and to an independent in-test compound iteration within 1 cent, and strictly above the start. Sub `December 2054`. Four headlines (no "Lasts" card). Wrong answers: `—` or the value at age 65; the start unchanged.

**B6: behind today.** Birth 1960-01 (`ageMonths` 803), retirement 60, withdrawal 60, start 7,200,000, balance age 65 (`n = 780 − 803 < 0`). Card: value `—`, sub `Age 65 is behind today`. Balance age 67 (`n = 1`): value positive, sub `January 2027` (birth month January, year 1960 + 67).

**B7: no balance.** Settings saved with no linked account, balance age 88 (and again with a linked account that has no reading): card value `—`, sub `No balance yet`; never `formatCents(0)`.

**B8: unknown drawdown.** A start near 9,000,000,000,000,000 cents at 2500 bp growth with a spend set (the RT9-P15 shape), balance age 88: card value `—`, sub `Too large to project exactly`. No throw.

**B9: default and equality.** The contract answer for a settings row stored with the default reads `balanceAge: 88`. Retirement age 88 with balance age 88 is accepted; retirement age 89 with balance age 88 is refused.

### Named test cases
Contract, `packages/contracts/retirement.test.ts`:
- RT12-C1 a request omitting `balanceAge` parses; the answer schema requires `balanceAge` (a missing key is refused) and refuses `null`.
- RT12-C2 `balanceAge` 17, 101, 88.5, `"88"`, `null` and `NaN` are each refused in the request and the answer; 18, 60, 88 and 100 are accepted (when not below the retirement age).
- RT12-C3 refinement: retirement age 70 with balance age 69 is refused with an issue on path `['balanceAge']` and message `balance age must not be before the retirement age`; 70 with 70 is accepted; retirement age 95 with `balanceAge` OMITTED (effective 88) is refused on `['balanceAge']`; the existing `retirementAge`-after-`withdrawalAge` refusal and message are unchanged.
- RT12-C4 `RETIREMENT_BALANCE_AGE_DEFAULT` is 88 and the other bound constants are unchanged.
- RT12-C5 every earlier RT1/RT2/RT9 request that omits `balanceAge` still parses unchanged.
- RT12-C6 the header comment names whole years, nominal and the default (source scan).

View, UI and page source, `apps/web/lib/retirementUi.test.ts` (accounts with subtype `'401k'` and `'brokerage'`; fabricated `zqrt12_` ids):
- RT12-U1 B1 in full: title, value, sub, five headlines, last element is the Balance card, indices 0 to 3 equal the same view built before the field existed (titles and values deep-equal), card value equals `points.find(p => p.age === 61).value × 100`. NEGATIVE: not 3,600,000 off by a month either way (n = 11 or 13).
- RT12-U2 B2 equal-to-depletion case: `Ran out at age 62`, value `formatCents(0)`. NEGATIVE: neither a month sub nor `—`.
- RT12-U3 B3: `Ran out at age 62` for balance age 88; the sub does not contain `88`.
- RT12-U4 B4 both ages; "past 100" never reads `Ran out`.
- RT12-U5 B5: growth-only value equals the independent reference within 1 cent and the helper's figure; four headlines; the value is not today's balance and not the value at age 65.
- RT12-U6 B6 both sides (`Age 65 is behind today` with `—`; age 67 positive with `January 2027`).
- RT12-U7 B7 both sub-cases `No balance yet`, value `—` (NEGATIVE: not `$0`); B8 `Too large to project exactly`.
- RT12-U8 a balance age equal to today's age (`n = 0`): value equals the "Today" card's value, sub names this month.
- RT12-U9 the chart-facing facts are unchanged: `markers`, `points`, `gap`, `split` and `domain` of B1, B2, B4 and B5 deep-equal the same view built with `balanceAge` 88 and with 100 (the age moves no marker and no point); `rateText` unchanged.
- RT12-U10 per-point and card consistency: for every whole age from 60 to 100 on a two-pool fixture (K 3,000,000, O 5,000,000, spend 2,400,000, ages 60 / 62, claim 62 with a typed benefit), the card at that balance age equals the chart point at that age to the cent where a point exists, and `formatCents(0)` with `Ran out at age A` where none exists.
- RT12-U11 existing four cards unchanged: for B1 and B5 the first four titles, values and subs equal the pre-change strings (`Today`, `At 60`, `Annual spending`, `Lasts until age` / `Lasts`), including the `Uncovered from age A to B` note on an RT8 gap case.
- RT12-U12 form values: `retirementFormValues(null)` prefills `balanceAge` `'88'`; a stored 95 prefills `'95'`; the form values' other keys unchanged.
- RT12-U13 form source: label `Show balance at age`, the caption sentence, `required`, the `FIELD` class (`text-base sm:text-sm`), the PUT body carries `balanceAge`, the field sits after "First withdrawal at age" and before "Growth per year", and it is in no `role="tabpanel"`. NEGATIVE: the PUT body never omits it.
- RT12-U14 form behaviour: `88`, `100` and a value equal to the typed retirement age are accepted; `87` against retirement age 88, `101`, `88.5`, `abc`, an empty field and `-1` each give exactly `Type the balance age as a whole number from the retirement age up to 100.` and send nothing (fetch not called).
- RT12-U15 page source: `lg:grid-cols-5` chosen for five headlines and `lg:grid-cols-4` for four, `grid-cols-2` below lg, no `col-span` on a card, `break-words` kept; the drawdown footnote and the no-spend footnote are byte-identical to before.
- RT12-U16 store source scan: the SELECT, the INSERT column list and the UPDATE clause name `balance_age`; no `?? 88` substitution in the store for a stored value (the default is applied only for an omitted request field).

Route, `app/api/v1/retirement/retirement.test.ts`, against the throwaway database:
- RT12-I1 a row inserted with only RT1 and RT2 columns reads back `balanceAge` 88 and parses the answer schema.
- RT12-I2 PUT with `balanceAge` 92 then GET: round trip exactly, one row.
- RT12-I3 a second PUT omitting `balanceAge` stores 88; the earlier 92 is not kept (negative control).
- RT12-I4 18 (with retirement age 18) and 100 are accepted and stored.
- RT12-I5 `balanceAge` 17, 101, 88.5, `"88"`, `null`, and 59 with retirement age 60 are each 400, the stored row is unchanged, and the refused value is not echoed in the answer text.
- RT12-I6 a PUT with retirement age 95 and `balanceAge` omitted is 400 and writes nothing (links and other settings unchanged, atomic as RT1-I12).
- RT12-I7 401 with no credential, 403 for a read-scope token on PUT, 200 for a read-scope GET (the earlier auth tests still hold with the new field).
- RT12-I8 a PUT that raises the retirement age above 88 without sending `balanceAge` is refused: the effective value (88) is judged, not the stored one.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | The card shows the chart's own figure | a figure recomputed differently (month off by one, today's dollars, rounded per step) | RT12-U1, RT12-U10 |
| 2 | Equal to depletion counts as ran out | balance age whose month equals depletion shown as positive or negative (B2) | RT12-U2 |
| 3 | A ran-out card is `$0` with `Ran out at age A`, A the floored depletion age | the balance age as A, a ceilinged age, `—`, a missing card (B3) | RT12-U3 |
| 4 | Unknown is `—`, never `$0` | no balance (B7), overflow (B8), passed age (B6) read as `formatCents(0)` | RT12-U6, RT12-U7 |
| 5 | The card never hides | card absent when N is after the chart's last point, or when there is no spend (B3, B5) | RT12-U3, RT12-U5 |
| 6 | No spend uses growth only beyond the chart | `—` or the age-65 value (B5) | RT12-U5 |
| 7 | A balance age below the retirement age is refused, not clamped | 59 against 60, in the contract, the route and the form | RT12-C3, RT12-I5, RT12-U14 |
| 8 | Bounds are 18 to 100 whole years, not null | 17, 101, 88.5, `"88"`, `null` | RT12-C2, RT12-I5, acceptance #6 |
| 9 | PUT replaces the whole form | omitted `balanceAge` keeping an old value | RT12-I3 |
| 10 | The effective value is what is judged | omitted `balanceAge` with a retirement age above 88 accepted | RT12-C3, RT12-I6, RT12-I8 |
| 11 | A refused body writes nothing and echoes nothing | partial write, refused value in the answer text | RT12-I5, RT12-I6 |
| 12 | Existing rows stay valid | an existing row with retirement age 95 left below it, or a row changed other than `balance_age` | acceptance #5 |
| 13 | The projection, chart and markers are untouched | any marker, point, band or domain moving with the balance age | acceptance #13, RT12-U9 |
| 14 | The four existing cards are untouched | title, value, sub or note changed | RT12-U11 |
| 15 | The form never omits the field and refuses bad text | a PUT without `balanceAge`; a value sent after a refusal | RT12-U13, RT12-U14 |
| 16 | Layout follows the count | `lg:grid-cols-3` or a fixed class for five cards | RT12-U15, acceptance #14 |
| 17 | No file outside scope changes; no route, projection or chart edit | any other file | acceptance #12, #13 |
| 18 | No real figure | a currency-looking number in an added line | acceptance #16 |

## Evidence required
- The printed view for B1, B2, B3, B4, B5, B6 and B7: card title, value, sub, headline count, and for B5 the independent reference's figure beside it. Pasted in GATES.md.
- The `Tests` and `Test Files` lines of acceptances #3, #9, #10 and #19 with before/after counts, and `N0`, `N1`, `N2`.
- The migration up/down/up log (acceptances #5 to #8) and the `db/schema.sql` diff result.
- The T7 measurement of known failures on clean HEAD, and the list of every earlier equality or count line edited (acceptance #11).
- Headless screenshots shrunk with `sips -Z 900`, against a scratch database with fabricated accounts only: desktop (about 1440 px wide, five cards on one row) and 390 px (cards two per row, the fifth alone on its row), the dialog with the new field (focus it at 390 px: computed font size 16 px under `pointer: coarse`), and the three card cases (normal, ran out, no balance). At 390 px `document.scrollWidth` equals `clientWidth` on the page and in the dialog. None may show a real balance.
- A short statement of the reference iteration for B5 (plain-double monthly compound, written independently of `valueAfterMonths`), its tolerance (1 cent) and the independence check.

## Failure modes to test
- Off by one: `n` computed from age in years rather than months, or from the retirement age; the card one month early or late (B1 3,600,000 vs the neighbouring months); `lasts.monthsAhead < n` instead of `<=` (B2).
- Sign and null: a negative or `-0` value shown at depletion; `$0` for an unknown; `—` for a real depletion; the balance age null in the answer or the form.
- Rounding: the value rebuilt from separately rounded pools or rounded again; a card differing from the chart's point by a cent.
- Empty and edge cases: no spend (chart ends at the withdrawal age, so no point at N); balance age 100 with a spend that lasts past 100; a balance age equal to today's age; a balance age before today with `n < 0`; retirement age 100 with balance age 100; an age-order failure view (`invalid`, no card).
- Default handling: the 88 default applied on READ instead of write; an omitted field keeping an old stored value; an existing row with retirement age above 88 breaking the answer schema after the migration; the backfill also touching other columns.
- Contract and store: the answer missing `balanceAge`; the store reading it but not writing it (the PUT silently keeps 88); a DB bound that differs from the zod bound; the refinement judging the stored instead of the effective value.
- Layout: five cards squeezed into `lg:grid-cols-4` (wrapping), the three-card class used for four, a card overflowing at 390 px, a long figure not breaking.
- Dialog: the field inside a tab panel, under 16 px on touch (iOS focus zoom), the dialog scrolling sideways, a refusal sentence differing from the fixed one, a PUT body that omits `balanceAge`, Save disabled by the new field.
- Chart leakage: a marker, a band, a tooltip line or a domain change caused by the balance age.
- Time and privacy: using the JS clock; a real figure in a test, comment, screenshot or commit message.

## Rollback
Revert the application commit first, so nothing reads or writes `balance_age`, then (only if the migration was deployed) `npm run migrate:down` once, which drops the `balance_age` column and its CHECK. The down is NOT lossless: it discards the saved balance age, which is re-enterable in seconds; no ledger row, account, valuation or other table is touched, so no CSV restore is needed. If a copy is wanted first, back up to a path outside the repository (BUILD.md §9.3), printing nothing: `\copy (SELECT balance_age FROM retirement_settings) TO '<a path outside the repo>/backup-retirement-balance-age.csv' CSV HEADER`. After the revert `/retirement` returns to RT11's page, with no Balance card.
