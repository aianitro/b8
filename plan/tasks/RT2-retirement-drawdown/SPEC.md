# RT2-retirement-drawdown — Retirement drawdown: annual spend and how long the money lasts
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-30, decisions D1-D4 in ITEM.md, treated as fixed). Builds on RT1 (`730cd19`).
**Status:** DRAFT
**Author:** spec-writer

## Goal
The `/retirement` page gains an optional yearly spend. The owner types it in today's dollars and also types a yearly inflation rate (default 3%). Starting at the retirement age, the projected balance is reduced by that spend, paid monthly and rising with inflation. Growth continues at the RT1 growth rate during retirement. With a spend set, the chart runs from today until the balance reaches zero, capped at age 100. It carries a "Runs out" marker at the depletion point, alongside the existing "Retire" and "401k withdrawals" markers. The headline gains a fourth figure: "Lasts until age N" (N in years and months) or "Lasts past 100". The page says the spend is in today's dollars and rises with inflation at X%. With the spend blank, the page behaves exactly as RT1 does today: three headlines, growth only, chart to the withdrawal age, RT1 wording. Both new settings are stored: the spend as integer cents (nullable), the inflation rate as whole basis points (default 300). Both are editable in the existing settings form. The projection stays one pure, tested function that takes "today" as an argument.

## Non-goals
- No taxes, Social Security, pensions, contributions, Monte Carlo, variable spend by age, or a separate spend start age (ITEM "Out of scope"). No input, column, label or hint for any of them.
- No second growth rate for the retirement phase. The RT1 `growthBp` applies throughout. There is no real-vs-nominal toggle or inflation-adjusted balance view. Balances stay nominal (future dollars).
- No change to the first-withdrawal age's meaning: it stays a chart marker and a headline. It never gates spending (D1).
- No stored derived value: no depletion age, no "lasts until" column, no per-point balance. Everything is derived on read from the settings, the readings and the database's date.
- No new reducer, no ledger or transaction read, no use of an account's running balance. The starting value comes from the RT1 store untouched. No change to which accounts are eligible.
- No edit to the RT1 migration (committed migrations are immutable). No new table, route or page. Changes go in the existing `GET`/`PUT /api/v1/retirement` handler, the existing page, form, store and view.
- No DELETE or "clear spend" route. Clearing is a PUT with a null or omitted spend.
- No new dependency, no outbound call, no push or alert, no change to the sidebar, the gift-surface registry or `gifts-surface-check.mjs`. The page and route keep their numeric-only classification.
- No change to `RETIREMENT_DEFAULTS` (see CONTRACT.md). No weakening of any RT1 assertion beyond the three named in acceptance #17.
- No rounding of each month's withdrawal to whole cents (see Conventions). No "success probability", range or scenario band.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1795200000000_retirement_drawdown.sql` (new) | two columns on `retirement_settings`: nullable `annual_spend_cents`, `inflation_bp` NOT NULL with a backfill default of 300; two CHECKs | additive |
| `db/schema.sql` | mirrors the two columns and CHECKs | additive |
| `packages/contracts/retirement.ts` | request: two OPTIONAL fields. Response `settings`: two required fields. New constants and two pure helpers (dollars text to cents, cents to dollars text). `RETIREMENT_DEFAULTS` untouched | additive |

Details are in CONTRACT.md. No other shared type, route or table changes.

## Conventions this task must honor

**Sign and units.**
- The annual spend is a positive magnitude in integer cents, in today's dollars. It is stored in `retirement_settings.annual_spend_cents` as an INTEGER of 1 to 1,000,000,000, or NULL.
- A withdrawal reduces the balance. Nothing is stored negative, and no balance is ever displayed below zero.
- The rate is whole basis points (300 = 3.00%), never a float. It is typed as a percent and parsed by the existing exact `percentToBasisPoints`.
- The spend is typed as dollars text and parsed by an exact decimal parse. `parseFloat` and `* 100` are forbidden for it. "1234.5" is 123450 cents.
- Landscape and the exclusion flags (`hidden`, `exclude_from_budget`) do not apply. The task reads no transaction (as RT1).

**The model, fully stated.** `t` is whole calendar months from today (`t = 0` is this month). `ageMonths` and all month arithmetic are exactly as in RT1: year and month only, the day is ignored.
- `g = (1 + growthBp/10000)^(1/12)` and `q = (1 + inflationBp/10000)^(1/12)`. Twelve months is exactly one annual step, as in RT1.
- **Cadence: monthly.** The spend due at instant `t` is `W(t) = (annualSpendCents / 12) × q^t`. It is not rounded to a whole cent per month. `annualSpendCents/12` may be a fraction of a cent, and no rounding happens before the reported point.
- **Inflation step: monthly-equivalent from today.** `q^t` counts months from TODAY, not from the retirement date and not at birthdays. So the spend due in the first retirement month is already `annualSpend/12 × (1+i)^(R/12)`, the translation of today's dollars to the retirement date (D2). Exactly 12 months from today the spend is exactly `(1+i)` times today's. There is no step at birthdays or anniversaries.
- **First withdrawal instant.** `F = max(0, 12 × retirementAge − ageMonths)`. Spending starts at the retirement age (D1). **If the retirement age is already passed, `F = 0`:** the household is treated as already retired, spending starts this month from today's balance, and the inflation count still starts at today.
- **Order within a month: withdraw at the START of the month, then grow.** Let `B(t)` be the balance at instant `t`, before that instant's withdrawal. `B(0) = start`, and `B(t+1) = (B(t) − [t ≥ F] × W(t)) × g`. For `t ≤ F` there is no withdrawal, so `B(t) = start × g^t`. That equals the RT1 value at the same month, so the "Retire" headline is unchanged by a spend. Growth-before-withdrawal ordering is wrong, not an alternative (see negative controls).
- **Reported value: one rounding.** The value shown for instant `t` is `B(t)` rounded once, half away from zero, and clamped at 0. Nothing is rounded before that point. The recursion carries the unrounded real value.
- **Depletion instant `T`:** the smallest `t ≥ F` whose reported (once-rounded) `B(t)` is ≤ 0. The decision uses the rounded value, so float dust (a balance of 1e-9 that should be exactly 0) cannot move it. For every `t < T` the reported value is ≥ 1 cent.
- **Depletion age precision: whole months.** The age at depletion is `(ageMonths + T) / 12`, shown as "N years M months" using the RT1 `ageText` ("62 years", "62 years 6 months"). The calendar month is today's year-month plus `T`.
- **Cap.** `C = max(0, 12 × RETIREMENT_MAX_AGE − ageMonths)`, with `RETIREMENT_MAX_AGE = 100` from the contract, not a second literal. The end instant is `E = min(T, C)`. If `T ≤ C` the result is "lasts until age (ageMonths+T)/12". This includes `T = C`: depletion exactly at age 100 reads "Lasts until age 100 years". If `T > C` the result is "lasts past 100". If today's age is already 100 or more, `C = 0`, and a positive start therefore reads "Lasts past 100".
- **Chart series.** Points: today's point, then every whole age strictly after today up to `E`, then (only when `E` is not itself a whole-age instant) one final point at `E` with age `(ageMonths + E)/12`. Values are the reported values. At `T` the value is 0 (never negative). The axis domain is today's age to `E/12`. Nothing is drawn past `E`, and the withdrawal age no longer sets the domain. A marker is drawn only if its age lies inside the domain and its milestone is not `passed`.
- **Milestones with a spend.** "At retirement age" is the RT1 value (unchanged), or "Reached" if passed. "At withdrawal age" is the drawdown balance `B(n)` for `n` months ahead when `n < T`, and **0 when `n ≥ T`** (the money is gone; a real zero, not "—", with a sub-line containing "runs out"). Reached stays "Reached".
- **Start = 0 with a spend:** `T = F` (nothing to spend: lasts until the spending-start age). All values 0, a real zero, not null.
- **Start = null with a spend:** nothing is projected, as in RT1. No points. The fourth headline shows "—". No throw. This differs from the start = 0 result.
- **Overflow:** a start/growth combination whose unrounded `B(t)` exceeds `Number.MAX_SAFE_INTEGER` at any instant up to `E` makes the whole drawdown result unknown, never a precision-damaged integer. The fourth headline is "—", and RT1's per-point null rule is unchanged.
- **Spend 0 vs null.** Null (blank) means no drawdown (D4). **0 is refused**, by the contract (400) and by the form with a sentence. It is never silently turned into null. A stored row never holds 0. (Open question Q1.)
- **Existing row, no spend.** After the migration an existing row has `annual_spend_cents NULL` and `inflation_bp 300`. The page renders byte-for-byte as RT1 would for it.
- **PUT replaces the whole form.** An omitted `annualSpendCents` is stored as null. An omitted `inflationBp` is stored as 300. Omission never keeps the previously stored value. (Q2.)
- **Inflation with no spend** has no effect on anything displayed or projected. Changing `inflationBp` with a null spend leaves the view identical.

**Copy.**
- With a spend set, a line on the page states: the spend amount, "in today's dollars", and that it rises with inflation at the stored rate (e.g. "3%"), formatted as RT1's `formatRate`.
- The RT1 footnote contains "not adjusted for inflation", "no contributions" and "no withdrawals". With a spend set, the note must NOT say "no withdrawals". It says that balances are in future dollars, that the yearly spend (in today's dollars, rising with inflation) is withdrawn monthly from the retirement age, and that there are no contributions.
- With a null spend, the note and the subtitle are RT1's exact text.
- The RT1 notice "so only today's value is shown" must not appear when a spend is set, because the chart then runs on.
- Display strings: the fourth headline's title and value concatenated (space-joined) are exactly `Lasts until age 62 years 6 months` (the age part from `ageText`) or `Lasts past 100`. The sub-line is the calendar month ("June 2029") for "until", and a sentence containing "above zero at age 100" for "past".
- Every field in the form is `text-base sm:text-sm`. No sideways scroll at 390 px. Copy and fixtures use fabricated figures only.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | Highest migration before the task is the RT1 one | **yes** | n/a | `ls migrations \| sort \| tail -1` prints `1795100000000_retirement_projection.sql` | filled at G0 |
| T3 | node-pg-migrate runs a down step on a throwaway DB | **yes** | `npx node-pg-migrate` | `dropdb --if-exists b8_rt2_probe; createdb b8_rt2_probe && DATABASE_URL=postgresql://localhost/b8_rt2_probe npx node-pg-migrate up -m migrations >/dev/null; DATABASE_URL=postgresql://localhost/b8_rt2_probe npx node-pg-migrate down -m migrations >/dev/null; echo "exit=$?"; psql -d b8_rt2_probe -Atc "select name from pgmigrations order by id desc limit 1"; dropdb b8_rt2_probe` prints `exit=0` then the second-newest migration name (a one-step down) | filled at G0 |
| T4 | RT1's four test files exist and pass; no RT2 ids exist yet | **yes** | n/a | `grep -c "RT2-" apps/web/lib/domain/retirementProjection.test.ts packages/contracts/retirement.test.ts apps/web/lib/retirementUi.test.ts apps/web/app/api/v1/retirement/retirement.test.ts` prints four `:0` lines | filled at G0 |
| T5 | Integration config accepts a database named `b8_rt2_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | after the new migration only: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt2_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts; echo "exit=$?")` prints `exit=0` | filled at G0 |
| T6 | Network access, a live Plaid call, a wall clock | **NO** | no command may need any | n/a | n/a |

## Acceptance commands
`U=postgresql://localhost/b8_rt2_throwaway`. The implementer EXTENDS the four existing RT1 test files (cases RT2-C1.., RT2-P1.., RT2-U1.., RT2-I1..). Test titles begin with their case id. All data is fabricated. The pure function's result shape is the implementer's. The domain test file header must map each fact named below ("lasts", "end instant", points, milestones) to its field.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 3 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts ../../packages/contracts/retirement.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt2-unit.txt \| grep -E "^ +Tests "; grep -oE "RT2-[CPU][0-9]+" /tmp/rt2-unit.txt \| sort -u \| wc -l; grep -oE "RT1-[CPU][0-9]+" /tmp/rt2-unit.txt \| sort -u \| wc -l)` | `Tests` line shows `passed` and no `failed`; RT2 id count at least `34`; RT1 id count at least `40` (RT1 still runs) |
| 4 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts --reporter=verbose 2>&1 \| grep -E "RT2-P(1\|2\|3\|4\|5\|6\|7\|8\|9\|10\|11\|12\|13\|14\|15\|16) ")` | one passing line for each of RT2-P1 to RT2-P16 |
| 5 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/_/g,''); const need=['6000000','3600000','2900000','1700000','500000','224000','112000','48000001','1350000','38970']; const miss=need.filter(n=>!s.includes(n)); console.log(miss.length?'MISSING '+miss.join(','):'all-present'); process.exit(miss.length?1:0)" apps/web/lib/domain/retirementProjection.test.ts` | prints `all-present`, exit 0 (the hand-checked literals of E1-E7 are in the test file, so a test that computes its own expectations from the implementation cannot stand in) |
| 6 | `dropdb --if-exists b8_rt2_throwaway; createdb b8_rt2_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"; DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down1=$?"; psql -d b8_rt2_throwaway -Atc "select name from pgmigrations order by id desc limit 1"; psql -d b8_rt2_throwaway -Atc "insert into retirement_settings (singleton,birth_year,birth_month,retirement_age,withdrawal_age,growth_bp) values (true,1966,12,60,65,700)"; DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up2=$?"; psql -d b8_rt2_throwaway -Atc "select annual_spend_cents is null, inflation_bp from retirement_settings"; psql -d b8_rt2_throwaway -Atc "select count(*) from information_schema.tables where table_name like 'retirement%'"` | `up=0`, `down1=0`, `1795100000000_retirement_projection` (the step down removed only RT2's migration), `INSERT 0 1` (a settings row that pre-dates the columns), `up2=0`, `t\|300` (the existing row backfills to no spend, 3%), `2` |
| 7 | `for s in 0 -1 1000000001; do psql -d b8_rt2_throwaway -Atc "update retirement_settings set annual_spend_cents=$s" 2>&1 \| grep -c "retirement_settings_annual_spend_range"; done; for s in 1 1000000000 null; do psql -d b8_rt2_throwaway -Atc "update retirement_settings set annual_spend_cents=$s"; done` | `1`, `1`, `1` (each bad value names the CHECK), then `UPDATE 1` three times |
| 8 | `for s in -1 2501; do psql -d b8_rt2_throwaway -Atc "update retirement_settings set inflation_bp=$s" 2>&1 \| grep -c "retirement_settings_inflation_bp_range"; done; for s in 0 2500 300; do psql -d b8_rt2_throwaway -Atc "update retirement_settings set inflation_bp=$s"; done; psql -d b8_rt2_throwaway -Atc "update retirement_settings set inflation_bp=null" 2>&1 \| grep -c "not-null constraint"` | `1`, `1`, then `UPDATE 1` three times, then `1` |
| 9 | `Q="select column_name\|\|':'\|\|is_nullable\|\|':'\|\|coalesce(column_default,'-') from information_schema.columns where table_name='retirement_settings' and column_name in ('annual_spend_cents','inflation_bp') union all select conname from pg_constraint where conrelid='retirement_settings'::regclass order by 1"; dropdb --if-exists b8_rt2_schema; createdb b8_rt2_schema && psql -v ON_ERROR_STOP=1 -q -d b8_rt2_schema -f db/schema.sql >/dev/null; echo "schema=$?"; diff <(psql -d b8_rt2_schema -Atc "$Q") <(psql -d b8_rt2_throwaway -Atc "$Q"); echo "diff=$?"; dropdb b8_rt2_schema` | `schema=0`, no diff output, `diff=0` (`db/schema.sql` and the migration agree on both columns, their nullability, defaults and every constraint name) |
| 10 | `DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"; psql -d b8_rt2_throwaway -Atc "select count(*) from information_schema.columns where table_name='retirement_settings' and column_name in ('annual_spend_cents','inflation_bp')"; DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up3=$?"; psql -d b8_rt2_throwaway -Atc "select count(*) from information_schema.columns where table_name='retirement_settings' and column_name in ('annual_spend_cents','inflation_bp')"` | `down=0`, `0`, `up3=0`, `2` |
| 11 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8'); console.log(['retirement_settings_annual_spend_range','retirement_settings_inflation_bp_range','-- Down Migration','DROP COLUMN'].every(x=>s.includes(x)))" migrations/1795200000000_retirement_drawdown.sql; git diff --stat HEAD -- migrations/1795100000000_retirement_projection.sql \| wc -l` | `true`, then `0` (new file has the named constraints and a Down; the RT1 migration is untouched) |
| 12 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt2-int.txt \| grep -E "^ +Tests "; grep -oE "RT2-I[0-9]+" /tmp/rt2-int.txt \| sort -u \| wc -l; grep -oE "RT1-I[0-9]+" /tmp/rt2-int.txt \| sort -u \| wc -l)` | `Tests` line shows `passed`, no `failed`; RT2 id count at least `10`; RT1 id count at least `14` |
| 13 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts; echo "exit=$?")` | `exit=0`, no failed file. Known pre-existing, record and nothing else: the seven `travelYear.test.ts` failures (H-PL4-a) |
| 14 | `git diff -U0 HEAD -- apps/web/lib/domain/retirementProjection.test.ts packages/contracts/retirement.test.ts apps/web/lib/retirementUi.test.ts apps/web/app/api/v1/retirement/retirement.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| grep -vE "ReferenceLine\|settings\)\.toEqual" \| wc -l` | `0` (no RT1 `expect`, `it(` or `describe(` line is removed or edited except the RT1-U1 `ReferenceLine` count and the two RT1-I2 `settings).toEqual` lines; fixtures gaining the two new fields are not `expect` lines) |
| 15 | `grep -cF "export const RETIREMENT_DEFAULTS = { retirementAge: 60, withdrawalAge: 65, growthBp: 700 } as const;" packages/contracts/retirement.ts` | `1` (the RT1 defaults object is byte-identical; the inflation default is a separate constant) |
| 16 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?"); git diff --stat HEAD -- apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs apps/web/components/Sidebar.tsx \| wc -l` | `exit=0`, then `0` (no registry, check-script or sidebar edit) |
| 17 | `grep -nE "new Date\(\|Date\.now\(" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/lib/retirementStore.ts apps/web/app/retirement/page.tsx apps/web/components/RetirementSettingsForm.tsx \| wc -l` | `0` |
| 18 | `grep -rnE "DISTINCT ON\|ORDER BY +valued_at\|beginning_balance\|parseFloat" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/lib/retirementStore.ts apps/web/components/RetirementSettingsForm.tsx packages/contracts/retirement.ts \| wc -l` | `0` (no second reducer, no ledger balance, no float parse of the typed spend) |
| 19 | `git ls-files -mo --exclude-standard \| grep -vE "\.(png\|ico\|svg)$\|^plan/" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in a changed or new tracked file) |
| 20 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 21 | `npm run build; echo "exit=$?"` | `exit=0` |
| 22 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files`/`Tests` against the GATES.md baseline plus the new cases. Known pre-existing: `yearEndMoves.test.ts` fails on the 1st of a month; `loyaltyRedemptions.test.ts` can trip on a log timestamp containing `22.22` |

### Worked examples (fabricated; today = 2026-12-30; all amounts integer cents)
Each is a named test below and its literals are asserted by acceptance #5. `ageMonths` is the RT1 value. "Reported" means once-rounded and clamped at 0.

**E1: exact, retired now.** Birth 1966-12, ages 60/65, growth 0, inflation 0, start 6,000,000, spend 2,400,000 a year. `ageMonths` 720, `F = 0`, `W = 200,000` a month. `B(t) = 6,000,000 − 200,000 t`: `B(12) = 3,600,000`, `B(24) = 1,200,000`, `B(30) = 0`. So `T = 30`, `C = 480`, `E = 30`: "Lasts until age 62 years 6 months", sub "June 2029". Points, exactly four: today (age 60, 6,000,000), age 61 (December 2027, 3,600,000), age 62 (December 2028, 1,200,000), end (age 62.5, 0). "At 60" is "now": 6,000,000. "At 65" (n = 60 ≥ T) is 0 with a "runs out" sub. Markers: Retire on today's x (60) and Runs out at 62.5. No "401k withdrawals" marker (65 is outside the domain 60 to 62.5).

**E2: the cap, exact on both sides.** Same birth and ages, growth 0, inflation 0, spend 1,200,000 (`W = 100,000`), `C = 480`.
- Start 48,000,000: `B(480) = 0`, `T = 480 = C`, so "Lasts until age 100 years". The last of 41 points is age 100 with value 0, and there is no extra end point.
- Start 48,000,001: `B(480) = 1`, `T > C`, so "Lasts past 100". 41 points, the last is age 100 with value 1. No "Runs out" marker, and the "401k withdrawals" marker at 65 is drawn.

**E3: spending starts in the future, inflation translated exactly.** Birth 1967-12, ages 60/65, growth 0, inflation 1200 bp (12%), start 224,000, spend 1,200,000 (today's `W0 = 100,000`). `ageMonths` 708, `F = 12`. For `t ≤ 12` the balance is 224,000 (the RT1 value; the value at 12 is before the first withdrawal). The first withdrawal is `W(12) = 100,000 × 1.12 = 112,000` exactly (twelve months of inflation). `B(13) = 112,000`. `W(13) = 100,000 × 1.12^(13/12) ≈ 113,062.7`, so `B(14) ≈ −1,062.7`, which reports ≤ 0. `T = 14`: "Lasts until age 60 years 2 months", sub "February 2028". Points: today (age 59, 224,000), age 60 (224,000), end (age 722/12, 0). Not 124,000 at `t = 13` (spend untranslated), and not 100,000 withdrawn first.

**E4: growth 700 bp, inflation 0, order of growth and withdrawal.** Birth 1966-12, ages 60/65, start 1,200,000, spend 1,200,000 (`W = 100,000`, retired now), `g ≈ 1.005654145`. Hand check: `B(t) = K − g^t (K − start)` with `K = W g/(g−1) ≈ 17,786,140`. So `B(12) = 1.07 × start − 0.07 K ≈ 38,970` (tolerance ±5 cents in this hand arithmetic), and `B(13) ≈ −61,400`, so `T = 13`: "Lasts until age 61 years 1 month", sub "January 2028". Points: today (60, 1,200,000), age 61 (≈ 38,970), end (age 733/12, 0). Negative controls: the zero-growth answer would be `T = 12`; growth-then-withdraw ordering would give `B(12) ≈ 45,970`, which is outside ±1,000 of the correct value.

**E5: inflation 1200 bp, growth 0.** Birth 1966-12, ages 60/65, start 1,350,000, spend 1,200,000, retired now. `B(12) = 1,350,000 − 100,000 × Σ_{k=0..11} q^k ≈ 1,350,000 − 1,264,650 ≈ 85,350` (±30). `B(13) ≈ −26,670`. `T = 13`. The no-inflation answer would be `T = 14` (`B(13) = 50,000`, `B(14) = −50,000`).

**E6: spend not a multiple of 12, no per-month rounding.** Growth 0, inflation 0, retired now, start 1,000,000, spend 1,000,000 (`W = 83,333.33…` unrounded). `B(12) = 1,000,000 − 12 × 83,333.33… = 0` up to float dust, which reports 0, so `T = 12`. Rounding each month's withdrawal to 83,333 would leave `B(12) = 4` and give `T = 13`.

**E7: retirement age already passed.** Birth 1960-01, ages 60/65, growth 0, inflation 0, start 3,000,000, spend 1,200,000. `ageMonths` 803, so the retirement milestone (n = −83) and the withdrawal milestone (n = −23) are both `passed` ("Reached", no marker). `F = 0`, `W = 100,000`. `B(1) = 2,900,000`, `B(13) = 1,700,000`, `B(25) = 500,000`, `B(30) = 0`, so `T = 30`: "Lasts until age 69 years 5 months", sub "June 2029". Exactly five points: today (age 803/12), 67 (January 2027, 2,900,000), 68 (1,700,000), 69 (500,000), end (age 833/12, 0). The notice "only today's value is shown" is absent.

**E8: start 0 with a spend.** Birth 1967-12 (`F = 12`), ages 60/65, growth 0, inflation 0, start 0, spend 1,200,000. `T = F = 12`. Points: today (59, 0), age 60 (0), no extra end point. "Lasts until age 60 years". The values are real zeros, not null. With retired-now (birth 1966-12, `F = 0`): `T = 0`, one point (today, 0), "Lasts until age 60 years".

### Named test cases
Domain, `retirementProjection.test.ts` (today and all dates literal):
- RT2-P1 E1 in full: `T = 30`, the four points exactly, milestones, end instant 30, markers inputs (domain end 62.5).
- RT2-P2 E2 both sides, including 41 points, "until age 100" vs "past 100", and the 48,000,001 case ending at value 1.
- RT2-P3 E3 timing and translation: value at `t = 12` equals the RT1 growth-only value; `B(13) = 112,000`; NEGATIVE: not 124,000, not 100,000 withdrawn first; `T = 14`.
- RT2-P4 E4: `B(12)` within ±5 of 38,970 and `T = 13`. NEGATIVE: not within 1,000 of 45,970; `T` is not 12.
- RT2-P5 E5: `T = 13`, `B(12)` within ±30 of 85,350. NEGATIVE: `T` is not 14.
- RT2-P6 E6: `T = 12`. NEGATIVE: `T` is not 13 (no per-month rounding).
- RT2-P7 E7: passed retirement with a spend, five points, `T = 30`, both milestones passed.
- RT2-P8 spend null, and inflation irrelevant: with `annualSpendCents: null` and any `inflationBp` (0, 300, 2500) the result is deep-equal to the RT1 result for the RT1 base inputs (same points, milestones, 19-point count), and there is no "lasts" fact. NEGATIVE: with a spend set and spending in the future, every point and the retirement milestone for `t < F` equals the RT1 value at the same month.
- RT2-P9 first-withdrawal age does not gate spending: with retirement 60 and withdrawal 65 and a spend, the balance at age 61 is already reduced, and moving the withdrawal age from 65 to 70 changes no value or `T` (only the marker and the "At W" milestone).
- RT2-P10 start 0 (E8, both variants) and start null (no points, "lasts" unknown, no throw); an assertion that start 0 and start null results differ.
- RT2-P11 never below zero: for twelve fixed parameter sets (including E1-E7), every reported value is ≥ 0, strictly increasing age, last point age is `E/12`, and every value before `T` is ≥ 1.
- RT2-P12 reference check: an independent in-test iteration of the recursion (doubles, no closed form) matches the implementation to within 1 cent at every point for six fixed parameter sets, including a long horizon (start 50,000,000, spend 4,000,000, 700 bp, 300 bp, ages 60/65, birth 1966-12), and `T` is identical. The test also asserts the reported value at `T − 1` is ≥ 1 and at `T` is 0.
- RT2-P13 milestone after depletion: E1 "At 65" is a real 0 with `status` `future`, not null, not negative; a milestone with `n < T` is the drawdown balance and is NOT equal to the RT1 growth-only value when retirement is before it.
- RT2-P14 cap when already past 100: birth 1900-01 today 2026-12-30, start positive, spend set: "past 100" (`C = 0`), one point. NEGATIVE: not a negative or throwing end instant.
- RT2-P15 failure results unchanged with a spend: age-order, invalid-birth and invalid-today are refused exactly as RT1 refuses them.
- RT2-P16 overflow with a spend: a start near 9,000,000,000,000,000 at 2500 bp gives the unknown result (no wrong integer), not a depletion age.

Contracts, `retirement.test.ts` (RT2-C):
- C1 request accepts spend null, spend absent, 1 and 1,000,000,000; inflation absent, 0, 300, 2500; and every RT1 body (without the new fields) is still accepted.
- C2 NEGATIVE: spend 0, -1, 1.5, 1,000,000,001 and the string "100" are refused.
- C3 NEGATIVE: inflation -1, 2501, 2.5 are refused. An unknown key is still refused (strict).
- C4 the response's `settings` requires both new fields; a settings object without them is refused; spend null with inflation 300 is accepted.
- C5 `RETIREMENT_DEFAULTS` equals exactly `{ retirementAge: 60, withdrawalAge: 65, growthBp: 700 }`; the inflation default constant is 300; the spend maximum constant is 1,000,000,000; the inflation maximum equals the growth maximum, 2500.
- C6 dollars text to cents: "1234.5" is 123450, "1234.50" is 123450, "1200000" is 120000000, "0.01" is 1, "10000000" is 1,000,000,000.
- C7 NEGATIVE: "", "0", "0.00", "-5", "1,200", "$5", "12.345", "1e3", " 5", "5.", ".5", "abc", "10000000.01" and a non-string are refused, never rounded or coerced.
- C8 cents to dollars text: 123450 is "1234.50", 120000000 is "1200000", 1 is "0.01", 100 is "1"; and parsing the text of each of 40 fixed cents values returns that value.

Page and form, `retirementUi.test.ts` (RT2-U):
- U1 form fields: spend and inflation inputs exist, each carries `text-base sm:text-sm`; the spend input is not `required`; the settings dialog and the empty-state form each have at least nine fields; the empty-state inflation is prefilled "3" and the spend blank; an existing spend of 123450 prefills "1234.50"; null prefills blank.
- U2 view, E1: four headlines; the fourth's title and value joined read `Lasts until age 62 years 6 months`, sub "June 2029"; the first three are the RT1 slots.
- U3 view, E2 both sides: `Lasts until age 100 years` and `Lasts past 100`.
- U4 spend null: exactly three headlines, equal to RT1's (RT1-U11 unmodified), and the note and subtitle equal RT1's text. NEGATIVE: with a spend set the note does not contain "no withdrawals" and does contain "today's dollars"; with a spend null it still contains "no withdrawals".
- U5 chart data, E1: points' ages `[60, 61, 62, 62.5]` and values in dollars `[60000, 36000, 12000, 0]`; domain `[60, 62.5]`; markers are exactly Retire at 60 and "Runs out" at 62.5 (no "401k withdrawals").
- U6 chart data, E2 past 100: domain `[60, 100]`; markers are Retire and "401k withdrawals" and NO "Runs out".
- U7 E7: no "only today's value is shown" notice; five points; no Retire and no withdrawal marker; a "Runs out" marker at 833/12; both milestone headlines read "Reached".
- U8 the spend line: with a spend of 4,800,000 at 300 bp the page's spend text contains the formatted amount (via `formatCents`), "today's dollars" and "3%"; with spend null it does not appear. "At 65" after depletion has value of `formatCents(0)` and a sub containing "runs out".
- U9 null start with a spend: all four headline values "—" and no points (RT1-U4 spirit); start 0 with a spend shows a zero figure, not "—".
- U10 source scans: the chart source still contains `ResponsiveContainer ... height={260}`, `CartesianGrid`, font size 12, the labels "Retire" and "401k withdrawals", the new label "Runs out", and no `fetch(`; the form source contains `dollarsToCents`, `annualSpendCents`, `inflationBp` and no `parseFloat` or `* 100`; the page and form source contain no `new Date(`.

Integration, `retirement.test.ts` (RT2-I; real handler, store, scratch Postgres; fabricated `ZQRT2` accounts):
- I1 a settings row inserted by SQL with only the RT1 columns reads back via GET with `annualSpendCents: null`, `inflationBp: 300`, and the response parses `RetirementSettingsResponseSchema`.
- I2 PUT with spend 4,800,000 and inflation 250 round-trips through GET; the stored column equals 4800000 exactly; a second PUT with spend null then reads null and the DB column is NULL, still one row.
- I3 NEGATIVE, replacement semantics: with a spend stored, a PUT that omits both new fields stores spend NULL and inflation 300 (the earlier spend is not kept).
- I4 NEGATIVE, validation: spend 0, -1, 1.5, 1,000,000,001, the string "5", and inflation -1, 2501, 2.5 are each 400; the previously stored row is unchanged.
- I5 NEGATIVE, a refusal echoes nothing: a refused body with spend 1,000,000,777 does not contain "1000000777" or "777" in its answer text.
- I6 atomic: a PUT with a valid spend but an ineligible account is refused (the fixed RT1 sentence), and the stored spend, inflation and links are unchanged.
- I7 PUT with the maximum values (spend 1,000,000,000, inflation 2500) round-trips exactly.
- I8 401 with no credential, 403 for a read-scope token on PUT with a spend, 200 for a read-scope GET that includes both fields.
- I9 the database is the backstop: a direct `UPDATE ... SET annual_spend_cents = 0` through the pool raises a check violation; so does `inflation_bp = 2501`.
- I10 the RT1 behaviours still hold with the new fields present: the account list contains only eligible investment accounts, and the start value is the latest reading (RT1-I3, I10 run unmodified in the same file).

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Withdraw at the start of the month, then grow | growth-first ordering gives about 45,970 at month 12 in E4 instead of about 38,970 | RT2-P4 |
| 2 | Growth keeps compounding during retirement | zero-growth answer `T = 12` for E4 | RT2-P4 |
| 3 | Inflation translates today's dollars to the retirement date | untranslated first withdrawal of 100,000 (balance 124,000 at month 13) in E3 | RT2-P3 |
| 4 | No withdrawal before the retirement age | any value or milestone for `t < F` differing from the RT1 growth-only value | RT2-P8 |
| 5 | Spending starts at the retirement age, never at the first-withdrawal age | moving the withdrawal age changes a value or `T` | RT2-P9 |
| 6 | One rounding, no per-month rounding of the spend | rounded 83,333 a month gives `T = 13` in E6 | RT2-P6 |
| 7 | Depletion judged on the once-rounded balance | float dust at the E6 boundary moving `T` | RT2-P6, RT2-P12 |
| 8 | Inflation counts from today | inflation counted from the retirement date makes E3's first withdrawal 100,000 | RT2-P3 |
| 9 | Retirement age passed means spending starts now | spend skipped or deferred in E7 | RT2-P7 |
| 10 | Cap at 100 is exact at the boundary | 48,000,001 reading "until"; 48,000,000 reading "past" | RT2-P2, RT2-U3 |
| 11 | Balance never drawn below zero | any point value < 0 | RT2-P11, RT2-U5 |
| 12 | A milestone after depletion is a real zero | null or negative value for "At 65" in E1 | RT2-P13, RT2-U8 |
| 13 | Null spend is exactly RT1 | extra headline, changed note or changed points | RT2-P8, RT2-U4, RT1 tests unmodified (#14) |
| 14 | Inflation does nothing without a spend | a view that differs when only `inflationBp` changes | RT2-P8 |
| 15 | Start 0 and start null differ | both giving the same result | RT2-P10, RT2-U9 |
| 16 | Spend 0 and out-of-range values are refused, never coerced to null | 0, -1, 1.5, 1,000,000,001, "100" (string) | RT2-C2, RT2-I4, acceptance #7 |
| 17 | Spend text parses exactly | "1,200", "$5", "12.345", "1e3", "0" | RT2-C7 |
| 18 | PUT replaces; omitted fields are not retained | previous spend still stored after an omitting PUT | RT2-I3 |
| 19 | Inflation range 0 to 2500 and NOT NULL at the database | 2501, -1, null | RT2-C3, RT2-I4, acceptance #8 |
| 20 | Existing row backfills to no spend, 3% | spend not NULL or inflation not 300 after the migration | acceptance #6 |
| 21 | A refused body echoes nothing | the offending number in the answer | RT2-I5 |
| 22 | The RT1 defaults object is not extended | a fourth key in `RETIREMENT_DEFAULTS` | RT2-C5, acceptance #15 |
| 23 | With a spend, the note never claims "no withdrawals" and the "only today's value" notice is absent | either sentence on screen | RT2-U4, RT2-U7 |
| 24 | No RT1 assertion weakened | a removed or edited RT1 `expect` beyond the three named | acceptance #14 |
| 25 | No float money, no JS clock, no second reducer, no real figure | `parseFloat`, `new Date(`, `DISTINCT ON`, a dollar-digit figure | acceptance #17, #18, #19 |

## Evidence required
- The printed output of the pure function for E1, E3, E4, E5 and E7 (reported points, `T`, the "lasts" text), pasted in GATES.md. For E4 and E5 also the independent reference's figures beside it.
- `Tests` and `Test Files` lines of acceptance #3, #12, #13 and #22, each with its before/after count.
- The migration logs of acceptance #6, #9 and #10, and the outputs of #7 and #8.
- The output of acceptance #14 (should be empty or only named lines) and a list in GATES.md of every RT1 test fixture edited to add the two fields.
- Headless screenshots shrunk with `sips -Z 900` at desktop and at 390 px, against a scratch database with fabricated accounts only: (a) spend blank, identical to RT1; (b) spend set and money lasting to a mid-retirement age with "Runs out" visible; (c) "Lasts past 100". At 390 px for each, `document.scrollWidth` equals `clientWidth` (no sideways scroll), the four headlines are legible, the three markers' labels do not overlap, and the edit dialog's two new fields compute to 16 px under `pointer: coarse`. None may show a real balance.
- A short statement of the reference iteration used for RT2-P12, and the chosen tolerances.

## Failure modes to test
- Withdrawal before growth vs after: the single largest numeric difference in this task. Also withdrawing at the END of the instant's month, shifting `T` by one.
- Off-by-one on `T`: first `t` with rounded balance ≤ 0 vs the last `t` with a positive balance; the age shown a month early or late; depletion exactly at an integer balance of 0 (E1, E2) read as "not yet".
- `F` computed from the withdrawal age or from "now"; retirement passed giving a negative `F` and an index below 0; withdrawals applied for the months before retirement.
- Inflation counted from retirement or applied as a yearly step at birthdays; `t/12` integer division giving no inflation for a part-year; inflation applied to the growth rate, or the nominal vs real mix-up (deflating the balance).
- Spend divided by 12 and rounded; `annualSpend` cents vs dollars mix-up (a factor of 100); `* 100` float drift on typed dollars (1234.57 → 123456).
- The cap at 100 using a literal different from `RETIREMENT_MAX_AGE`; today's age already ≥ 100; the series carrying a point past age 100 or past `T`; a duplicate point when `T` falls on a whole age.
- The domain still ending at the withdrawal age; markers drawn outside the domain (a "401k withdrawals" line at 65 on a chart that ends at 62.5); the "Runs out" marker present when the money lasts past 100; a flat zero tail drawn after depletion; the value axis allowed below 0.
- `null` vs `0`: null start with a spend rendering a "Lasts until" figure; start 0 rendering "—"; spend 0 stored; spend null rendered as "$0 a year".
- An existing row (no spend) changing its page at all; the RT1 note ("no withdrawals") shown beside a drawdown; the RT1 "only today's value is shown" notice shown beside a drawdown.
- PUT omitting the new fields silently keeping the old spend (stale tab) or, the other way, the form omitting them; a blank spend field sending `0` or `NaN` instead of null; a spend field marked `required`.
- Inflation field accepted in a different unit than basis points (3 stored as 3, not 300); "3.5" stored as 349.
- Overflow: a huge start growing past the safe-integer range producing a wrong depletion age.
- Phone: the fourth headline card overflowing at 390 px; the two new fields under 16 px (iOS zoom); the dialog scrolling sideways; marker labels overlapping on the shorter chart.
- A real figure in a test, comment, screenshot or commit message.

## Open questions for the owner (each with a recommended default)
- Q1. Is a typed spend of 0 refused, or accepted as "never runs out"? **Default: refused** with a sentence (blank is the only way to turn the drawdown off).
- Q2. A PUT that omits the two new fields: replace with null/300, or keep the stored values? **Default: replace** (the form always sends both; a stale cached form therefore cannot silently keep a spend).
- Q3. Withdrawal timing within a month: start of month (default) or end of month? **Default: start**, the conservative choice (about 0.5% of a month's spend less balance per month).
- Q4. Retirement age already passed: start spending today (default), or show no drawdown? **Default: start today** from the current balance.
- Q5. The "At 65" headline when the money ran out earlier: 0 with a "runs out" note (default), or "—"? **Default: 0 with the note**.
- Q6. Accept thousands commas and a leading "$" in the typed spend? **Default: no** (exact digits and one optional dot; a refusal sentence tells the owner the format).
- Q7. Depletion age shown in years and months (default) or whole years? **Default: years and months.**
- Q8. Is the inflation field always visible, or only once a spend is typed? **Default: always visible**, prefilled 3.
- Q9. The spend maximum (1,000,000,000 cents a year) and inflation maximum (25%, as growth). **Default: as stated.**
- Q10. Should the growth rate during retirement be the same as before? **Default: yes** (one rate; a second is a non-goal).

## Rollback
Revert the commit. Revert the application code first (page, form, view, store, route, contract), so nothing reads the columns. Then the migration's Down drops `annual_spend_cents` and `inflation_bp`. That is NOT lossless: the saved spend and inflation rate are gone and re-enterable on the page in under a minute. No ledger row, account, valuation or other table is touched, so no CSV restore is needed. If a backup is wanted anyway: `\copy (SELECT annual_spend_cents, inflation_bp FROM retirement_settings) TO '<a path outside the repo>/backup-retirement-drawdown.csv' CSV HEADER`. After rollback `/retirement` is exactly RT1's.

