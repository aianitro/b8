# RT10-retirement-tooltip-sources — Retirement: chart tooltip shows Balances and Source
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-31, decisions D1–D5 in ITEM.md, treated as fixed). Builds on RT1 `730cd19`, RT2 `f8388fc`, RT5 `47d2faf`, RT8 `d253c70`, RT9 `87031d6`, RT9c `0b3213e`. Base for every "unchanged" claim below: commit `0b3213e`.
**Status:** FROZEN (G0 2026-12-31)
**Author:** spec-writer
**Tier:** Full (money arithmetic: per-month withdrawals summed per year and turned into shares). No contract, migration, route or store change is expected; see "Contracts touched" for the stop rule.

## Goal
Hovering or tapping an age on the `/retirement` chart opens a tooltip with two sections.

**Balances** lists the balance at that point of the 401k pool and of the other-investments pool. A line is shown only when it is above zero. The existing Total line stays, with the rule in "Display rules".

**Source** says where the spending of the 12 months that START at that point comes from. It has four possible lines: 401k, Social Security, Other investments and Uncovered. Each line shows an amount in that year's nominal (inflated) dollars and a whole-number percentage share. Shares add to exactly 100.

To feed this, the pure projection reports, per month, what each pool paid, how much of the spend Social Security covered, and how much was uncovered during an RT8 gap. The view sums those per point. The chart draws them. Every number the page shows today stays byte-identical.

## Non-goals
Each of these is plausible for an implementer to reach for. The reviewer enforces them as defects.
- No change to the withdrawal order, the RT8 gap rule, the RT9 SSA rule, growth, inflation, depletion age, the "Lasts" card, the Claims SSA marker, the SSA track, or any headline. No RT1–RT9 output changes (see "Additivity proof").
- No taxes, required minimum distributions, penalties, contributions. No per-source growth. No "carried forward" amount.
- No new setting, form control, stored value, column, route, request, fetch, dependency, push or alert. Everything is derived on read.
- No change to `packages/contracts/**`, `migrations/**`, `db/schema.sql`, `retirementStore.ts`, the route handler, `RetirementSettingsForm.tsx`, `RetirementEditButton.tsx`, `Sidebar.tsx`, the gift-surface registry, `gifts-surface-check.mjs`, or `app/retirement/page.tsx` (points already flow into the chart; if the page needs an edit, STOP and report).
- No new `<ReferenceLine` element in the chart file. RT1-U1 and RT9-U9 count exactly three, and the pinned label strings and positions stay.
- No change to the legend, the stacked bands, the gap band, the markers, the 260 px height, or the axis.
- The tooltip does not list "which pool paid" per month, does not show a table of monthly draws, and does not add a chart series for draws.
- No rounding of the per-month draws in the projection (they stay unrounded doubles, as the pools are).
- No real-looking ledger figure anywhere in the repo (AGENTS.md). This spec states fabricated amounts in integer CENTS on purpose. Tests state amounts as numbers (cents or dollars-as-numbers), never as `$`-prefixed strings.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| none | `RetirementChartPoint` and `RetirementDrawdown` are view/domain types in `apps/web/lib`, not shared contracts; adding fields to them is additive and local. `packages/contracts/retirement.ts` is read only. | none |
| migrations, `db/schema.sql` | none | none |

STOP RULE: if the implementer believes a contract, migration, store or route change is needed, they must stop and report instead of making it.

## Conventions this task must honor

**Sign and units.**
- Every amount is a non-negative number of cents inside `lib/` (the view converts to dollars only where RT8/RT9 already do). The spend is a positive magnitude in today's dollars. Nothing is negated. A withdrawal reduces a pool. No source line is ever negative.
- The four source amounts of a month are: K draw, Social Security covered, O draw, Uncovered. All are ≥ 0.
- The tooltip shows nominal dollars of the year it describes (inflated), the same basis as the balances beside them. It never shows "today's dollars" for a Source amount.

**Landscape / flags.** `capital` only. `hidden` and `exclude_from_budget` do not apply: no transaction is read.

**The per-month draws, fully stated.** Use the RT8/RT9 model unchanged. For month `t` (whole months from today, `t = 0` is this month), with `F`, `V`, `S`, `E`, the pools and the gap exactly as `retirementProjection.ts` defines them at `0b3213e`:
- `W(t) = (spend/12) × inflation^(t/12)` is the full spend due at month `t` (RT2).
- `N(t)` is the net due after Social Security: `max(0, spend/12 − benefit) × inflation^(t/12)` when the benefit is in force and `t ≥ S`, else `W(t)` (RT9).
- Draws exist only for months `F ≤ t < E`. At `t = E` the loop ends before withdrawing (depletion instant, or the age-100 cap), and for `t < F` nothing is withdrawn. Outside `[F, E)` all four amounts are 0.
- For `t` in `[F, E)`:
  - **K draw** = `payK(t)` (the RT8 value; 0 before `V`).
  - **O draw** = `payO(t)`.
  - **SSA covered** = `W(t) − N(t)` when the benefit is in force and `t ≥ S`, else 0. Because `N` is floored at 0 before inflating, this equals `min(benefit, spend/12) × inflation^(t/12)`: a benefit larger than the monthly spend covers only the spend, and the surplus is not saved (RT9). Before `F` it is 0 (those benefit months are not banked).
  - **Uncovered** = `N(t) − payK(t) − payO(t)` when `t` lies inside the reported gap `[gap.startMonths, gap.endMonths)`, else 0. It is never negative (clamp float dust at 0).
- **A month in which the money simply runs out is not a gap month.** In the last withdrawing month of an `until` drawdown the pools may pay less than `N(t)`. That unpaid part is in none of the four amounts. It is not "Uncovered" (RT8 edge rule 1: no 401k means no gap; running out is depletion). So for every month with a draw, `K + SSA + O + Uncovered` equals `W(t)` within half a cent, except in that final month, where it is less.
- The four amounts are carried unrounded (doubles) in the projection, like the pools. They are rounded only when summed for a year (below).
- Reported values the page shows today (`monthlyCents`, `monthlyK401Cents`, `gap`, `lasts`, `endMonths`, points, milestones, `ssa`) are not recomputed from these and do not change.
- When the drawdown is unknown (`lasts` null: no start, or overflow), no draws are reported (empty), exactly as `monthlyCents` is empty.

**The yearly window per point.** A chart point has `monthsAhead = n` (today: 0; an age point: `12 × age − ageMonths`; an `end` point: `E`). Its Source window is the months `t` with `n ≤ t < min(n + 12, E)` that also satisfy `F ≤ t` (draws before `F` are 0, so this is automatic).
- `today` point: months `0 .. 11` clipped to `[F, E)`. If `F` falls inside the window (retirement age not a whole year ahead), only months from `F` count.
- `age` point: its next 12 months, clipped at `E`. The last such window can be shorter than 12 (partial year); it uses only the months left.
- `end` point (and any point with `n = E`): the window is empty. No Source section. (At an `end` point the money is gone; at age 100 the cap is reached.)
- A point whose whole window lies before `F` has no draws: no Source section.
- The "next N months" hint on the section is N = `min(n + 12, E) − n` (the window length, not the number of spending months), so "next 12 months" for a full window, "next 4 months" for a partial one, "next 1 month" at one.

**Yearly amounts and shares (rounding).**
- Per source line, the year's amount = the sum over the window of that source's unrounded monthly amounts, rounded ONCE to whole cents (half away from zero). No per-month rounding.
- A line is **shown** only when its once-rounded amount is at least 50 cents, i.e. its whole-dollar display is at least 1. A line that would display as zero is hidden. If no line is shown, there is no Source section (this also covers spend 0, where every amount is 0).
- Percentages: let `B` be the sum of the SHOWN lines' once-rounded cent amounts. Each shown line's exact share is `amount / B × 100`. Take the floor of each. The remainder to reach 100 is handed out one point at a time to the lines with the largest fractional parts. Fractional parts that differ by less than 1e-9 are ties, and ties go in the fixed order 401k, Social Security, Other investments, Uncovered. The shown percentages always add to exactly 100. A shown line may read `0%` (a $1 line in a very large year); that is accepted (Q4). Division by zero never happens because a section with no shown line is not drawn.
- Amounts are displayed in whole dollars (the existing `Intl` formatter); the displayed amounts need not add to a displayed total, and no Source total is drawn.

**Display rules.**
- **Section order:** point heading (unchanged), `Balances`, `Source`, then the existing Social Security line (Q5).
- **Balances** lists, in this order, `401k` then `Other investments`, each only when its once-rounded balance cents is at least 50 (displayed ≥ 1 dollar). The 401k and other values are the point's existing per-pool integer cents (RT8): other = total − 401k. A point where neither pool shows has a Balances section holding only `Total` with the zero value (this occurs at the `end` point), so the tooltip is never empty.
- **Total stays in Balances** (decision, Q1): shown, last, when two pool lines are shown. With exactly one pool line shown, Total is not shown, because it would repeat that line. With none shown, Total is the one line (value 0). The existing `Total` word remains in the chart source (RT8-U6 pins it).
- **Single pool:** one band, one Balances line, named for the pool that holds the money (`401k` or `Other investments`). The old "Projected" line is gone from the tooltip. This needs the pool amounts on every point, not only when two bands are drawn; the chart still draws one series and no legend when `split` is null.
- **Source order:** `401k`, `Social Security`, `Other investments`, `Uncovered` (the owner's order, with Uncovered last), each only when shown.
- **No spend (spend null):** Balances only, no Source. The balances are each pool grown (RT1/RT8 rule 8).
- **Spend 0:** Balances, no Source (every amount 0).
- **Before the retirement age:** Balances, no Source for a point whose window lies before `F`.
- **Unknown drawdown (overflow):** the only point is today; Balances from the start reading; no Source.
- **Social Security line (existing):** `Social Security: … a year (… a month)` stays byte-for-byte, after Source, only on points that carry `ssa`. It shows the full benefit; the Source line shows the covered part, which can be less (a benefit above the spend). That difference is intended.
- **Colours:** 401k violet (`LANDSCAPE_HEX.capital`), Other teal, Social Security the existing blue `SSA`, Uncovered `UNCOVERED_TEXT` amber. Text 12 px. Percent sits on the same row as its amount.
- **Phone (390 px):** the tooltip body is at most 300 px wide, every row (name, amount, percent) is on one line with no wrapping or ellipsis, for the longest case (all four Source lines, 8-digit amounts, `100%`), and its box lies entirely inside the viewport (left ≥ 0, right ≤ 390) at the first, middle and last point. The page does not gain a horizontal scroll (`document.scrollWidth` equals `clientWidth`).
- **Testability:** the tooltip body (given a point and the chart's `split`) must be a pure piece that a test can render with `renderToStaticMarkup` without Recharts hover, since a hover cannot be simulated headlessly in a unit test. The implementer may add ONE new source file under `apps/web/lib/` or `apps/web/components/charts/` for it.

**Additivity proof (RT1–RT9 outputs stay identical).**
1. BEFORE any source edit, at clean `0b3213e`, the implementer writes and runs a throwaway generator that records the full `projectRetirement` result for at least 30 fixed input sets, and the full `buildRetirementView` result for at least 12 fixed settings/readings sets, into one committed JSON fixture `apps/web/lib/domain/retirementDraws.baseline.fixture.json` with a top-level `"baseSha": "0b3213e"`. The input sets must include: every RT8 worked example X1–X11 and every RT9 scenario S1–S9 used by the existing tests; no spend; spend 0; a null start; an overflow start; a gap that a benefit closes early; a benefit equal to, and greater than, the monthly spend; a claim before `F`; a claim after depletion; both ages passed; one pool only (K only, O only); both pools null versus 0.
2. After the change, a test strips ONLY the new keys (named in the test header; on `drawdown` and on view points) and deep-equals the result against the fixture. It also asserts the stripped key list is non-empty and that the fixture itself does not contain those keys, so a stub that adds nothing, or that strips everything, fails.
3. The full existing RT1–RT9 test ids still run and pass (acceptance #3, #7).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `tsc` runs with `--incremental false` | **yes** | n/a | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` prints `exit=0` before the change | filled at G0 |
| T2 | Baseline unit tests pass; no RT10 ids exist; record the baseline id count `N0` | **yes** | n/a | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee "$TMPDIR/rt10-base.txt" \| grep -E "^ +Tests "; grep -c "RT10-" "$TMPDIR/rt10-base.txt"; grep -oE "RT[1289]-[PU][0-9]+" "$TMPDIR/rt10-base.txt" \| sort -u \| wc -l)` prints a passing `Tests` line, then `0`, then `N0` (record in GATES.md) | filled at G0 |
| T3 | No dataless iCloud placeholders under the touched trees | **yes** | n/a | `find apps/web/lib apps/web/components apps/web/app/retirement packages/contracts -flags +dataless \| wc -l` prints `0` | filled at G0 |
| T4 | HEAD is `0b3213e` or a descendant with the same retirement files; the baseline fixture does not exist yet | **yes** | n/a | `git log -1 --format=%h; git diff --stat 0b3213e -- apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l; ls apps/web/lib/domain/retirementDraws.baseline.fixture.json 2>&1 \| tail -1` prints a hash, `0`, and a "No such file" line | filled at G0 |
| T5 | Known pre-existing failures measured on clean HEAD | **yes** | n/a | `(cd apps/web && npx vitest run app/api/v1/travel/travelPage.test.ts; echo "exit=$?")` and the `travelYear.test.ts` result under the integration config; record both | filled at G0 |
| T6 | Headless phone harness for the 390 px probe | **yes** (evidence only) | copy `apps/web/scripts/screenshots.mjs`; `allowedDevOrigins` set; `rm -rf apps/web/.next/dev` first | `test -f apps/web/scripts/screenshots.mjs; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T7 | A database | **NO** | no route, store or migration is touched; no command below reads `DATABASE_URL` | n/a | n/a |
| T8 | Network, a live Plaid call, a wall clock, the dev database | **NO** | no command may need any; "today" is the literal `2026-12-30` | n/a | n/a |

## Acceptance commands
All tests are pure unit tests with fabricated data. The implementer EXTENDS `apps/web/lib/domain/retirementProjection.test.ts` (ids `RT10-P1`…) and `apps/web/lib/retirementUi.test.ts` (ids `RT10-U1`…). Test titles begin with their id. The domain test header and the UI test header must map each fact below (K draw, SSA covered, O draw, Uncovered, per-point source amounts, per-point pool balances, shares, the "next N months" count) to the field that carries it. `N0` is the count recorded by T2. Run all vitest commands from `apps/web` as shown.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npx eslint apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/components/charts/RetirementProjectionChart.tsx; echo "exit=$?"` (slow: run it in the background, `... > "$TMPDIR/rt10-eslint.txt" 2>&1 &`, then read the file and its exit line) | `exit=0`, and any new file the implementer added is appended to the file list |
| 3 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee "$TMPDIR/rt10-unit.txt" \| grep -E "^ +Tests "; grep -oE "RT10-P[0-9]+" "$TMPDIR/rt10-unit.txt" \| sort -u \| wc -l; grep -oE "RT10-U[0-9]+" "$TMPDIR/rt10-unit.txt" \| sort -u \| wc -l; grep -oE "RT[1289]-[PU][0-9]+" "$TMPDIR/rt10-unit.txt" \| sort -u \| wc -l)` | `Tests` line passed with no `failed`; RT10-P count at least `14`; RT10-U count at least `11`; the RT1/RT2/RT8/RT9 id count is at least `N0` |
| 4 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| grep -cE "✓.*RT10-(P(1[0-4]\|[1-9])\|U(1[01]\|[1-9]))( \|$)")` | at least `25` (one passing line per id) |
| 5 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/_/g,''); const need=['3000000','5000000','8000000','2400000','2600000','3200000','600000','200000','800000','1800000','1200000','3600000','1000000','1400000','10000000','11000000','400000','500000','1264650','1416408']; const miss=need.filter(n=>!s.includes(n)); console.log(miss.length?'MISSING '+miss.join(','):'all-present'); process.exit(miss.length?1:0)" apps/web/lib/domain/retirementProjection.test.ts` | prints `all-present`, exit 0 (the hand-checked literals of Z1–Z9 are in the domain test file, so a test that computes its own expectations from the implementation cannot stand in) |
| 6 | `node -e "const f=JSON.parse(require('fs').readFileSync('apps/web/lib/domain/retirementDraws.baseline.fixture.json','utf8')); const a=Array.isArray(f.projection)?f.projection.length:Object.keys(f.projection).length; const b=Array.isArray(f.view)?f.view.length:Object.keys(f.view).length; const raw=JSON.stringify(f); console.log(f.baseSha, a, b, /monthlyDraws\|draws/i.test(raw)); process.exit(f.baseSha==='0b3213e'&&a>=30&&b>=12?0:1)"` | first token `0b3213e`, `a >= 30`, `b >= 12`, exit 0. The fixture records the base commit and enough input sets. (Whatever key the implementer chooses for the new draws is named in the test header and asserted absent from the fixture by RT10-P1, so this command's regex is a courtesy, not the proof.) |
| 7 | `git diff -U0 0b3213e -- apps/web/lib/domain/retirementProjection.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| wc -l; git diff -U0 0b3213e -- apps/web/lib/retirementUi.test.ts \| grep -E '^-[[:space:]]*(expect\|it\(\|describe\()' \| wc -l` | `0` then `1`. In the UI test file exactly one removed assertion is allowed: the RT1-U1 line `expect(src).toMatch(/<Tooltip[\s\S]*?formatter=/);` may be replaced by one that accepts `content=` (every tooltip now needs a custom body). Any other removed or edited RT1–RT9 assertion is a defect. The edit is listed in GATES.md. |
| 8 | `grep -oE "<ReferenceLine\b" apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l; grep -c "ResponsiveContainer width=\"100%\" height={260}" apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "fetch(" apps/web/components/charts/RetirementProjectionChart.tsx` | `3`, then `1`, then `0` |
| 9 | `grep -c "Balances" apps/web/components/charts/RetirementProjectionChart.tsx apps/web/lib/*.ts \| grep -v ":0"; grep -rc "Uncovered" apps/web/components/charts/RetirementProjectionChart.tsx; for w in "Other investments" "401k" "Total" "Social Security"; do grep -c "$w" apps/web/components/charts/RetirementProjectionChart.tsx; done` | at least one file lists `Balances`; `Uncovered` count at least `2` (the band label and the Source line may live in the chart file or the new helper; if it lives in the helper, grep the helper instead and record it); each of the four words at least `1` |
| 10 | `grep -nE "new Date\(\|Date\.now\(" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts \| wc -l` | `0` |
| 11 | `git ls-files -mo --exclude-standard \| grep -vE '^(apps/web/lib/domain/retirementProjection(\.test)?\.ts\|apps/web/lib/retirementView\.ts\|apps/web/lib/retirementUi\.test\.ts\|apps/web/components/charts/RetirementProjectionChart\.tsx\|apps/web/lib/domain/retirementDraws\.baseline\.fixture\.json\|plan/)' \| wc -l` | `0` or `1`. At most ONE extra file is allowed (the testable tooltip helper, under `apps/web/lib/` or `apps/web/components/charts/`); record its path in GATES.md. Any contract, migration, store, route, form, page, sidebar or registry edit fails. |
| 12 | `git ls-files -mo --exclude-standard \| grep -vE "\.(png\|ico\|svg)$\|^plan/" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in any changed tracked file, including the fixture and tests) |
| 13 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 14 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")` | `exit=0` |
| 15 | `npm run build; echo "exit=$?"` | `exit=0` |
| 16 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files`/`Tests` against the GATES.md baseline plus the new cases. Tolerated ONLY if they also fail on clean HEAD, with the T5 measurement pasted: the seven `travelYear.test.ts` failures (H-PL4-a, integration config), `travelPage.test.ts` TB-P3/TB-P7/TB-P10 (H-TR1u-a, H-RT3-a), `yearEndMoves.test.ts` on the 1st of a month, a `loyaltyRedemptions.test.ts` timestamp containing `22.22`, and source-scan timeouts under load (re-run once). |

Command 4's regex is written for `vitest --reporter=verbose` lines of the form `✓ <file> > <describe> > RT10-P1 …`; the implementer checks it matches on their output and, if the reporter prints the id elsewhere in the line, adjusts only the pattern, never the threshold.

### Worked examples (fabricated; today = `2026-12-30`; all amounts in integer cents; spend per year, `W` per month)
All use growth 0 and inflation 0 unless stated. `ageMonths` is 720 for birth 1966-12 (age 60.0), 744 for birth 1964-12 (age 62.0), 714 for birth 1967-06 (age 59.5). Each is a named test and its literals are asserted by acceptance #5. "Balances" and "Source" list the SHOWN lines.

**Z1: other investments first, then the 401k, a partial last year.** Birth 1966-12, retirement 60, withdrawal 62, K0 = 3,000,000, O0 = 5,000,000, spend 2,400,000 (`W = 200,000`). `F = 0`, `V = 24`, `T = E = 40`. No gap, no SSA. Points: today (age 60), 61, 62, 63, and an `end` point at `t = 40`.
- Today (`n = 0`, window `t = 0..11`): O pays 200,000 each month = 2,400,000. Balances: 401k 3,000,000; Other 5,000,000; Total 8,000,000. Source (next 12 months): Other 2,400,000, 100%.
- Age 61 (`n = 12`): Balances 401k 3,000,000; Other 2,600,000 (Total 5,600,000). Window 12..23: O pays 2,400,000 (O(23) = 400,000 covers). Source: Other 100%.
- Age 62 (`n = 24`): Balances 401k 3,000,000; Other 200,000 (Total 3,200,000). Window 24..35: K pays 2,400,000. Source: 401k 2,400,000, 100%. Other pays nothing.
- Age 63 (`n = 36`): Balances 401k 600,000; Other 200,000 (Total 800,000). Window 36..39 (4 months, "next 4 months"): K pays 200,000 at `t = 36, 37, 38` = 600,000, then K is 0 and O pays its last 200,000 at `t = 39`. Source: 401k 600,000 = 75%, Other 200,000 = 25%. The Source amounts add to the Balances Total.
- End point (`n = 40`): Balances: Total 0 only. No Source.
- Wrong answers each rule catches: proportional draw gives Other < 100% at age 61; a full-12-months window at age 63 reads 2,400,000 spent; a Source section on the end point.

**Z2: three sources, equal thirds, percentage rounding.** Birth 1964-12, retirement 62, withdrawal 62, claim age 62 with a typed benefit of 50,000 a month, K0 = 600,000, O0 = 3,000,000, spend 1,800,000 (`W = 150,000`). `F = V = S = 0`. Net `N = 100,000`.
- Today (`n = 0`, window 0..11): K pays 100,000 at `t = 0..5` = 600,000 (K = 0 from `t = 6`); O pays 100,000 at `t = 6..11` = 600,000; SSA covered 50,000 × 12 = 600,000. Source: 401k 600,000, Social Security 600,000, Other 600,000, each exactly one third. Naive rounding gives 33 + 33 + 33 = 99. Required result: 401k 34%, Social Security 33%, Other 33% (the tie goes to the first line in order). Balances: 401k 600,000; Other 3,000,000; Total 3,600,000.
- Age 63 (`n = 12`): Balances: Other only, 2,400,000 (the 401k is 0, hidden; one line shown, so no Total). Window 12..23: O pays 1,200,000, SSA covered 600,000, base 1,800,000. Source: Other 67%, Social Security 33% (66.67 and 33.33: remainders .67 and .33 give 67 + 33).
- Age 64 (`n = 24`): Balances: Other 1,200,000. Window 24..35: O pays exactly 1,200,000 (`O(36) = 0`), so `T = E = 36`. Source: Other 67%, Social Security 33%.
- Age 65 (`n = 36 = E`): Balances: Total 0. No Source.

**Z3: a benefit larger than the spend covers only the spend.** Birth 1964-12, retirement 62, withdrawal 62, claim 62 with a typed benefit of 150,000 a month, O0 = 1,000,000, K null, spend 1,200,000 (`W = 100,000`). Net 0: nothing is drawn from the pool, the pool never depletes, `lasts` is "past 100", `E = C = 456`.
- Every age point from 62 to 99 with a full window: Source: Social Security 1,200,000, 100% (min(150,000, 100,000) × 12). Balances: Other 1,000,000. The pool's draw is 0 and is not a shown line.
- Age 99 (`n = 444`, window 444..455, 12 months). Age 100 (`n = 456 = E`): no Source.
- Wrong answers: Social Security 1,800,000 (the full benefit), or a share above 100%, or the surplus appearing as an Other or 401k line.

**Z4: an RT8 gap (the Uncovered line).** Birth 1966-12, retirement 60, withdrawal 62, K0 = 10,000,000, O0 = 1,000,000, spend 2,400,000 (`W = 200,000`). `F = 0`, `V = 24`; O pays at `t = 0..4` (O(4) = 200,000 equals `W` exactly), O is 0 from `t = 5`; the gap is `[5, 24)`; K is untouched until 24; `T = E = 74`.
- Today (window 0..11): O pays 5 × 200,000 = 1,000,000; Uncovered at `t = 5..11` = 7 × 200,000 = 1,400,000. Source: Other 1,000,000 = 42%, Uncovered 1,400,000 = 58% (41.67 and 58.33: remainders .67 and .33, so Other takes the extra point). 401k and Social Security: none. Balances: 401k 10,000,000; Other 1,000,000; Total 11,000,000.
- Age 61 (`n = 12`, window 12..23): Source: Uncovered 2,400,000, 100%; no other line. Balances: 401k 10,000,000 only (Other is 0, hidden).
- Age 62 (`n = 24`, window 24..35): the gap has ended at `V`; K pays 2,400,000. Source: 401k 100%, no Uncovered. Balances: 401k 10,000,000.
- Age 66 (`n = 72`, `E = 74`, window 72..73, "next 2 months"): Balances 401k 400,000; Source: 401k 400,000, 100%.
- Wrong answers: K drawn in the gap (a 401k Source line at today); Uncovered carried into a later year; a gap month showing as "Other".

**Z4b: the benefit reduces the 401k draw, not the Uncovered shown before it.** As Z4 but with a claim age 62 and a typed benefit of 100,000 a month (`S = 24`).
- Today and age 61: identical to Z4 (the benefit is not yet in force; no Social Security line).
- Age 62 (window 24..35): SSA covered 100,000 × 12 = 1,200,000; K pays the net 100,000 × 12 = 1,200,000. Source: 401k 50%, Social Security 50%. No Uncovered (the gap ended at `V = 24`).

**Z5: nominal dollars with inflation (tolerance example).** Birth 1966-12, retirement = withdrawal = 60, O0 = 10,000,000, K null, growth 0, inflation 1200 bp, spend 1,200,000 (`W(0) = 100,000`). The year's amount is `100,000 × Σ_{j=0..11} q^(12k + j)` with `q = 1.12^(1/12) ≈ 1.0094888` (inflation counts from today, RT2).
- Today (window 0..11): Source: Other ≈ 1,264,650 (±200), 100%. Not 1,200,000.
- Age 61 (window 12..23): Source: Other ≈ 1,416,408 (±200) (the previous figure times 1.12), 100%. Not 1,200,000 and not 1,264,650.
- The independent reference (RT10-P12) matches both to within 1 cent.

**Z6: a window that starts before the first withdrawal.** Birth 1967-06 (`ageMonths = 714`, age 59.5), retirement = withdrawal = 60, O0 = 5,000,000, K null, spend 2,400,000. `F = V = 6`.
- Today (`n = 0`, window 0..11): months 0..5 have no draw. Source: Other 1,200,000 (months 6..11), 100%, hint "next 12 months". Balances: Other 5,000,000.
- Age 60 (`n = 6`): window 6..17, a full 12 spending months. Source: Other 2,400,000, 100%.
- A variant with retirement age 62 (`F = 30`): the today and age-60 windows (to month 17) hold no draw, so no Source section at either.

**Z7: money runs out mid-year (the unpaid part is not Uncovered).** Birth 1966-12, retirement = withdrawal = 60, O0 = 500,000, K null, spend 2,400,000. `F = V = 0`; O pays 200,000, 200,000, then its last 100,000; `T = E = 3`.
- Today (window 0..2, "next 3 months"): Source: Other 500,000, 100%. NOT an Uncovered line (no gap: RT8 edge rule 1). The unpaid 100,000 is in no line. Balances: Other 500,000.
- End point (`n = 3`): Balances Total 0 only.

**Z8: single pool, spend null, spend 0.**
- 401k only (K0 = 4,800,000, O null, as RT8 X4, withdrawal 62, spend 2,400,000): Balances 401k only, no Total. Today window 0..11 is all gap: Source: Uncovered 2,400,000, 100%.
- Other only (O0 only): one band; Balances shows `Other investments` alone; no "Projected" line.
- Spend null (K0 = 1,000,000, O0 = 500,000, growth 1200, RT8 X11): Balances 401k 1,000,000, Other 500,000, Total 1,500,000 today; Total 1,881,600 at age 62; no Source at any point.
- Spend 0: Balances as above; no Source section (all four amounts 0, no divide by zero, no `NaN%`).

**Z9: threshold.** A Source line whose once-rounded amount is 49 cents is hidden; at 50 cents it is shown and the shares are computed over the shown lines only, so they still add to 100. A Balances pool of 49 cents is hidden; at 50 it is shown. (A unit test of the line-selection and share pieces with literal cents.)

### Named test cases
Domain, `retirementProjection.test.ts`:
- RT10-P1 Additivity: the fixture test of "Additivity proof" step 2 over all fixture sets (stripped result deep-equals the baseline; the stripped key list is non-empty; the fixture lacks those keys). NEGATIVE: a result with an altered `monthlyCents` fails it.
- RT10-P2 Z1: per-month K draw, O draw, SSA covered, Uncovered literals at `t = 0, 11, 12, 23, 24, 35, 36, 38, 39`, and 0 outside `[F, E)` (including `t = 40`).
- RT10-P3 Z4 (gap): Uncovered 200,000 at `t = 5..23`, 0 at `t = 4` (equal is covered) and at `t = 24`; K draw 0 for `t < 24`; total over the gap 3,800,000 (19 months × 200,000). NEGATIVE: Uncovered is 0 outside the reported gap.
- RT10-P4 Z2 and Z3 (SSA): covered 50,000 per month through `t = 35`; for Z3 covered 100,000 (not 150,000) and K/O draws 0. NEGATIVE: covered never exceeds `W`; before `F` covered is 0 even for a claim behind today.
- RT10-P5 Z4b: SSA covered is 0 for `t < 24`, 100,000 from `t = 24`; K draw 100,000 from 24; Uncovered 0 from 24.
- RT10-P6 Z7: last month's unpaid 100,000 is in no amount; Uncovered is 0; total of draws = 500,000.
- RT10-P7 conservation: over at least twelve fixed parameter sets (Z1–Z7, X1–X10 shapes, and a long horizon: K0 30,000,000, O0 10,000,000, spend 4,000,000, 700 bp growth, 300 bp inflation, ages 60/65, birth 1966-12), for every month with a draw, `K + SSA + O + Uncovered` equals `W(t)` within half a cent, except the final withdrawing month of an `until` drawdown, where it is ≤ `W(t)` (strictly less in at least one set, so the sample is discriminating). All four amounts are ≥ 0 everywhere.
- RT10-P8 consistency with the existing outputs: for every set, the pools implied by the draws match `monthlyK401Cents` and `monthlyCents`: `monthlyCents[t+1]` equals the once-rounded `(K + O − payK − payO) × g`, as recomputed in the test from the draw arrays and the start. (A stub that returns zeros fails.)
- RT10-P9 gap alignment: Uncovered is nonzero exactly for the months of `drawdown.gap`; with a benefit that closes the gap early (the RT9 shape), it is 0 from `gap.endMonths` on.
- RT10-P10 unknown drawdown (overflow start), no start, spend null: no draws; nothing thrown; the result otherwise equals today's.
- RT10-P11 empty and boundary: spend 0 gives all-zero draws; start 0 with a spend gives no draws (`T = F`); a month index exactly at `E` has no draw.
- RT10-P12 independent reference: an in-test iteration written independently (plain doubles, no closed form) reproduces every month's four amounts to within 0.01 cent for the parameter sets of P7, including Z5's inflation case; `T` and the gap are identical.
- RT10-P13 yearly sums (tests the view's input): for Z1, Z2, Z4, Z6 and Z7, the sums of the draw arrays over each window equal the Source literals above.
- RT10-P14 spend and benefit changes: the 401k is never charged before `V` (K draw 0 for `t < V` in every set); SSA covered at month `t` equals `min(typed, spend/12) × inflation^(t/12)` for `t ≥ max(S, F)`.

View and chart, `retirementUi.test.ts` (accounts built with subtype `'401k'` and `'brokerage'` and null; fabricated `zqrt10_` ids; the view called with `accounts` and `readings`):
- RT10-U1 Additivity: the view fixture test (stripped point keys; stripped result deep-equals the baseline for the 12+ sets); `split`, `gap`, `markers`, `domain`, `headlines` unchanged.
- RT10-U2 Z1 per-point: the points carry, for each of today, 61, 62, 63, `end`, the pool balances and the source amounts of the literals above (in cents or dollars, as the view's convention, stated in the header), and the window length (12, 12, 12, 4, none).
- RT10-U3 Z2: the shares 34/33/33 at today and 67/33 at 63 and 64; the shown percentages add to 100 for EVERY point of every example (loop, not a few cases). NEGATIVE: naive rounding (33/33/33) fails.
- RT10-U4 Z4: Source today is Other 42 / Uncovered 58; age 61 is Uncovered 100 only; age 62 is 401k 100 only; Balances at 61 is 401k only (no Total).
- RT10-U5 Z3: Social Security 100%, amount 1,200,000, never 1,800,000; age 100 has no Source; the SSA yearly line is still present and unchanged on every point with a benefit (`p.ssa` literals as before).
- RT10-U6 hide rules: no spend (Z8 X11 values), spend 0, before `F` (Z6 variant), `end` point, unknown drawdown: no Source section; Balances still present; the `end` point has only `Total` with value 0; Z9's 49/50-cent thresholds for both sections.
- RT10-U7 Balances composition: two pools shown gives 401k, Other, Total in that order; one pool shown gives that line alone with no Total; neither shown gives Total alone; single-pool views (`split` null) still carry the one pool's balance and name it correctly; the Other value is total minus 401k to the cent.
- RT10-U8 tooltip body markup (a static render of the pure body with fabricated points, header names it): headings `Balances` and `Source`; order Balances, Source, then the Social Security line; line order 401k, Social Security, Other investments, Uncovered; each Source row has the amount and `N%` on one row; the hint reads `next 12 months` / `next 4 months` / `next 1 month`; the existing Social Security sentence is unchanged; for a point with no Source, the word `Source` is absent from the markup (NEGATIVE).
- RT10-U9 chart source: still `stackId="split"`, `ReferenceArea`, `Uncovered`, `Other investments`, `401k`, `Total`, `Social Security`, font size 12, `ResponsiveContainer ... height={260}`, no `fetch(`, exactly three `<ReferenceLine`, the four pinned label positions, and no new colour constant other than reuse of the existing ones.
- RT10-U10 width discipline (source scan of the body): a bounded max width of at most 300 px, no `truncate`, no `overflow-hidden` on rows, every row marked as non-wrapping; no fixed width wider than the 390 px viewport.
- RT10-U11 RT5/RT8/RT9 existing cases still pass unmodified (acceptance #3, #7), including the RT8-U3 per-point "bands add to the total to the cent" and RT9-U5.

## Negative controls
Each rule names the wrong behaviour that must fail a named test. The reviewer applies each mutation and expects the named test to go red.

| # | Rule | Mutation that must fail | Asserted by |
|---|---|---|---|
| 1 | Existing outputs are byte-identical | any change to `monthlyCents`, `gap`, `lasts`, points, headlines, markers, domain | acceptance #3, #7; RT10-P1, RT10-U1 |
| 2 | The fixture proof is real | a fixture generated after the edit, or a test that strips nothing / everything | RT10-P1, acceptance #6 (`baseSha`, set counts) |
| 3 | SSA counts only what covers the spend | the full benefit counted (Z3: 1,800,000 or a share above 100%) | RT10-P4, RT10-U5 |
| 4 | No SSA before the first withdrawal | benefit months before `F` counted (Z6 variant, a claim behind today) | RT10-P4, RT10-P7 |
| 5 | The 401k is never shown paying before the withdrawal age | a K line in a gap or phase-2 window (Z4 today) | RT10-P3, RT10-P14, RT10-U4 |
| 6 | Uncovered appears only in RT8 gap months | an Uncovered line in Z7 (money simply runs out), or after `gap.endMonths` | RT10-P3, RT10-P6, RT10-P9 |
| 7 | The window is the 12 months starting at the point, clipped at `E` | a window of 11 or 13 months, or a full 12 months at the partial age 63 (Z1) | RT10-P13, RT10-U2 |
| 8 | A point at `E` has no Source | a Source on the `end` point or age 100 | RT10-U6, RT10-U8 |
| 9 | A window wholly before `F` has no Source; the today window clips at `F` | draws counted before `F` (Z6: 1,200,000 not 2,400,000) | RT10-P13, RT10-U6 |
| 10 | Amounts are nominal (inflated) dollars of that year | today's dollars used (Z5 age 61 = 1,200,000) | RT10-P12, RT10-U2 |
| 11 | One rounding per line per window | per-month rounding (a Z5 sum off by cents), or percentages from rounded dollars | RT10-P12, RT10-U3 |
| 12 | Shares add to exactly 100, ties in the fixed order | naive rounding (Z2: 99), ties to the wrong line, a share over the unshown lines | RT10-U3 (all points) |
| 13 | Lines under 50 cents are hidden and excluded from the base | a "0" line shown, or a 49-cent line in the base | RT10-U6 (Z9) |
| 14 | No Source with spend null or 0, no divide by zero | `NaN%`, `Infinity`, a section with no lines | RT10-U6, RT10-U8 |
| 15 | Balances shows only pools above zero | a $0 line, a 401k line in Z4 age 61 | RT10-U7 |
| 16 | Total only with two Balances lines (or alone at zero) | Total repeating a single line, or Total missing with two lines | RT10-U7 |
| 17 | A single-pool point still carries and names its pool | "Projected" left in, or the pool unnamed | RT10-U7, RT10-U9 |
| 18 | Other balance = total − 401k band | other rounded separately (a cent off) | RT10-U7, RT8-U3 |
| 19 | The Social Security sentence is unchanged and last | reworded, moved, or dropped | RT10-U8, RT10-U5 |
| 20 | No new ReferenceLine; pinned strings stay | a fourth `<ReferenceLine` | acceptance #8, RT10-U9 |
| 21 | Phone width | tooltip wider than 300 px or off-screen at 390 | RT10-U10, probe evidence |
| 22 | No file outside the named set (and at most one helper) | contract, migration, store, route, page, form edit | acceptance #11 |
| 23 | No real figure | a currency-looking number in a changed file | acceptance #12 |
| 24 | RT1–RT9 assertions kept | any removed or edited assertion except the one RT1-U1 line | acceptance #7 |

## Evidence required
- The printed output of the pure function and the view for Z1, Z2, Z4, Z4b and Z5: per-point balances, per-source amounts, shares, window length, and, for Z5, the independent reference's figures beside them. Pasted in GATES.md.
- The `Tests` and `Test Files` lines of acceptance #3 and #16, each with before/after counts, and `N0` from T2.
- The T5 measurement of the known failures on clean HEAD, so any tolerated failure is shown to be pre-existing.
- The output of acceptance #7 and the GATES.md note of the one allowed RT1-U1 edit.
- The base-fixture regeneration: the reviewer runs the generator against a throwaway `git worktree` of `0b3213e` (not the working tree), and diffs its JSON against the committed fixture. The result must be identical. The list of removed non-comment source lines in `retirementProjection.ts` and `retirementView.ts` (`git diff -U0 0b3213e -- <file> | grep -E '^-[^-]'`) is pasted and each is justified as moved or renamed, not changed in meaning.
- Headless screenshots, shrunk with `sips -Z 900`, against a scratch database with fabricated accounts only (one 401k-subtype and one brokerage account), using the copied `screenshots.mjs`: desktop and 390 px, tooltip open at (a) a Z4-shaped gap point, (b) a Z2-shaped point with all of 401k, Social Security and Other, (c) a Z1 age-63 partial window, (d) the `end` point, (e) a no-spend page. At 390 px for each: the tooltip box is inside the viewport at the first, middle and last point; `document.scrollWidth` equals `clientWidth`; no row wraps. None may show a real balance.
- A statement of how many ties and how many months in the parameter sets had `Σ(four amounts) < W(t)` (the discriminating-sample check of RT10-P7).

## Failure modes to test
- **Sign:** none expected, nothing is negated; check that SSA covered is never negative when the benefit is 0 or null, and Uncovered is never negative from float dust (clamp).
- **Double counting:** SSA counted both as covered and as a reduction of a pool draw; Uncovered counted on top of Other when O pays part of a gap month (the month's uncovered is `N − payO`, not `N`); the K draw and O draw in a partial phase-3 month both counted (that is correct) but with O charged the full `W`.
- **Gross vs net:** the percentage base being the benefit-inflated `W` for months where the benefit is not in force; SSA covered computed as `min(benefit, W)` instead of `min(benefit, spend/12)` inflated (the same after inflation, but a version that inflates the benefit separately gives a different value).
- **Window off by one:** 11 or 13 months; the window starting at `n + 1`; the partial year using 12; the `end` point showing a Source; age 100 showing a Source; `E` itself counted as a withdrawing month; the today window ignoring `F`.
- **Gap boundary:** Uncovered at `t = V` or at the month the benefit closed the gap; a one-cent shortfall (RT8 X9 rule: a gap month only from half a cent) shown as a $0 Uncovered line.
- **Rounding:** per-month rounding; percentages from displayed dollars; percentages not adding to 100 (99 or 101); a hidden dust line left in the base; `-0`; ties resolved by array order of the implementation rather than the stated order; float ties (33.333… versus 33.333…4) broken randomly.
- **Null vs 0:** a pool with no reading shown as a "$0" line; both pools null drawing a Balances section; spend null drawing a Source; spend 0 drawing "0%".
- **Empty / extreme:** no accounts (`accounts` omitted: all Other); a reading whose account is not in the choices (Other); an overflow start; a benefit larger than the spend; a claim age behind today; a claim after depletion (no SSA line, since no month is spent after it); start 0.
- **Additivity:** a new field leaking into an existing key's value; `drawdown` gaining a key on a no-spend result (RT1 deep-equal needs the key absent, not undefined); the points of the unknown-drawdown result gaining draws.
- **Order/ties in state:** the draws indexed by a different `t` than `monthlyCents` (an off-by-one makes every year shift by a month).
- **Copy/layout:** `Balances` and `Source` headings hidden when empty but their divider left; the hint saying "12 months" on a partial year; the tooltip overflowing the right edge at the last point on a phone; rows wrapping (amount and percent on separate lines); the tooltip taller than the plot and clipped; colours not matching the bands (401k violet, Other teal).
- **Scope:** an edit to the page, a contract, a new dependency; the legend or bands changing; a hover requiring a fetch.
- **Time:** the JS clock used; the day of the month read.
- **Privacy:** a real figure, a real account name or a real birth date in a test, fixture, comment, screenshot or commit message.

## Open questions for the owner (proposed defaults; the spec states them, the owner may correct at G0)
- **Q1. Does Total stay in Balances?** Default: yes, last, but only when two pool lines show; with one pool it would repeat that line, so it is dropped; with none (the `end` point) it is the only line.
- **Q2. Window.** Default: the 12 months starting at that point; a partial last year uses the months left; the `end` point and age 100 have no Source; the today point clips at the first withdrawal month. The hint reads "next N months".
- **Q3. A month where the money simply runs out.** Default: the unpaid part is in no line, and it is NOT "Uncovered" (only an RT8 gap, where the 401k is held back, is Uncovered). Alternative: show it as Uncovered. The percentages are of the amounts shown, not of the full spend, in that last month.
- **Q4. A line that rounds to under a dollar.** Default: hidden when its once-rounded amount is under 50 cents. A shown line may still read `0%` in a very large year. Alternative: `<1%`, which would break "adds to 100".
- **Q5. The existing Social Security line** (`Social Security: … a year (… a month)`). Default: kept, byte-for-byte, after Source. It shows the whole benefit; Source shows only the covered part.
- **Q6. Order and wording.** Default: sections `Balances` then `Source`; Balances order 401k, Other; Source order 401k, Social Security, Other investments, Uncovered. This replaces today's Other-before-401k order in the tooltip (the legend is unchanged).
- **Q7. Amounts in Source are nominal (inflated) dollars of that year, in whole dollars,** like the balances beside them. Alternative: today's dollars. Default: nominal.
- **Q8. No spend and spend 0:** Balances only, no Source (nothing is spent). Default: yes.

## Rollback
Revert the commit (`git revert <sha>`). There is no migration and no data written, and the stored settings are untouched, so nothing needs restoring. After the revert `/retirement` returns to RT9c's tooltip (Other, 401k, Total, and the Social Security sentence). The baseline fixture file is removed with the commit.
