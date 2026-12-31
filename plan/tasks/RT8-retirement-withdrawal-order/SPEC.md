# RT8-retirement-withdrawal-order — Retirement: other investments pay first, the 401k from the withdrawal age
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-30, decisions D1-D4 in ITEM.md, treated as fixed). Builds on RT1 `730cd19`, RT2 `f8388fc`, RT3 `c5b153a`, RT4 `1384412`, RT5 `47d2faf` (401k / other bands), RT6, RT7 `b5aee27`.
**Status:** DRAFT
**Author:** spec-writer
**Tier:** Full (money arithmetic). No contract, migration, route or store change is expected; see "Contracts touched" for the proof and the stop rule.

## Goal
Today the drawdown (RT2) takes the yearly spend from one lump, and RT5 only DRAWS the lump as two bands in proportion to today's shares. RT8 replaces that with a real two-pool drawdown on `/retirement`:

- **Pool K ("401k")** = linked accounts whose stored subtype is a 401k (`isFourOhOneK`, RT5). **Pool O ("other investments")** = every other linked account. Both grow at the one stored rate (D1).
- **From the retirement age until the stored withdrawal age** the whole spend comes from O only. K is not touched and keeps growing (D2).
- **From the withdrawal age** the whole spend comes from K first. A month in which K holds less than that month's spend is completed from O in the same month. Once K is empty, O pays alone (D3).
- **Gap (D4).** If O cannot cover a month's spend before the withdrawal age, K is NOT drawn early. Nothing, or only what O had, is withdrawn in those months. The spend that was not covered is lost and is not carried forward. The page shows the uncovered stretch.
- The chart bands are the real per-pool balances. The top of the stack is the total line.
- "Lasts until" still means "the total reaches zero". A gap is not depletion.

The stored settings, the three other headlines, the settings dialog, the routes, the contract and the database do not change.

## Non-goals
- No taxes, early-withdrawal penalties, required minimum distributions, contributions, Roth versus traditional, Social Security or pensions.
- No per-pool growth rate: one `growthBp` for both pools. No second inflation rate. No new setting, column, field, form control or label.
- No change to `packages/contracts/**`, `migrations/**`, `db/schema.sql`, `retirementStore.ts`, the route handler, `RetirementSettingsForm.tsx`, `RetirementEditButton.tsx`, `Sidebar.tsx`, the gift-surface registry or `gifts-surface-check.mjs`. The page keeps its numeric-only classification.
- No rename of the "Withdrawals" chart marker, the "Retire" marker, the "Runs out" marker, the form label "First withdrawal at age", or any headline title. "Lasts until age N" keeps its whole-years-floored rule (RT2 GATES A0-3).
- No catch-up of missed spend, and no "borrow from the 401k early" option or toggle.
- No stored derived value (no gap start, no per-pool series). Everything is derived on read from the settings, the readings and the database date. No new route, no outbound call, no new dependency, no push or alert.
- No change to the single-pool results: with only one pool holding a balance, every RT1 and RT2 value, point, milestone and depletion age is byte-for-byte what it is today. No RT1, RT2 or RT3 expected value may change.
- No second reducer of account readings and no ledger read. The starting value of each pool is the sum of that pool's accounts' latest readings through the existing reducer path.
- Do not reach for these plausible shortcuts: a new "gap" landscape or colour system, a table of per-year withdrawals, a third band for the gap, or tooltips listing which pool paid.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| none | `packages/contracts/retirement.ts` is read only. `RetirementAccountChoiceSchema` already exposes each account's `subtype`, and `RetirementReadingSchema` exposes each linked account's reading by id. The page's `loadRetirement()` already returns `accounts`, `readings` and `settings`. The two pool sums are derived in `retirementView.ts` from those, as RT5's split already is. | none |
| migrations, `db/schema.sql` | none | none |

STOP RULE: if the implementer finds the two pool sums cannot be derived from the existing response (for example an account missing from `accounts`), they must not touch the contract. They stop and report. The expected answer is that an account absent from the choices is treated as O (see Edge rules).

## Conventions this task must honor

**Sign and units.**
- Every amount is a non-negative integer number of cents at the boundary (starting sums, the yearly spend, reported values). The spend is a positive magnitude in today's dollars (RT2). Nothing is negated. A withdrawal reduces a pool's balance. No pool, band or total is ever shown below zero.
- A linked account's reading is a magnitude (RT3 keeps liabilities out). Nothing here changes which accounts are eligible.
- Landscape `capital` is the only landscape in play (retirement money). The `hidden` and `exclude_from_budget` flags do not apply: the page reads accounts, readings and the two retirement tables, never a transaction.

**The model, fully stated.** `t` is whole calendar months from today (`t = 0` is this month). `ageMonths` and all month arithmetic are exactly RT1/RT2: year and month only, the day is ignored.
- `growth = 1 + growthBp/10000`, `g = growth^(1/12)`. Inflation `infl = 1 + inflationBp/10000`.
- Spend due at instant `t`: `W(t) = (annualSpendCents / 12) × infl^(t/12)`. Not rounded per month. Inflation counts from TODAY (as RT2), not from the first withdrawal and not from the withdrawal age.
- `F = max(0, 12 × retirementAge − ageMonths)`: the first instant that spends (RT2).
- `V = max(0, 12 × withdrawalAge − ageMonths)`: the first instant that spends from the 401k. `F ≤ V` always (the age-order refusal is RT1's and is unchanged).
- Starting sums `K0` and `O0` are the integer-cent sums of the readings of each kind. A pool with no linked account, or none with a reading, has a NULL start and behaves as 0 in the recursion. Only when BOTH are null is the whole start null (no projection: RT1/RT2 behaviour). An account whose reading is null is not summed (never as 0), as today. An account id found in `readings` but not in `accounts` counts as O.
- Pool balances `K(t)` and `O(t)` are the balances at instant `t`, BEFORE that instant's withdrawal. They are carried UNROUNDED, as real values, and are never negative.
- **Before F (`t ≤ F`)**: no withdrawal. `K(t) = K0 × growth^(t/12)` and `O(t) = O0 × growth^(t/12)` (the RT1 expression per pool).
- **From F, one step**: `K(t+1) = (K(t) − payK(t)) × g` and `O(t+1) = (O(t) − payO(t)) × g`. Withdraw at the START of the month, then grow. The payments are:
  - **Phase 2, `F ≤ t < V`.** `payK = 0`. `payO = min(O(t), W(t))`. The part `W(t) − payO(t)` is the uncovered amount of that month. It is dropped: it is never taken from K, never carried to a later month, never added to a later withdrawal.
  - **Phase 3, `t ≥ V`.** `payK = min(K(t), W(t))`. `payO = min(O(t), W(t) − payK(t))`. This is a partial month when K holds less than `W(t)`: K pays all it has and O pays the remainder in that same month. If both are short, both go to 0 and the rest is dropped.
  - When `F = V` (retirement age equals the withdrawal age, or both ages are already passed so `F = V = 0`), phase 2 is empty and phase 3 applies from `t = F`.
- **Reported values: one rounding.** Reported total at instant `t`: `total(t)` = the sum `K(t) + O(t)` rounded ONCE, half away from zero, clamped at 0 (and never `-0`). For `t ≤ F` it must equal the RT1 value of the summed start (`valueAfterMonths(K0+O0, growthBp, t)`), so "At retirement age" is unchanged. Reported K band: `bandK(t) = round(K(t))` clamped at 0. Reported O band: `bandO(t) = total(t) − bandK(t)`. Because O ≥ 0, `total ≥ bandK`, so `bandO ≥ 0`. So `bandK + bandO = total` as integers, always, and the stacked top of the chart equals the total line to the cent. `bandO` can differ from `round(O(t))` by at most 1 cent. The sum of two separately rounded pools is NOT the total (a month can exist where it differs by a cent; the total follows the unrounded sum).
- **Depletion instant `T`:** the smallest `t ≥ F` whose reported TOTAL is ≤ 0 (RT2's rule, applied to the total). The decision uses the rounded value, so float dust cannot move it. While K holds at least one reported cent the total is at least that, so a gap month can never be a depletion instant. When K is empty in phase 2 and O runs out, the money is gone: that IS depletion (no gap).
- **Cap and "past 100"**: `C = max(0, 12 × RETIREMENT_MAX_AGE − ageMonths)`, `E = min(T, C)`, "lasts until" or "lasts past 100", the chart points, the "Runs out" marker, and the milestone "At withdrawal age" are all RT2's, evaluated on the total. A total beyond `Number.MAX_SAFE_INTEGER` at any instant up to `E` makes the whole drawdown unknown (RT2): `lasts` null, no gap, no band beyond today.
- **Gap.** A **gap month** is an instant `t` with `F ≤ t < V` where (a) the uncovered amount `W(t) − payO(t)` is at least half a cent (it would round to 1 cent or more), AND (b) `round(K(t)) ≥ 1` (the 401k still holds money). The gap is the set of gap months. Once O is short in phase 2 it stays empty (growth of 0 is nothing), and K only grows in phase 2, so the set is one run starting at the first gap month `s` and ending just before `V`. The gap is reported as `s` and `V`. It is absent when there is no gap month. Equal amounts are not a gap: if `O(t)` exactly equals `W(t)` the month is covered.
- **Gap display values:** gap start age = `(ageMonths + s) / 12`, gap end age = the stored withdrawal age (`V`). Missed withdrawals are not carried forward: after `V` the withdrawals are `W(t)` per month as in phase 3, never `W(t)` plus a back-pay.

**Edge rules (owner defaults, stated so each is testable).**
1. No 401k linked (K0 null or 0): O pays in every phase. There is no gap. O running out is depletion. The result equals RT2's for the same total.
2. No other investments (O0 null or 0) but a 401k, and `F < V`: every instant `F ≤ t < V` is a gap month, so the gap is `[F, V)`. K is untouched and grows through the gap. The spend starts from K at `V`.
3. K0 > 0, O0 > 0 but `retirement age = withdrawal age` (`F = V`): K pays first from `F`. No phase 2, no gap.
4. Retirement age already passed and withdrawal age ahead: `F = 0`, phase 2 from today to `V`, a gap can start today.
5. Both ages already passed: `F = V = 0`, K pays first from today. No gap. (D3: the withdrawal age has been reached.)
6. Withdrawal age already passed, retirement age ahead: impossible (the ages are ordered). Not a case.
7. A NULL pool and a pool of 0 give identical numbers everywhere. Only both null changes the result: no points, `lasts` null, no gap, headline "—" (RT2).
8. Spend null: no drawdown, no gap, no gap line. The two bands are each pool grown on its own: `bandK = round(K0 × growth^(t/12))`, `bandO = total − bandK`, where `total` is the RT1 value of the sum. The page is RT1's.
9. Spend 0 (RT2 A0-1): no withdrawal, `W = 0`, no gap, and `lasts` is "past 100" for a positive start. The bands are the two pools grown.
10. Start total 0 with a spend: `T = F`, no gap (K reports 0), all bands 0.
11. Two bands are drawn only when BOTH `K0 > 0` and `O0 > 0`. Otherwise one series, as RT5's single-band chart. With the page's `accounts` argument omitted every account counts as O, so one series.

**Copy.**
- Fourth headline unchanged: `Lasts until age 66` (the RT2 whole-years rule). When a gap exists, the headline card carries one extra small line, exactly `Uncovered from age 60 to 62`, where the first age is the gap start age floored to whole years and the second is the withdrawal age. No such line when there is no gap, when the spend is null, or when `lasts` is null. No new headline card and the grid stays at four.
- Chart: a shaded band from the gap start age to the withdrawal age (a `ReferenceArea`), amber at low opacity (uiux-promax: amber is the warning colour), with the label `Uncovered` inside its top-left. It does not use the capital violet or the teal of the bands. The existing "Retire", "Withdrawals" and "Runs out" markers keep their labels and positions. Nothing is drawn when there is no gap. Text stays 12 px.
- The drawdown footnote on the page (`data-note="drawdown"`) is rewritten so it no longer implies one pool. It must say that the spend is taken from other investments until the first-withdrawal age and then from the 401k first, and still say future dollars, today's dollars rising with inflation, monthly, no contributions, and a steady average. The no-spend footnote keeps "no withdrawals" byte-for-byte.
- Tooltip with two bands: "Other investments", "401k" and "Total" (as RT5), from the per-point pool values. Today's point dot and the legend stay as RT5.
- Every comment that says the drawdown is "proportional", "in proportion" or "a share of today's balance" is rewritten, citing "RT8 supersedes RT5 proportional bands".
- All figures in tests, spec and commits are fabricated round numbers (AGENTS.md).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `tsc` runs with `--incremental false` | **yes** | n/a | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` prints `exit=0` before the change | filled at G0 |
| T2 | Baseline unit tests pass; no RT8 ids exist yet | **yes** | n/a | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt8-base.txt \| grep -E "^ +Tests "; grep -c "RT8-" /tmp/rt8-base.txt; grep -oE "RT[123]-[PU][0-9]+" /tmp/rt8-base.txt \| sort -u \| wc -l)` prints a passing `Tests` line, then `0`, then the baseline id count `N0` (record N0 in GATES.md) | filled at G0 |
| T3 | No dataless iCloud placeholders under the touched files | **yes** | n/a | `find apps/web/lib apps/web/components apps/web/app/retirement packages/contracts -flags +dataless \| wc -l` prints `0` | filled at G0 |
| T4 | Baseline of the known pre-existing failures | **yes** | n/a | `(cd apps/web && npx vitest run app/api/v1/travel/travelPage.test.ts; echo "exit=$?")`, and the `travelYear.test.ts` result under the integration config; record both | filled at G0 |
| T5 | No database is needed | n/a | This task adds no route test and no migration. No throwaway database is created and no command below reads `DATABASE_URL`. | n/a | n/a |
| T6 | Network, a live Plaid call, a wall clock, the dev database | **NO** | no command may need any | n/a | n/a |

## Acceptance commands
All tests are pure unit tests with fabricated data. The implementer EXTENDS `apps/web/lib/domain/retirementProjection.test.ts` (ids `RT8-P1`...) and `apps/web/lib/retirementUi.test.ts` (ids `RT8-U1`...). Test titles begin with their id. The pure function's result shape is the implementer's: the domain test file header must map each fact below (per-month reported total, per-month K band, per-month O band, gap start `s`, gap end `V`, "lasts", points) to its field. `N0` is the id count recorded by T2.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npx eslint apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/components/charts/RetirementProjectionChart.tsx apps/web/app/retirement/page.tsx; echo "exit=$?"` | `exit=0` (slow; run in the background) |
| 3 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt8-unit.txt \| grep -E "^ +Tests "; grep -oE "RT8-P[0-9]+" /tmp/rt8-unit.txt \| sort -u \| wc -l; grep -oE "RT8-U[0-9]+" /tmp/rt8-unit.txt \| sort -u \| wc -l; grep -oE "RT[123]-[PU][0-9]+" /tmp/rt8-unit.txt \| sort -u \| wc -l)` | `Tests` line passed with no `failed`; RT8-P count at least `15`; RT8-U count at least `9`; the RT1/RT2/RT3 id count is at least `N0` (they still run) |
| 4 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts --reporter=verbose 2>&1 \| grep -cE "RT8-P(1\|2\|3\|4\|5\|6\|7\|8\|9\|10\|11\|12\|13\|14\|15) .*✓\|✓ .*RT8-P(1\|2\|3\|4\|5\|6\|7\|8\|9\|10\|11\|12\|13\|14\|15) ")` | at least `15` (one passing line per id) |
| 5 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/_/g,''); const need=['11000000','10000000','9800000','6200000','7600000','5200000','2800000','400000','1400000','1600000','2000000','8000000','5600000','3200000','2600000','4800000','4799999','2400000','3000000','2900000','1700000','500000','1254400','1165354','1312335','85350','388000']; const miss=need.filter(n=>!s.includes(n)); console.log(miss.length?'MISSING '+miss.join(','):'all-present'); process.exit(miss.length?1:0)" apps/web/lib/domain/retirementProjection.test.ts` | prints `all-present`, exit 0 (the hand-checked literals of X1-X10 are in the test file, so a test that computes its own expectations from the implementation cannot stand in) |
| 6 | `git ls-files -mo --exclude-standard \| grep -vE '^(apps/web/lib/domain/retirementProjection(\.test)?\.ts\|apps/web/lib/retirementView\.ts\|apps/web/lib/retirementUi\.test\.ts\|apps/web/components/charts/RetirementProjectionChart\.tsx\|apps/web/app/retirement/page\.tsx\|plan/)' \| wc -l` | `0` (no other file changes: no contract, migration, schema, store, route, form, sidebar or registry; a stub that edits the contract fails) |
| 7 | `git diff -U0 HEAD -- apps/web/lib/domain/retirementProjection.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| wc -l; git diff -U0 HEAD -- apps/web/lib/retirementUi.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| grep -viE 'split\|k401Share' \| wc -l` | `0` then `0` (no RT1, RT2 or RT3 assertion removed or edited; in the UI test only lines naming the superseded RT5 share, `split` or `k401Share`, may change. Every such change is listed in GATES.md) |
| 8 | `grep -rniE "in proportion\|proportional\|share of today\|k401Share" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/components/charts/RetirementProjectionChart.tsx apps/web/app/retirement/page.tsx \| grep -viE "RT8"; echo "exit=$?"` | no lines, then `exit=1` (the proportional model's code and comments are gone; any remaining mention names RT8's supersession) |
| 9 | `grep -c 'stackId="split"' apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "ReferenceArea" apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "Uncovered" apps/web/components/charts/RetirementProjectionChart.tsx apps/web/lib/retirementView.ts` | `2` or more then `2` or more, then at least `1` on each file (the two stacked bands remain, the gap band and its wording exist) |
| 10 | `grep -nE "new Date\(\|Date\.now\(" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/app/retirement/page.tsx \| wc -l` | `0` |
| 11 | `grep -nE "fetch\(" apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l; grep -c "ResponsiveContainer width=\"100%\" height={260}" apps/web/components/charts/RetirementProjectionChart.tsx` | `0` then `1` (chart stays pure and 260 px tall) |
| 12 | `git ls-files -mo --exclude-standard \| grep -vE "\.(png\|ico\|svg)$\|^plan/" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in any changed tracked file) |
| 13 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 14 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")` | `exit=0` |
| 15 | `npm run build; echo "exit=$?"` | `exit=0` |
| 16 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files`/`Tests` against the GATES.md baseline plus the new cases. Tolerated, and ONLY if they also fail on clean HEAD, with the T4 measurement pasted: the seven `travelYear.test.ts` failures (H-PL4-a, integration config), `travelPage.test.ts` TB-P7/TB-P10 (H-RT3-a, expected already fixed by `f01b762`), `yearEndMoves.test.ts` on the 1st of a month, a `loyaltyRedemptions.test.ts` timestamp containing `22.22`, and source-scan timeouts under load (re-run once) |

### Worked examples (fabricated; today = 2026-12-30; all amounts integer cents; spend per year, `W` per month)
Each is a named test below and its literals are asserted by acceptance #5. Growth and inflation are 0 unless stated. `ageMonths` for birth 1966-12 is 720 (age 60.0), for birth 1967-12 is 708 (age 59.0), for birth 1960-01 is 803. "Reported" is once-rounded and clamped. "K" and "O" are the reported bands.

**X1: gap, K untouched, nothing carried forward.** Birth 1966-12, retirement 60, withdrawal 62, K0 = 10,000,000, O0 = 1,000,000, spend 2,400,000 (`W = 200,000`). `F = 0`, `V = 24`.
- `t = 0..4`: O pays 200,000 each month. O(4) = 200,000 equals W exactly: covered, no gap. O(5) = 0. At `t = 5` the uncovered amount is 200,000 and K > 0: first gap month `s = 5` (age 725/12, whole years 60). The gap is `[5, 24)`.
- Total: 11,000,000 at `t = 0`; 10,000,000 at `t = 5`; 10,000,000 at `t = 24` (nothing withdrawn in 19 gap months and not carried). At `t = 24` K = 10,000,000, O = 0. K(25) = 9,800,000. K(t) = 10,000,000 − 200,000 × (t − 24) for `t ≥ 24`. K(74) = 0, so **`T = 74`**: "Lasts until age 66" (794/12 floored), sub "February 2033".
- Points, exactly eight, with (total, K, O): today age 60 (11,000,000; 10,000,000; 1,000,000); 61 at t = 12 (10,000,000; 10,000,000; 0); 62 at t = 24 (10,000,000; 10,000,000; 0); 63 at t = 36 (7,600,000; 7,600,000; 0); 64 at t = 48 (5,200,000; 5,200,000; 0); 65 at t = 60 (2,800,000; 2,800,000; 0); 66 at t = 72 (400,000; 400,000; 0); end at t = 74, age 794/12 (0; 0; 0).
- Two bands (both start sums positive). Card line `Uncovered from age 60 to 62`. Markers: Retire at 60 (status now, on today's x), Withdrawals at 62, Runs out at 794/12. Gap band from 725/12 to 62. Domain [60, 794/12]. "At 62" milestone value 10,000,000.
- Wrong answers each rule is meant to catch: proportional drawdown gives `T = 55` (11,000,000 / 200,000) and O > 0 at t = 12; K drawn in the gap gives K(24) = 6,200,000; catch-up at `V` gives K(25) = 6,000,000; a gap read as depletion gives "lasts" at t = 5.

**X2: retirement age = withdrawal age, a partial month in phase 3.** Birth 1966-12, retirement 60, withdrawal 60, K0 = 500,000, O0 = 1,500,000, spend 2,400,000 (`W = 200,000`). `F = V = 0`. K pays first: K(1) = 300,000, K(2) = 100,000. At `t = 2` K pays its last 100,000 and O pays 100,000 in the same month. So at t = 2: K = 100,000, O = 1,500,000, total 1,600,000. At t = 3: K = 0, O = 1,400,000, total 1,400,000. Then O pays 200,000 a month: O(10) = 0. **`T = 10`**, no gap. "Lasts until age 60" (730/12 floored), sub "October 2027". Two points: today (2,000,000; K 500,000; O 1,500,000) and end at age 730/12 (0; 0; 0). Total(t) = 2,000,000 − 200,000 t. Wrong: proportional draws O at t = 0 (O(1) < 1,500,000); O first draws K late.

**X3: O covers the whole stretch, then K.** Birth 1966-12, retirement 60, withdrawal 62, K0 = 3,000,000, O0 = 5,000,000, spend 2,400,000. `V = 24`. O(23) = 400,000 ≥ W: every month is covered, no gap. O(24) = 200,000, K(24) = 3,000,000 (untouched). From 24 K pays: K(39) = 0, O(39) = 200,000, O(40) = 0. **`T = 40`**, "Lasts until age 63" (760/12 floored), sub "April 2030". Points: today 60 (8,000,000; 3,000,000; 5,000,000), 61 at t = 12 (5,600,000; 3,000,000; 2,600,000), 62 at t = 24 (3,200,000; 3,000,000; 200,000), 63 at t = 36 (800,000; 600,000; 200,000), end at t = 40 (0). Five points, no gap line, no gap band.

**X4: 401k only, retirement before withdrawal: the whole stretch is a gap.** Birth 1966-12, retirement 60, withdrawal 62, K0 = 4,800,000, O null, spend 2,400,000. `F = 0`, `V = 24`. Gap `[0, 24)` (s = 0 = today). K stays 4,800,000 through t = 24, then pays 200,000 a month: K(48) = 0. **`T = 48`**, "Lasts until age 64", sub "December 2030". Points (age 60..64 at t = 0, 12, 24, 36, 48): 4,800,000; 4,800,000; 4,800,000; 2,400,000; 0. Five points (t = 48 is a whole age, so no extra end point). One band only (O0 null). Card line `Uncovered from age 60 to 62`. Gap band from 60 to 62.

**X5: no 401k: O runs out before the withdrawal age, which is depletion and not a gap.** Birth 1966-12, retirement 60, withdrawal 65, K absent (null), O0 = 600,000, spend 2,400,000. O(3) = 0, **`T = 3`**: "Lasts until age 60", sub "March 2027". Points: today (600,000) and end at age 723/12 (0). No gap, no gap line. The result equals the RT2 result for the same single total 600,000.

**X6: gap starts later, at the first withdrawal month.** Birth 1967-12, retirement 60, withdrawal 62, K0 = 4,800,000, O null, spend 2,400,000. `F = 12`, `V = 36`. Gap `[12, 36)`: `s = 12` (age 60). Total 4,800,000 up to t = 36, then 200,000 a month: **`T = 60`**, "Lasts until age 64", sub "December 2031". Points: today age 59 (4,800,000), 60, 61, 62 (4,800,000 each), 63 (2,400,000), 64 (0). Six points. Card line `Uncovered from age 60 to 62`. No gap before the retirement age.

**X7: growth 1200 bp, gap, inflation 0.** Birth 1967-12, retirement 60, withdrawal 61, K0 = 1,000,000, O0 = 250,000, growth 1200, spend 1,200,000 (`W = 100,000`). `F = 12`, `V = 24`. At t = 12 (the RT1 growth to retirement) K = 1,120,000 and O = 280,000. With g = 1.12^(1/12) ≈ 1.00948879:
- t = 13: O = 180,000 × g ≈ 181,708; K ≈ 1,130,627; total ≈ 1,312,335 (±5).
- t = 14: O ≈ 82,483, which is below W = 100,000: the first gap month is **`s = 14`** (age 722/12, whole years 60). O pays all 82,483 and O(15) = 0.
- K is never touched: K(24) = 1,120,000 × 1.12 = 1,254,400 (±2), and total(24) = 1,254,400 (±2).
- At t = 24, K pays W: K(25) ≈ 1,165,354 (±5). The gap ends at `V = 24`. Card line `Uncovered from age 60 to 61`.
- Wrong answers: growth applied before withdrawal changes O(14); K drawn in the gap makes K(24) well below 1,254,400.

**X8: both ages already passed.** Birth 1960-01 (`ageMonths` 803), retirement 60, withdrawal 65, K0 = 1,000,000, O0 = 2,000,000, spend 1,200,000 (`W = 100,000`). `F = V = 0`. K pays first: K(10) = 0, O(10) = 2,000,000, then O pays: **`T = 30`**, "Lasts until age 69", sub "June 2029". Points: today (3,000,000; K 1,000,000; O 2,000,000), age 67 at t = 1 (2,900,000; 900,000; 2,000,000), 68 at t = 13 (1,700,000; 0; 1,700,000), 69 at t = 25 (500,000; 0; 500,000), end at t = 30 (0). No gap, no Retire or Withdrawals marker, both milestones passed.

**X9: boundary of the gap (exact and one cent short).** As X3 but O0 = 4,800,000: O(23) = 200,000 equals W exactly, O(24) = 0: no gap, `T = 39`. With O0 = 4,799,999: at t = 23 the uncovered amount is 1 cent (at least half a cent): a gap of one month, `s = 23`, end `V = 24`, and `T = 39` still (K pays from 24: K(39) = 0). A gap month is therefore a real one-cent shortfall, and equal is covered.

**X10: inflation is counted from today, in the 401k phase.** Birth 1966-12, retirement 60, withdrawal 61, K0 = 500,000, O0 = 1,350,000, growth 0, inflation 1200 bp, spend 1,200,000. `F = 0`, `V = 12`. O pays months 0..11 and is covered every month (O(11) ≈ 196,330 ≥ W(11) ≈ 110,948), so no gap. O(12) ≈ 85,350 (±30, the RT2 E5 arithmetic). K(12) = 500,000. At t = 12 K pays W(12) = 100,000 × 1.12 = 112,000: K(13) = 388,000. Wrong: inflation counted from the withdrawal age gives K(13) = 400,000.

**X11: spend null, bands are each pool grown (rule 8).** Birth 1966-12, retirement 60, withdrawal 62, K0 = 1,000,000, O0 = 500,000, growth 1200, spend null. Points at 60, 61, 62: total 1,500,000; 1,680,000; 1,881,600; K 1,000,000; 1,120,000; 1,254,400; O 500,000; 560,000; 627,200. Two bands, no gap, no card line, three headlines, `lasts` absent.

### Named test cases
Domain, `retirementProjection.test.ts` (today and all dates literal; each case named by id):
- RT8-P1 X1 in full: `T = 74`, gap start 5 and end 24, the eight points with total, K and O, K(24) = 10,000,000, K(25) = 9,800,000, total(5) = total(24) = 10,000,000, O(4) = 200,000 not a gap month, O(5) = 0 a gap month, milestone "At 62" = 10,000,000. NEGATIVE: `T` is not 55, `lasts` is not at t = 5, K(24) is not 6,200,000.
- RT8-P2 X2: partial month at t = 2 (K 100,000, O 1,500,000), t = 3 (K 0, O 1,400,000), `T = 10`, no gap. NEGATIVE: O is not touched at t = 0, 1, 2.
- RT8-P3 X3: O pays all of phase 2 (O(24) = 200,000, K(24) = 3,000,000), K pays from 24, `T = 40`, per-pool values at the five points, no gap.
- RT8-P4 X4: gap `[0, 24)`, `T = 48`, five points, one pool, K constant through the gap.
- RT8-P5 X5: no 401k: `T = 3`, no gap; deep-equal on `lasts`, points' totals and milestones to the single-pool call with startCents 600,000 (RT2).
- RT8-P6 X6: gap `[12, 36)`, `T = 60`, six points, no gap month before 12.
- RT8-P7 X7: gap start 14, K(24) = 1,254,400 ±2, total(13) = 1,312,335 ±5, K(25) = 1,165,354 ±5; and the same facts against the independent reference.
- RT8-P8 X8: K first from today, `T = 30`, five points, no gap, both milestones passed. Variant: retirement passed with withdrawal ahead (birth 1963-01, ages 60/65, K and O positive): gap can start at `s = 0`.
- RT8-P9 X9 both sides, plus "equal is covered": exactly-equal O gives no gap; one cent short gives a one-month gap with the same `T`.
- RT8-P10 X10: inflation from today in phase 3 (K(13) = 388,000), O(12) within ±30 of 85,350, no gap. NEGATIVE: K(13) is not 400,000.
- RT8-P11 null versus 0: O null deep-equals O 0 (X4) on every fact; K null deep-equals K 0 (X5); both null gives no points, `lasts` null, no gap, and no throw; both 0 with a spend gives `T = F` and no gap; a null pool differs from both-null.
- RT8-P12 spend null and spend 0: X11 (bands are each pool grown, no gap, no `lasts`; total equals the RT1 value of the sum at every point); spend 0 gives no gap and "past 100" for a positive start.
- RT8-P13 invariants over at least twelve fixed parameter sets (includes X1-X10 plus a long horizon: start K 30,000,000 and O 10,000,000, spend 4,000,000, 700 bp growth, 300 bp inflation, ages 60/65, birth 1966-12): every reported total, K and O is ≥ 0 and an integer; `bandK + bandO = total` at every instant; for every instant `t ≤ V`, `bandK(t)` is within 1 cent of `round(K0 × growth^(t/12))` (K is never touched before the withdrawal age); in phase 3 nothing reads below 0; every gap month has total ≥ 1; a gap month never has `t ≥ V`.
- RT8-P14 independent reference: an in-test iteration of the recursion (plain doubles, no closed form, written independently of the implementation) matches every month's total, K and O to within 1 cent for the same parameter sets, and `T` and the gap start are identical. The test also asserts that at least one month in the sets has `round(K) + round(O) ≠ round(K + O)` (the sample is discriminating) and that the implementation's total equals the rounded unrounded sum there, not the sum of rounded pools.
- RT8-P15 overflow and failures: a start near 9,000,000,000,000,000 at 2500 bp gives the unknown result with no gap and no throw (RT2-P16 still passes); age-order, invalid-birth and invalid-today are refused exactly as before; the cap: gap end never exceeds the cap month.

Page and view, `retirementUi.test.ts` (accounts built with subtype `'401k'` and `'brokerage'` and null; fabricated `zqrt8_` ids; the view called with `accounts` and `readings`):
- RT8-U1 view X1: four headlines; the fourth reads `Lasts until age 66`, sub `February 2033`, and carries the line `Uncovered from age 60 to 62`; markers are exactly Retire 60, Withdrawals 62, Runs out 794/12; the gap band runs from 725/12 to 62; the domain is [60, 794/12]. The first three headlines are unchanged.
- RT8-U2 view X3 and X8: no gap line, no gap band; view X4 and X6: the gap line and band are present with the start age shown as 60.
- RT8-U3 per-point bands, X1 and X3: for every point, `Math.round(k × 100) + Math.round(o × 100) = Math.round(value × 100)` (integers, so the stack top equals the total line); X1 at age 61 has an other band of exactly 0 and a 401k band of 100,000 dollars; NEGATIVE: today's-share bands would put 909,091 cents in other at age 61.
- RT8-U4 two bands only when both starts are positive: X1 and X3 yes; X4 (no other), X5 (no 401k) and the view called with `accounts` omitted: one series. The spend-null view of X11 has two bands whose values equal each pool grown.
- RT8-U5 the gap line is absent when the spend is null, when no start exists, when `lasts` is null (overflow), and when there is no gap; the grid has exactly four headline cards with a gap.
- RT8-U6 chart source: `stackId="split"`, `ReferenceArea`, the label `Uncovered`, `Other investments`, `401k`, `Total`, font size 12, `ResponsiveContainer ... height={260}`, no `fetch(`, and no reference to `k401Share` or to a `value *` share product; the gap band uses an amber colour and not the violet or teal constants.
- RT8-U7 page source: the drawdown footnote contains `other investments` and `401k` and still contains `future dollars`, `today's dollars` and `no contributions`; the no-spend footnote still contains `no withdrawals` verbatim; the page passes the gap to the chart.
- RT8-U8 reading ids not in `accounts` count as other investments; an account with a null reading is not summed and is not zero (a 401k with no reading and a positive other gives X5's single-pool result).
- RT8-U9 RT5's `isFourOhOneK` cases (401k, 401K, 401(k), ' 401 k ' true; null, brokerage, ira, 403b, stock plan false) still pass unmodified.

## Negative controls
Each rule below names the wrong behaviour that must fail a named test (mutation list). The reviewer applies each mutation and expects the named test to go red.

| # | Rule | Mutation that must fail | Asserted by |
|---|---|---|---|
| 1 | Phase 2 is paid by other investments only | proportional drawdown from RT5 left in place (`T = 55` in X1; O pays in step with K in X3) | RT8-P1, P3, P13, P14 |
| 2 | The 401k is never drawn before the withdrawal age | K pays the remainder of a short month in phase 2 (K(24) = 6,200,000 in X1) | RT8-P1, P4, P13 (K within 1 cent of its grown value up to V) |
| 3 | Missed spend is not carried forward | back-pay at `V` (K(25) = 6,000,000 in X1) | RT8-P1 |
| 4 | A gap is not depletion | `lasts` at the first gap month (t = 5 in X1) | RT8-P1, RT8-U1 |
| 5 | Phase 3 starts exactly at the withdrawal-age month | one month early or late (K(24) or K(25) wrong in X1; K starts at 23 or 25) | RT8-P1, P9 |
| 6 | A partial month in phase 3 is completed from O in the same month | the remainder dropped, or O drawn first (X2 at t = 2, 3) | RT8-P2 |
| 7 | Bands are the real per-pool balances, not today's share | share-times-total bands (other = 909,091 at age 61 in X1) | RT8-U3, RT8-U4 |
| 8 | Total is the rounded unrounded sum, not the sum of rounded pools | total as `round(K) + round(O)` (a month in the reference sets where they differ) | RT8-P14 |
| 9 | The O band is total minus the K band, so the stack top equals the total | each pool rounded alone and drawn (a cent difference) | RT8-U3, RT8-P13 |
| 10 | No 401k means no gap and O running out is depletion | a gap flagged in X5 | RT8-P5, P11 |
| 11 | K must still hold money for a gap month | gap flagged when K reports 0 | RT8-P5, P10 (X5 and K null/0) |
| 12 | Equal is covered; a one-cent shortfall is a gap | `≤` instead of `<`, or a larger threshold | RT8-P9 |
| 13 | A gap ends at the withdrawal age, not at 65 | a hard-coded 65, or the stored age ignored (X1 band end 62) | RT8-U1, P1 |
| 14 | Inflation counts from today also in phase 3 | counted from the withdrawal age (K(13) = 400,000 in X10) | RT8-P10 |
| 15 | Growth before the withdrawal is wrong | growth applied first (X7 O(14)) | RT8-P7, P14 |
| 16 | Retirement age equals the withdrawal age: K first, no phase 2 | O drawn first for one month | RT8-P2 |
| 17 | Both ages passed: K first from today | O drawn first (X8) | RT8-P8 |
| 18 | A null pool equals a zero pool; both null is no projection | one null differing from zero, or both null giving a zero line | RT8-P11, RT8-U8 |
| 19 | Spend null is RT1 and spend 0 is no gap | a gap or a changed band with a null or zero spend | RT8-P12, RT8-U5 |
| 20 | Single-pool results are unchanged | any RT1/RT2 expected value changed | acceptance #3 (counts) and #7 (no assertion removed) |
| 21 | The old model's wording and code are gone | "in proportion", `k401Share`, a share product in the chart | acceptance #8, RT8-U6 |
| 22 | No change to contract, migration, store, route or form | any file outside the named set | acceptance #6 |
| 23 | No-spend page unchanged | footnote "no withdrawals" altered, a headline added | RT8-U7, RT8-U5 |
| 24 | No real figure | a currency-looking number in a changed file | acceptance #12 |

## Evidence required
- The printed output of the pure function for X1, X2, X4, X7 and X10: reported total, K and O at each point, `T`, gap start and end, "lasts" text. For X7 and X10 paste the independent reference's figures beside it. Pasted in GATES.md.
- The `Tests` and `Test Files` lines of acceptance #3 and #16, each with its before/after count, and `N0` from T2.
- The T4 measurement of the known failures on clean HEAD, so any tolerated failure is shown pre-existing.
- The output of acceptance #7 (empty) and the GATES.md list of every RT5 split assertion edited, with the reason.
- Headless screenshots shrunk with `sips -Z 900`, against a scratch database with fabricated accounts only (one 401k-subtype and one brokerage account): desktop and 390 px, (a) a gap case (X1-shaped): the amber band, the label, the two bands, the card line; (b) a no-gap case (X3-shaped); (c) a no-spend case, identical to the RT7 page. At 390 px for each, `document.scrollWidth` equals `clientWidth`, the card line wraps without overflow, and the markers' labels and the "Uncovered" label do not overlap. None may show a real balance.
- A short statement of the reference iteration (RT8-P14), its tolerance (1 cent), and the discriminating-month check.

## Failure modes to test
- Sign inversions: none expected, because nothing is negated. Check that a withdrawal reduces a pool and a partial month never leaves a pool negative; also that the dropped remainder is never subtracted as a negative balance.
- Phase boundary off by one: phase 3 starting at `t = V − 1` or `V + 1`; `V` computed from the retirement age or from "65"; a withdrawal age earlier than the retirement age (impossible, refused).
- Order inside the month: growth before withdrawal; withdrawing the second pool before growing the first (both pools must use the same `W(t)` with the same start-of-month order).
- Partial-month mistakes: K pays its balance and O pays all of `W` (double spending); O pays the remainder using `W(t) − payK` computed from K's unrounded balance but compared against a rounded O.
- Gap boundary: equal amounts flagged; half-cent dust flagged because the comparison used the exact double; the gap flagged when K reports 0; the gap end computed as the month after `V` (an extra month of the band).
- Gap carried forward, or the gap read as depletion, or `lasts` computed only at or after `V` while a total of 0 occurs earlier with no 401k.
- Two roundings of the total (sum of rounded pools); the O band rounded separately, so the stack top differs from the total line by a cent; `-0` in a band.
- `null` vs `0`: a 401k with no reading read as 0 and drawing a gap flag; both pools null drawing a flat zero line; one pool null changing the result relative to zero.
- Empty collection: no accounts, `accounts` omitted (all O, one series), a reading whose account is not in the choices (O).
- Stale RT5 pieces: the chart still multiplying by `k401Share`; `retirementSplit` still driving the bands; the page still passing a share.
- Chart: the gap band drawn when the gap is empty; band x2 wrong (a hard-coded 65); the "Uncovered" label colliding with "Withdrawals" (bottom edge) or "Retire" (above the plot) or "Runs out" (top right); the value axis starting below 0; the band hiding the stack.
- Copy: the card line overflowing at 390 px; the footnote still saying the spend starts at the retirement age from one lump; the no-spend footnote changed.
- Overflow: a start near the safe limit giving a damaged depletion age; gap shown beside "—".
- Float dust: a pool at 1e-9 treated as money; `payO = min(O, W)` leaving `O = 1e-11` read as a positive balance for a month.
- Time: using the JS clock; the day of the month read.
- Privacy: a real figure in a test, comment, screenshot or commit message.

## Open questions for the owner (each with a recommended default)
- Q1. Is a one-cent shortfall a gap? **Default: yes** (anything that rounds to 1 cent or more). Alternative: ignore shortfalls below some amount. The page cannot show a one-month hairline anyway.
- Q2. Gap start age on the card: whole years floored (60.4 reads "60"), as the "Lasts until" age does (A0-3). **Default: floored.**
- Q3. With a gap, should the Lasts card also say how much spending was missed? **Default: no** (keeps the card small; the amount is not asked for in ITEM).
- Q4. Retirement already passed, withdrawal age ahead, no other investments: a gap from today. **Default: yes (edge rule 4).**
- Q5. Should the gap also be drawn when it begins after the first withdrawal age has passed? That cannot happen (phase 3 has no gap). **Default: n/a.**
- Q6. The page footnote lists the order in words rather than a number of years. **Default: words only.**

## Rollback
Revert the commit (`git revert <sha>`). There is no migration and no data written by this change, and the stored settings are untouched, so nothing needs restoring. After the revert `/retirement` returns to RT7's proportional bands and one-lump drawdown.
