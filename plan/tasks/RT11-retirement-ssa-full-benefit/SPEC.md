# RT11-retirement-ssa-full-benefit — Retirement: Social Security counted in full, surplus saved, one SSA figure everywhere
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-31, decisions D1–D3 in ITEM.md, fixed). Builds on RT8 `d253c70`, RT9 `87031d6`, RT9c `0b3213e`, RT10 `f0f672c`. Base for every "unchanged" claim below: commit `f0f672c`. The RT10 baseline fixture (`baseSha` `0b3213e`) is the byte reference for inputs with no benefit in force.
**Status:** FROZEN (G0 2026-12-31)
**Author:** spec-writer
**Tier:** Full (BUILD.md A8): projection money arithmetic changes (a surplus deposit supersedes RT9's "no deposit" rule). No contract, migration, route or store change is expected (see "Contracts touched" for the stop rule).

## Goal
Today a Social Security benefit only lowers the monthly withdrawal. A benefit larger than the monthly spend is floored at zero, the surplus vanishes, and the tooltip's Source line shows only the part that covered the spend (RT10 N6: Source reads one figure, the "a year" sentence another). After this task:

1. **Surplus saved.** From the first month that a benefit is in force and money is being spent (`t >= max(S, F)`), a benefit larger than that month's spend has its surplus added to Other investments at the start of the month. Balances, the chart, the bands and "Lasts" follow from it.
2. **Order unchanged (RT8).** The benefit covers the spend first. Then, before the withdrawal age, Other pays the rest and the 401k stays closed (RT8 gap rule). From the withdrawal age the 401k pays first, then Other.
3. **One SSA figure per chart point.** The tooltip's Source "Social Security" line, the sentence "Social Security: … a year (… a month)" and the SSA track under the chart all show ONE number. That number is the FULL benefit (not the part that covered the spend) summed over the window of months that STARTS at that point. The 401k, Other and Uncovered Source lines stay the net draws, and the percentages stay shares of the shown lines, adding to exactly 100.

## Non-goals
Each is something an implementer would plausibly reach for. The reviewer enforces them as defects.
- No change to the withdrawal order, the RT8 gap definition, depletion rule, the cap at age 100, growth, inflation, the rounding rule, the "Lasts" card, the "Uncovered from age A to B" line, the Claims SSA marker rules, or any headline. A surplus is never added to the 401k pool, even after the withdrawal age.
- No taxes on benefits, no cost-of-living rise different from the spend's inflation, no spousal or survivor benefit, no early-claim reduction, no "full retirement age" logic. The benefit is still the amount typed for exactly the claim age.
- No change to the form, the settings, the stored values, the contract, a migration, a route, the store, the page `app/retirement/page.tsx`, the Sidebar, or the gift-surface registry. If one seems needed, STOP and report.
- No new setting, control, fetch, dependency, push or alert.
- No new `<ReferenceLine` (RT1-U1 and RT9-U9 count exactly three); no change to the legend, the stacked bands, the gap band, the axis, the 260 px height or the SSA track's 32 px height.
- No change to the 50-cent display threshold (`TIP_LINE_MIN_CENTS`), the share rounding rule or tie order, the Balances rules, or the Source order (401k, Social Security, Other investments, Uncovered).
- No deposit before the retirement age (default 2). No revival of a drawdown whose total has already reached 0 (default 6).
- No change to the fixture file `apps/web/lib/domain/retirementDraws.baseline.fixture.json`. It stays byte-identical and keeps `"baseSha": "0b3213e"`.
- No rounding of the surplus, the benefit or the draws per month. They stay unrounded doubles, like the pools.
- No real-looking ledger figure anywhere (AGENTS.md). Tests state amounts as numbers (integer cents), never as `$`-prefixed strings. This spec states fabricated amounts in integer cents on purpose.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| none | `RetirementDrawdown`, `RetirementMonthlyDraws` and `RetirementChartPoint` are view/domain types under `apps/web/lib`, not shared contracts; new or re-meant fields on them are local. `packages/contracts/retirement.ts` is read only. | none |
| migrations, `db/schema.sql` | none | none |

STOP RULE: if the implementer believes a contract, migration, store or route change is needed, stop and report instead of making it.

## Conventions this task must honor

**Sign and units.**
- Every amount is a non-negative number of cents. The spend is a positive magnitude in today's dollars, YEARLY. The monthly spend is `m = spend / 12`. The benefit `b` is the positive MONTHLY cents typed for exactly the stored claim age, today's dollars (RT9).
- The surplus is a positive deposit into the Other pool. A withdrawal reduces a pool. Nothing is negated. No pool, band, total or tooltip line is ever negative (clamp float dust at 0). A deposit never makes a pool smaller.
- A benefit is IN FORCE exactly as in RT9: a claim age, a typed amount for that age that is above 0, and a spend that is not null (a spend of 0 counts as set). Otherwise every figure is RT10's byte for byte.

**Rounding.** Nothing is rounded per month. `m`, `b`, the net, the surplus and both pools are carried as unrounded doubles. Only a REPORTED value is rounded once, half away from zero, clamped at 0, never `-0`. The SSA window figure is the sum of the unrounded monthly benefits, rounded once. The point's monthly SSA figure is rounded once more from that already-rounded sum, as stated in default 4. Percentages are over once-rounded cent amounts (RT10).

**Landscape and exclusions.** `capital` only. `hidden` and `exclude_from_budget` do not apply: no transaction is read.

**Null semantics.** A null claim age, a null amount for the chosen age, a typed 0, or a null spend means "no benefit in force". Nothing falls back to a neighbouring age. A null spend means no drawdown at all (RT1). A figure that does not exist is absent, never 0: a point with no SSA window has no `ssa`, no SSA sentence and no Source SSA line.

### The model, fully stated (extends RT8, RT9, RT10; everything not stated here is theirs)
`t` is whole months from today (`t = 0` this month). `F`, `V`, `S`, `C`, `E`, `g`, the pools `K` and `O`, the reported total and the gap are as in RT8/RT9/RT10. Let `f(t) = (1 + inflation)^(t/12)`.
- `W(t) = m × f(t)`. The benefit of month t is `B(t) = b × f(t)` for `t >= S`, else 0 (inflated from TODAY, not from the claim month, RT9).
- Net due after the benefit, unchanged from RT9: `N(t) = max(0, m − b) × f(t)` for `t >= S`, else `W(t)`.
- **Surplus (new): `D(t) = max(0, b − m) × f(t)` for `t >= max(S, F)`, else 0.** Both are subtracted in today's dollars BEFORE inflating, like the net, so a benefit exactly equal to `m` gives exactly 0 (no float dust), and a benefit one cent above `m` gives a surplus of one cent × `f(t)`.
- `N(t)` and `D(t)` are never both positive. From `max(S, F)` on, if `b > m` then `N = 0` and `D > 0` in every month; if `b <= m` then `D = 0`.
- Month `t >= F`, in this order. The first step is unchanged and is the only check on the pools:
  1. **Check.** The reported total is tested for depletion and the cap, exactly as before. A reported total of 0 at `t >= F` is depletion at `t` and ends the loop BEFORE any deposit (default 6). So is `t >= C`.
  2. **Pay** `N(t)` from the pools: phase 2 (`F <= t < V`) `payK = 0`, `payO = min(O, N)`; phase 3 (`t >= V`) `payK = min(K, N)`, `payO = min(O, N − payK)`. (RT8/RT9.)
  3. **Deposit** `D(t)` into O (new): `O' = O − payO + D(t)`. At most one of `payO` and `D` is non-zero.
  4. **Grow** both pools by `g`: `K(t+1) = (K − payK) × g`, `O(t+1) = (O − payO + D) × g`. So a deposit made at the start of a month earns that month's growth.
- Before `F` nothing is withdrawn and nothing is deposited (default 2): the benefit months before `F` are not banked. The pools up to `F` are the RT1 closed form, so "At <retirement age>" and every figure up to `F` cannot move.
- The reported total is the unrounded `K + O` rounded once. The 401k band is `K` rounded once. The Other band is the total minus the 401k band, so a deposit shows up in Other and the two bands add to the total to the cent.
- **Depletion, "Lasts", gap, the cap.** The depletion test, `E = min(T, C)`, "past 100", the gap definition, the gap end (the first non-gap month, which is `max(S, F)` when the net becomes 0 there, else `V`) and the one-run rule are unchanged. They are decided on the same quantities as before, and a deposit does not change them (see "Why these stay equal").
- **Overflow.** A reported total beyond `Number.MAX_SAFE_INTEGER` at any instant up to `E` still makes the whole drawdown unknown (`lasts` null, no points past today, empty draws). A surplus can push a total over that bound where RT10 stayed under it. Then the result is the unknown drawdown, never a damaged figure.

**Why these stay equal (and what a test can rely on).** With `b > m` the net is already 0 from `max(S, F)` on, exactly as in RT9, so the pools are never charged after that month and no withdrawal ever depletes them. Therefore, for the same input, RT11 and RT10 report IDENTICAL `lasts`, `endMonths`, `gap`, `ssa` (the in-force object), `monthlyK401Cents` (the 401k never receives a deposit), `retirement` and `firstWithdrawalMonths`, and identical `k401`, `other`, `uncovered` draw arrays. Only `monthlyCents` (and the points' and withdrawal milestone's `valueCents` read from it) and `monthlyDraws.ssa` can differ, and only for an input with a SURPLUS (defined next). For an input whose benefit `b <= m`, the whole projection result is byte-identical to RT10's, including `monthlyDraws.ssa`, because `min(b, m) = b` there.

**Surplus input (the test's definition).** A benefit is in force, `b > m`, and at least one month `t` with `max(S, F) <= t < E` exists. A benefit that starts after the money ran out (`E <= max(S, F)`) has no such month, deposits nothing, and the result equals RT10's.

**The draws, restated (RT10 amended).** `monthlyDraws` keeps four arrays indexed by the same `t` as `monthlyCents`, each of length `E + 1`, all 0 before `F` and at `E`. Three are unchanged: `k401`, `other`, `uncovered`. The `ssa` array now holds the FULL benefit `B(t)` for `max(S, F) <= t < E` and 0 elsewhere. It used to hold `min(b, m) × f(t)`. For `b <= m` the two are the same.
- Conservation (replaces RT10-P7): for every month `F <= t < E`, `k401 + ssa + other + uncovered = W(t) + D(t)` within half a cent. In the final withdrawing month of an `until` drawdown, where the money runs out, the sum is `<= W(t) + D(t)` (strictly less in the sample set that RT10-P7 already names). In the months of an RT8 gap, uncovered still equals `N(t) − payO(t)`.
- The surplus is not a separate reported array. A test recomputes `D(t)` from the inputs.

### The single SSA figure per chart point (new)
Let the point's `monthsAhead` be `n` (today 0; an age point `12 × age − ageMonths`; an end point `E`). The point's **SSA window** is the set of months `A(n) = { t : n <= t < min(n + 12, E) and t >= max(S, F) }`, with `|A| = 0..12`.
- **The figure.** `ssaCents = round_once( Σ_{t in A} B(t) )`, the full benefit, inflated month by month, summed unrounded and rounded once. It is present on the point only when `|A| >= 1` and `ssaCents >= 50` (the RT10 display threshold, so the three places below never disagree about whether to show). Otherwise the point has no SSA figure, no SSA sentence and no Source SSA line.
- **The monthly figure.** `ssaMonthlyCents = round_half_away( ssaCents / |A| )`, computed from the once-rounded `ssaCents` and the number of benefit months in the window. For a full 12-month window it is `ssaCents / 12`. For a partial window it is the average of the months actually counted, never `ssaCents / 12`, so it does not understate the benefit in a claim-year or a closing-year window.
- **Where it appears, and it is one number.** For every point that carries it:
  - the Source "Social Security" line amount equals `ssaCents` (its percentage is its share of the shown Source lines);
  - the sentence amount equals `ssaCents` and its "a month" amount equals `ssaMonthlyCents`, both formatted by the existing whole-dollar formatter;
  - the SSA track's y value at that point is `ssaCents / 100`, and its one label, "Social Security · … /mo", shows the FIRST carrying point's `ssaMonthlyCents`.
  A test must show Source cents equal sentence cents equal track value (×100) at EVERY carrying point of every worked example, by comparing the numbers, not by a shared constant.
- **Sentence wording.** With `|A| = 12`: `Social Security: {ssaCents} a year ({ssaMonthlyCents} a month)`, byte-for-byte RT10's shape. With `|A| < 12`: `Social Security: {ssaCents} over the next {|A|} month(s) ({ssaMonthlyCents} a month)`, with "month" singular for 1. The figure is never labelled "a year" when it covers fewer than twelve months.
- **Windows that exist.** The window is clipped at `E` (a partial closing year uses the months left), at `S` (months before the claim carry none) and at `F` (benefit months before the first withdrawal are not spent and, per default 2, not banked, so they are not counted). The end point (`n = E`, so age 100 for a "past 100" drawdown) has an empty window and therefore NO SSA figure. A point wholly before `max(S, F)` has none.
- **Source line rule.** The Source section keeps its rules (RT10): a line shows only at 50 cents or more; percentages are over the SHOWN lines' once-rounded cents, floor plus largest remainder, ties in the fixed order. Its window for 401k, Other and Uncovered is the same `n <= t < min(n + 12, E)` clipped at `F`. Because Source's SSA line is now the full benefit, the percentage base can exceed the spend, which is intended (owner D1/D2). A point whose only non-zero line is the full benefit (a surplus year) reads `Social Security 100%`.

### Display rules (unchanged except as stated)
- Section order, colours, 12 px text, the 300 px cap and non-wrapping rows are RT10's. The SSA sentence paragraph is a normal paragraph and may wrap inside the 300 px cap (it did before).
- Balances: unchanged rules. A surplus shows in the Other line, so a point can now carry both a 401k line and an Other line (with Total) even when the view's `split` is null. That is correct: `split` and the bands are untouched (non-goal), and `balances` is per-point on every point.
- Spend 0 with a benefit in force: the whole benefit is surplus (default 3). Every point whose window has benefit months shows a Source section with Social Security 100%. Spend 0 with NO benefit still shows no Source (RT10 unchanged).
- Spend null: the benefit is ignored, as today. No `ssa`, no Source, the RT1 result.

## Defaults settled by this spec (owner may correct at G0)
The seven proposals of ITEM.md, settled, plus the ones this spec had to add. Numbered as in ITEM.md where they exist.
1. **Surplus month.** `D(t) = max(0, b − m) × f(t)`, in today's dollars before inflating, deposited into Other at the START of the month (together with the withdrawal step), then the month's growth applies. Settled as proposed.
2. **Before the retirement age: NOT deposited.** This DIFFERS from the ITEM.md proposal. The spend is not due before `F`, and RT9 already says those months are not banked; depositing them would also change the growth-only closed form up to `F` and the "At <retirement age>" headline. So `D(t) = 0` for `t < F`, RT9 S9 is unchanged, and the SSA figure does not count months before `F`. This is the default most likely to differ from the owner's intent. See Q1.
3. **Spend null / spend 0.** With spend null the benefit is ignored (RT1, no drawdown). With spend 0 the whole benefit is surplus and is saved from `max(S, F)`. Settled as proposed.
4. **The monthly figure** is `ssaCents / |A|` rounded half away from zero, taken from the once-rounded window sum; for 12 months that is `ssaCents / 12`. It never contradicts the yearly figure (`|A| × ssaMonthly` is within `|A| / 2` cents of `ssaCents`). The track label uses the first carrying point's monthly figure. Settled by this spec.
5. **Source.** Social Security line = the full benefit over the window; 401k, Other, Uncovered = the net draws; shares of the SHOWN lines, adding to 100. Settled as proposed.
6. **Revival and "Lasts".** A deposit revives an empty Other pool (the gap case below). The drawdown can no longer run out after `max(S, F)` when `b > m`, so such a drawdown that is alive at that month lasts "past 100". A reported total of 0 at `t >= F` still ends the drawdown at that instant, and a later benefit does not revive it (a claim after depletion draws nothing, as RT10). The gap definition and end are unchanged: a gap closes at `max(S, F)` when the net becomes 0, the card line "Uncovered from age A to B" is unchanged. Settled by this spec; the zero-total case is Q3.
7. **Fixture.** The RT10 fixture is not edited. Inputs with no benefit in force, and inputs whose benefit is at most the monthly spend, keep their whole projection result byte-identical (after stripping the RT10 keys). Surplus inputs differ ONLY in the keys listed in "The single SSA figure" and "Why these stay equal". The view's point `ssa` changes for EVERY in-force input (window sum instead of `12 × b × f(n)`), so RT10-U1 strips `ssa` for in-force sets only (see "Superseded assertions").
8. **The SSA figure is clipped at F.** Benefit months before the first withdrawal are neither spent nor banked, so they are not counted anywhere. A claim before the retirement age therefore has no SSA figure, no Source line and no track before `F`, and the track starts at the first carrying point. (This moves the track start for such an input from the claim age, where RT9c drew it, to the retirement age.) Follows from default 2; if Q1 is answered "deposit", this clip is dropped.
9. **Partial-window wording.** As in "Sentence wording": "over the next N months" when fewer than twelve benefit months are counted.
10. **Track.** The track plots the window sum per point, so a partial first or last window shows as a lower value. This is the owner's "same number on the graph".
11. **Spend 0 with a benefit shows Source Social Security 100%** (no special case: the section appears whenever a shown line exists).
12. **The end point and age 100 carry no SSA figure** (empty window), so the track stops at the last point that has a window. The Claims SSA marker is unchanged.

### Open questions for the owner
- **Q1.** Should a benefit claimed BEFORE the retirement age be deposited in full into Other during those months (the ITEM.md proposal), instead of ignored? Default: not deposited (default 2). Answering "deposit" changes the growth-only phase and "At <retirement age>", and drops default 8.
- **Q2.** The SSA track and sentence now show a partial window at the first and last carrying point (a lower value, "over the next N months"), and no figure at the final point. Accept? Default: yes.
- **Q3.** With a total of exactly 0 at a withdrawal month and a benefit above the spend, the drawdown ends at that month and the benefit does not revive it. Accept? Default: yes (consistent with a claim after depletion).
- **Q4.** Source percentages are shares of the shown lines, and the full benefit counts, so the base can exceed the spend in a surplus year. Accept? Default: yes (owner D1/D2).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `tsc` runs with `--incremental false` | **yes** | n/a | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` prints `exit=0` before the change | filled at G0 |
| T2 | Baseline unit tests pass; no RT11 ids exist; record `N0`, the count of RT1/RT2/RT8/RT9/RT10 ids | **yes** | n/a | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee "$TMPDIR/rt11-base.txt" \| grep -E "^ +Tests "; grep -c "RT11-" "$TMPDIR/rt11-base.txt"; grep -oE "RT(1\|2\|8\|9\|10)-[PU][0-9]+" "$TMPDIR/rt11-base.txt" \| sort -u \| wc -l)` prints a passing `Tests` line, then `0`, then `N0` (record in GATES.md) | filled at G0 |
| T3 | No dataless iCloud placeholders under the touched trees | **yes** | n/a | `find apps/web/lib apps/web/components apps/web/app/retirement packages/contracts -flags +dataless \| wc -l` prints `0` | filled at G0 |
| T4 | HEAD is `f0f672c` or a descendant with the same retirement files; the RT10 fixture exists with `baseSha` `0b3213e` | **yes** | n/a | `git log -1 --format=%h; git diff --stat f0f672c -- apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l; node -e "console.log(JSON.parse(require('fs').readFileSync('apps/web/lib/domain/retirementDraws.baseline.fixture.json','utf8')).baseSha)"` prints a hash, `0`, `0b3213e` | filled at G0 |
| T5 | Known pre-existing failures measured on clean HEAD | **yes** | n/a | `(cd apps/web && npx vitest run app/api/v1/travel/travelPage.test.ts; echo "exit=$?")` and the `travelYear.test.ts` result under the integration config; record both | filled at G0 |
| T6 | Headless phone harness for the 390 px probe | **yes** (evidence only) | copy `apps/web/scripts/screenshots.mjs`; `allowedDevOrigins` set; `rm -rf apps/web/.next/dev` first | `test -f apps/web/scripts/screenshots.mjs; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T7 | A database | **NO** | no route, store or migration is touched; no command below reads `DATABASE_URL` | n/a | n/a |
| T8 | Network, a live Plaid call, a wall clock, the dev database | **NO** | no command may need any; "today" is the literal `2026-12-30` | n/a | n/a |

## Acceptance commands
All tests are pure unit tests with fabricated data. The implementer EXTENDS `apps/web/lib/domain/retirementProjection.test.ts` (ids `RT11-P1`…) and `apps/web/lib/retirementUi.test.ts` (ids `RT11-U1`…). Titles begin with their id. The domain header and the UI header must map each fact below (the surplus input rule, the full-benefit draw, the SSA window `|A|`, the point's SSA cents and monthly cents, the three places that show it) to the field that carries it. Run vitest from `apps/web` as shown. `N0` is from T2.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `npx eslint apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/components/charts/RetirementProjectionChart.tsx; echo "exit=$?"` (slow: run in the background, `... > "$TMPDIR/rt11-eslint.txt" 2>&1 &`, then read the file and its exit line) | `exit=0`; any new file the implementer added is appended to the list |
| 3 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| tee "$TMPDIR/rt11-unit.txt" \| grep -E "^ +Tests "; grep -oE "RT11-P[0-9]+" "$TMPDIR/rt11-unit.txt" \| sort -u \| wc -l; grep -oE "RT11-U[0-9]+" "$TMPDIR/rt11-unit.txt" \| sort -u \| wc -l; grep -oE "RT(1\|2\|8\|9\|10)-[PU][0-9]+" "$TMPDIR/rt11-unit.txt" \| sort -u \| wc -l)` | `Tests` line passed with no `failed`; RT11-P count at least `14`; RT11-U count at least `13`; the RT1/RT2/RT8/RT9/RT10 id count is at least `N0` |
| 4 | `(cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 \| grep -cE "✓.*RT11-(P(1[0-4]\|[1-9])\|U(1[0-3]\|[1-9]))( \|$)")` | at least `27` (one passing line per id; if the reporter prints the id elsewhere in the line, adjust only the pattern, never the threshold) |
| 5 | `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/_/g,''); const need=['1800000','23200000','23800000','2200000','1600000','960000','1440000','7200000','12000000','48000000','16800000','10100000','11200000','46600000','3793950','4249224','6264650','7681058','26400000','1200468','316163','354102']; const miss=need.filter(n=>!s.includes(n)); console.log(miss.length?'MISSING '+miss.join(','):'all-present'); process.exit(miss.length?1:0)" apps/web/lib/domain/retirementProjection.test.ts` | prints `all-present`, exit 0 (the hand-checked literals of A1–A7 are in the domain test file, so a test that computes its own expectations from the implementation cannot stand in) |
| 6 | `git diff --stat f0f672c -- apps/web/lib/domain/retirementDraws.baseline.fixture.json \| wc -l; node -e "const f=JSON.parse(require('fs').readFileSync('apps/web/lib/domain/retirementDraws.baseline.fixture.json','utf8')); console.log(f.baseSha, f.projection.length, f.view.length); process.exit(f.baseSha==='0b3213e'&&f.projection.length>=30&&f.view.length>=12?0:1)"` | `0`, then `0b3213e` with counts at least 30 and 12, exit 0 (the fixture is untouched) |
| 7 | `for f in apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementUi.test.ts; do git diff -U0 f0f672c -- $f \| grep -cE '^-[[:space:]]*(it\(\|describe\()'; done; for f in apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementUi.test.ts; do git diff -U0 f0f672c -- $f \| awk '/^@@/{h=$0} /^-[[:space:]]*expect/{print h}' \| grep -vE "RT9-P12\|RT9-P13\|RT9-P14\|RT10-P1[^0-9]\|RT10-P4\|RT10-P7\|RT10-P8\|RT10-P12\|RT10-P14\|RT9-U6\|RT10-U1[^0-9]\|RT10-U5\|RT10-U8" \| wc -l; done` | `0`, `0` (no `it(` or `describe(` title line is removed or edited in either file), then `0`, `0` (every removed `expect` line sits under one of the named superseded tests; a removed line under any other `describe` has no allowed id in its hunk header and is counted). The removed lines are pasted in GATES.md, each mapped to its entry in "Superseded assertions". |
| 8 | `grep -oE "<ReferenceLine\b" apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l; grep -c "ResponsiveContainer width=\"100%\" height={260}" apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "ResponsiveContainer width=\"100%\" height={32}" apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "fetch(" apps/web/components/charts/RetirementProjectionChart.tsx` | `3`, `1`, `1`, `0` |
| 9 | `grep -cE "a year \(" apps/web/components/charts/RetirementProjectionChart.tsx; grep -cE "over the next" apps/web/components/charts/RetirementProjectionChart.tsx apps/web/lib/retirementView.ts; for w in "Balances" "Source" "Uncovered" "Other investments" "401k" "Total" "Social Security"; do grep -c "$w" apps/web/components/charts/RetirementProjectionChart.tsx; done` | first at least `1`; "over the next" at least `1` in one of the two files; each word at least `1` |
| 10 | `grep -nE "new Date\(\|Date\.now\(" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts \| wc -l` | `0` |
| 11 | `grep -nE "no deposit\|not saved\|covers only the spend\|nothing is deposited\|surplus is not" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts apps/web/components/charts/RetirementProjectionChart.tsx \| wc -l` | `0` (the RT9/RT10 header comments that state the superseded "no deposit / covers only the spend" rule are rewritten, so no comment contradicts the model; a stale comment would mislead the next reader) |
| 12 | `git ls-files -mo --exclude-standard \| grep -vE '^(apps/web/lib/domain/retirementProjection(\.test)?\.ts\|apps/web/lib/retirementView\.ts\|apps/web/lib/retirementUi\.test\.ts\|apps/web/components/charts/RetirementProjectionChart\.tsx\|plan/)' \| wc -l` | `0` or `1`. At most ONE extra file is allowed (a helper for the tooltip body or the SSA window), under `apps/web/lib/` or `apps/web/components/charts/`; record its path in GATES.md. Any contract, migration, store, route, form, page, sidebar, registry or fixture edit fails. |
| 13 | `git ls-files -mo --exclude-standard \| grep -vE "\.(png\|ico\|svg)$\|^plan/" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in any changed tracked file) |
| 14 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 15 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")` | `exit=0` |
| 16 | `npm run build; echo "exit=$?"` | `exit=0` |
| 17 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file; record `Test Files`/`Tests` against the GATES.md baseline plus the new cases. Tolerated ONLY if they also fail on clean HEAD, with the T5 measurement pasted: the seven `travelYear.test.ts` failures (H-PL4-a, integration config), `travelPage.test.ts` TB-P3/TB-P7/TB-P10 (H-TR1u-a, H-RT3-a), `yearEndMoves.test.ts` on the 1st of a month, a `loyaltyRedemptions.test.ts` timestamp containing `22.22`, and source-scan timeouts under load (re-run once). |

### Worked examples (fabricated; today = `2026-12-30`; all amounts integer cents)
Growth 0 and inflation 0 unless stated. `ageMonths` is 720 for birth 1966-12 (age 60.0) and 744 for birth 1964-12 (age 62.0). Each is a named test and its literals are asserted by acceptance #5. "Balances" and "Source" list the SHOWN lines. A "draw" is the unrounded monthly amount; the point figures are once-rounded window sums. Where the hand check needs it, the pool at a point is the reported value at that `t` (the state before month `t`'s flows).

**A1: a benefit smaller than the spend (nothing changes except the figure's meaning).** RT10 Z2: birth 1964-12, retirement 62, withdrawal 62, claim 62, `b` = 50,000, K0 = 600,000, O0 = 3,000,000, spend 1,800,000 (`m` = 150,000). `F = V = S = 0`, `E = 36`. Net 100,000, surplus 0.
- Today (`n = 0`, window 0..11, `|A| = 12`): SSA window 600,000; monthly 50,000. Source: 401k 600,000 (34%), Social Security 600,000 (33%), Other 600,000 (33%). Sentence: 600,000 a year (50,000 a month). Balances 401k 600,000, Other 3,000,000, Total 3,600,000.
- Age 63 (`n = 12`): SSA 600,000, `|A| = 12`. Source: Other 1,200,000 (67%), Social Security 600,000 (33%). Balances: Other 2,400,000 only.
- Age 64 (`n = 24`, window 24..35, `E = 36`): SSA 600,000, `|A| = 12`.
- Age 65 (`n = 36 = E`): NO SSA figure, no sentence, no Source, Balances Total 0 only (RT10 showed the sentence here; the window is now empty, default 12). The track ends at age 64.
- Wrong answers: any deposit (the benefit is below the spend); an SSA figure at age 65.

**A2: a benefit larger than the spend.** Birth 1964-12, retirement 62, withdrawal 62, claim 62 (`S = 0`), `b` = 150,000, K null, O0 = 1,000,000, spend 1,200,000 (`m` = 100,000). `D = 50,000` every month from `t = 0`; net 0; nothing is ever withdrawn. `C = 456`, `lasts` = "past 100", `E = 456`.
- Pool `O(t) = 1,000,000 + 50,000 × t`. Points: today (age 62.0), ages 63..100 (39 points).
- Today: Balances Other 1,000,000. Source: Social Security 1,800,000 (100%). Sentence: 1,800,000 a year (150,000 a month). Track value 1,800,000/100.
- Age 63 (`n = 12`): Other 1,600,000. Age 64: Other 2,200,000. Age 99 (`n = 444`): Other 23,200,000, Source Social Security 1,800,000 (100%), `|A| = 12` (window 444..455). Age 100 (`n = 456 = E`): Other 23,800,000, NO Source, NO SSA figure.
- Draws: `k401 = other = uncovered = 0` and `ssa = 150,000` for `t = 0..455`, and the conservation `0 + 150,000 + 0 + 0 = 100,000 + 50,000`.
- Wrong answers: SSA 1,200,000 (only the covered part, RT10); Other flat at 1,000,000 (surplus not saved); Other that includes any month's deposit twice; the 401k gaining a line.

**A3: a claim before the retirement age (the months before F are not banked).** RT9 S9 shape: birth 1966-12, retirement 65, withdrawal 65 (`F = V = 60`), claim 62 (`S = 24 < F`), O0 = 6,000,000, K null, spend 2,400,000 (`m` = 200,000).
- (a) Benefit 80,000 (below the spend). Pools identical to RT9 S9: `T = 110`; age 66 (`n = 72`) Other 4,560,000. Ages 60..64 (`n = 0, 12, 24, 36, 48`): NO SSA figure and NO Source (their windows lie wholly before `F`). Age 65 (`n = 60`, window 60..71, `|A| = 12`): SSA 960,000, monthly 80,000. Source: Social Security 960,000 (40%), Other 1,440,000 (60%). The track starts at age 65.
- (b) Benefit 300,000 (above the spend, `D = 100,000`). Deposits start at `t = 60`, not before. Other at age 65 (`n = 60`) is exactly 6,000,000 (months 24..59 are not banked). Age 66 (`n = 72`): 7,200,000. Age 70 (`n = 120`): 12,000,000. Age 100 (`n = 480`): 48,000,000. `lasts` "past 100". Age 65 Source: Social Security 3,600,000 (100%). Ages 60..64: no Source, no SSA figure.
- Wrong answers for (b): Other at age 65 = 16,800,000 (the 36 benefit months 24..59 banked); the Source or sentence counting months before 60; the track starting at the claim age 62.

**A4: a claim during an RT8 gap.** RT8 X1 data: birth 1966-12, retirement 60, withdrawal 62 (`F = 0`, `V = 24`), K0 = 10,000,000, O0 = 1,000,000, spend 2,400,000 (`m` = 200,000), claim 61 (`S = 12`), `b` = 300,000. O pays `t = 0..4` (O is 0 from `t = 5`). Gap months `t = 5..11` (uncovered 200,000 each, 7 × = 1,400,000). The gap is `[5, 12)` because the net is 0 from `t = 12`; the card says "Uncovered from age 60 to 61" (unchanged by the surplus). From `t = 12`: `N = 0`, `D = 100,000` into Other; K is never paid and never receives a deposit.
- Today (window 0..11): no SSA figure (`S = 12`). Source: Other 1,000,000 (42%), Uncovered 1,400,000 (58%). Balances 401k 10,000,000, Other 1,000,000, Total 11,000,000.
- Age 61 (`n = 12`): Balances 401k 10,000,000 ONLY (Other is 0 at the start of `t = 12`, hidden; one line, no Total). Source: Social Security 3,600,000 (100%); no Other, no Uncovered. Sentence: 3,600,000 a year (300,000 a month).
- Age 61 + 1 month (`t = 13`): total 10,100,000 (Other 100,000: the first deposit). Age 62 (`n = 24`): Balances 401k 10,000,000, Other 1,200,000, Total 11,200,000; Source Social Security 3,600,000 (100%). `V = 24`: the 401k is not drawn after it (net 0). `lasts` "past 100".
- Wrong answers: the gap ends at 24 or never; K drawn at `t >= 24`; Other 0 after `t = 12` (the surplus lost); the deposit credited to the 401k.

**A5: spend 0.** Birth 1966-12, retirement = withdrawal = 60 (`F = V = 0`), claim 62 (`S = 24`), `b` = 100,000, K null, O0 = 1,000,000, spend 0 (`m` = 0). From `t = 24` the whole benefit is surplus (`D = 100,000`).
- Today and age 61 (`n = 0, 12`): Balances Other 1,000,000; no Source, no SSA figure.
- Age 62 (`n = 24`): Other 1,000,000 (state before the first deposit); Source: Social Security 1,200,000 (100%). Age 63 (`n = 36`): Other 2,200,000. Age 100 (`n = 480`): Other 46,600,000; no Source. `lasts` "past 100", no gap.
- Negative control: the same input with NO claim age has no Source at any point and Other at 1,000,000 throughout (RT10 behaviour); spend null with the benefit typed deep-equals RT1 (no `drawdown`, no `ssa`, no Source).

**A6: inflation.** Birth 1966-12, retirement = withdrawal = 60, claim 60 (`S = 0`), `b` = 300,000, K null, O0 = 5,000,000, spend 2,400,000 (`m` = 200,000), growth 0, inflation 1200 bp. `q = 1.12^(1/12) ≈ 1.0094888`, `Σ_{j=0..11} q^j ≈ 12.6465` (as RT10 Z5). `D(t) = 100,000 × q^t`; the benefit `B(t) = 300,000 × q^t`.
- Today (`n = 0`): Source and sentence Social Security ≈ 3,793,950 (±600), 100%. Monthly = that ÷ 12 ≈ 316,163 (±50). Balances Other 5,000,000.
- Age 61 (`n = 12`): Other ≈ 6,264,650 (±200) (the first year's surplus, `100,000 × 12.6465`). Source and sentence Social Security ≈ 4,249,224 (±700) (the previous figure × 1.12). Monthly ≈ 354,102 (±60).
- Age 62 (`n = 24`): Other ≈ 7,681,058 (±400).
- The independent reference (RT11-P9) matches every month to within 0.01 cent.
- Wrong answers: the benefit uninflated (3,600,000 at today); the surplus uninflated (Other at age 61 = 6,200,000); the sum of per-month rounded benefits (off by cents).

**A7: the surplus goes to Other, never to the 401k, even after the withdrawal age.** Birth 1966-12, retirement 60, withdrawal 62 (`F = 0`, `V = 24`), claim 61 (`S = 12`), `b` = 150,000, K0 = 3,000,000, O absent, spend 1,200,000 (`m` = 100,000).
- Months 0..11: O is empty, K is present, so every month is a gap month (uncovered 100,000); the gap is `[0, 12)` and the card says "Uncovered from age 60 to 61". From `t = 12`: `N = 0`, `D = 50,000` into Other.
- Age 61 (`n = 12`): Balances 401k 3,000,000 only (Other 0 at that instant). Source: Social Security 1,800,000 (100%). Today: Source Uncovered 1,200,000 (100%); Balances 401k 3,000,000 only.
- Age 62 (`n = 24`): Balances 401k 3,000,000, Other 600,000, Total 3,600,000. Age 100 (`n = 480`): 401k 3,000,000, Other 23,400,000, Total 26,400,000. The 401k is exactly 3,000,000 at every age (never paid, never deposited to). `lasts` "past 100".
- The view's `split` is null (only the 401k holds money today), so the chart draws one band, yet the point's Balances carries both lines from age 62. That is intended.

**A8: boundary.** Same input as RT9 S6 (retirement = withdrawal = 60, claim 61, O0 = 2,400,000, spend 1,200,000, `m` = 100,000).
- `b` = 100,000 (equal): no surplus, no deposit; every age 61..100 reads 1,200,000, as RT9. The SSA figure per full window 1,200,000.
- `b` = 99,999 (one cent short): the net is one cent a month from `t = 12`; age 100 reads 1,199,532 (RT9 S6).
- `b` = 100,001 (one cent above): `D = 1` cent per month from `t = 12`; the 468 deposits `t = 12..479` give 1,200,468 at age 100 (and 1,200,012 at age 61, `n = 12` is the state before the first deposit, so exactly 1,200,000 at age 61 and 1,200,012 at age 62).

**A9: a claim after the money ran out.** RT9 S8(e) shape with a surplus benefit: O0 = 600,000, spend 2,400,000, ages 60/60, claim 62 (`S = 24`), `b` = 300,000. Money runs out at `t = 3`, `E = 3`. Nothing is deposited, `lasts` is "until" (age 60), no point carries an SSA figure, no Claims SSA marker, and the whole result equals RT10's.

**A10: a zero start.** Start 0 with a benefit above the spend: `E = F`, no draw, no deposit, no SSA figure, `lasts` "until" at `F`. The benefit does not revive a total of 0 (default 6, Q3).

### Superseded assertions (listed one by one; acceptance #7 allows exactly these edits and no others)
Domain, `retirementProjection.test.ts` (editing means changing or adding an `expect` line, never removing an `it(` or `describe(` title):
1. **RT9-P14 second `it`** (spend 0 with a benefit): the loop `for (const v of r.drawdown.monthlyCents) expect(v).toBe(1_500_000)` held "withdraws nothing and nothing deposited". It becomes: total stays 1,500,000 until the claim month `S`, then rises by the benefit each month (same input, benefit 100,000 from `t = 24`); `lasts` "past 100" and no gap stay.
2. **RT9-P12 and RT9-P13** (invariants and the independent reference): ONLY if some set in `RT9_SETS` has a typed benefit above `spend/12`. For such a set "the total never exceeds growth-only" no longer holds and the reference's `perMonth > b ? perMonth − b : 0` omits the deposit. The implementer states in GATES.md whether any such set exists; if none does, these two stay unedited.
3. **RT10-P1** (additivity loop): sets that satisfy the surplus-input rule are excluded from the strict deep-equal; they are compared by RT11-P1 instead. Every other fixture set keeps the strict deep-equal. The set of excluded names must equal the literal list in RT11-P1's header and must include `Z3 (benefit above spend)`.
4. **RT10-P4** both `it`s: Z3 "covers 100,000 (not 150,000)" and `not.toContain(150_000)`; and the negative "covered never exceeds `W(t)`". They become: the `ssa` draw is the FULL benefit (150,000) for `t = 0..455`; it never exceeds `B(t)`, and the old bound `W(t)` is replaced by `W(t) + D(t)`.
5. **RT10-P7** conservation: `k401 + ssa + other + uncovered = W(t)` becomes `= W(t) + D(t)` within half a cent; the "final month ≤" and the discriminating-sample `it` keep their meaning with `W + D`.
6. **RT10-P8** rebuild from the draws: the rebuild of `K` and `O` from the start and the draws now also adds `D(t)` (recomputed in the test from the inputs) to O before growing.
7. **RT10-P12** independent reference: the in-test `ssa` array is the full benefit; the sets' `K`, `O` and `uncovered` arrays are unchanged, and the Z5 `it` is unchanged.
8. **RT10-P14**: `expected = min(typed, spend/12) × q^(t/12)` becomes `typed × q^(t/12)` (the full benefit) for `t >= max(S, F)` and `t < E`; the K-before-V check is unchanged.

View and chart, `retirementUi.test.ts`:
9. **RT9-U6 "the SSA benefit line"**: `expect(p.ssa).toBeCloseTo(12_000 × f^(p.age − 60), 2)` held the point-month yearly value. It becomes the window sum of 12 inflated months from that point (and absent when the window is empty or before `max(S, F)`); the `p.age < 62` undefined check and the negative controls (no claim age, a typed 0) are kept.
10. **RT10-U1** (view additivity): for sets with a benefit in force, `ssa` is added to the stripped keys (it is a window sum now), and surplus sets additionally exclude the changed value keys; sets with NO benefit in force keep the strict stripped deep-equal. RT11-U1 asserts `ssa` and the surplus differences for the excluded sets.
11. **RT10-U5** (Z3 view): `expect(p.ssa).toBe(18_000)` at every point becomes 18,000 for ages 62..99 and `undefined` at age 100; `expect(bal10(p)).toEqual([['other', 1_000_000]])` becomes the growing Other (1,000,000 + 50,000 × `n` cents at each point, see A2); `src10(p)` becomes `[['ssa', 1_800_000, 100]]` (not 1,200,000), age 100 has no Source; the `1_800_000` "never" assertion is inverted (the full benefit IS 1,800,000, and 1,200,000 must never appear).
12. **RT10-U8** (tooltip markup): the fabricated point literal for the sentence gains the new months field; its sentence constant (`1_800_000 … 150_000`, a full window) is kept. No other assertion in RT10-U8 changes.

No other RT1–RT10 assertion may be removed or edited. In particular RT8-U3, RT9-U1..U5, RT9-P1..P11 and P15, RT10-P2/P3/P5/P6/P9/P10/P11/P13, RT10-U2/U3/U4/U6/U7/U9/U10/U11 stay as they are.

### Named test cases
Domain (`retirementProjection.test.ts`):
- **RT11-P1** Additivity. For every fixture set that does not satisfy the surplus-input rule, the result stripped of `monthlyDraws` deep-equals the fixture (so a benefit at most the spend, a null benefit and spend null are byte-identical), and the `monthlyDraws.ssa` of a set with no benefit in force is all zeros. For the surplus sets (the literal list in the header, non-empty, containing `Z3 (benefit above spend)`): `lasts`, `endMonths`, `gap`, `ssa`, `monthlyK401Cents`, `retirement`, `firstWithdrawalMonths`, `ageMonths` and the `k401`, `other`, `uncovered` draws deep-equal the baseline, while `monthlyCents` is `>=` the baseline at every index and strictly greater at some index, and `monthlyDraws.ssa` differs. NEGATIVE: a result with an altered `monthlyK401Cents` entry fails; a stub that deposits nothing fails the strict-greater check; a stub that rewrites every key fails the identical-key check.
- **RT11-P2** A2: pool, point values, draws and conservation at `t = 0, 11, 12, 444, 455, 456`; `lasts` "past 100". NEGATIVE: `ssa` draw is 150,000, never 100,000.
- **RT11-P3** A3 (a) and (b): nothing before `F`, `O(60)` exactly 6,000,000, the deposits from 60, the SSA window clipped at `F`. NEGATIVE: not 16,800,000.
- **RT11-P4** A4: gap `[5, 12)` unchanged, Other revived at `t = 13`, `K` exactly 10,000,000 throughout, `lasts` "past 100".
- **RT11-P5** A5 and spend null: surplus from the claim month with spend 0; spend null with a benefit deep-equals RT1 (no `drawdown`); spend 0 with NO benefit draws and deposits nothing.
- **RT11-P6** A6: inflation, within the stated tolerances, and the sums of the draws agree with the point figures. NEGATIVE: uninflated surplus or benefit fails.
- **RT11-P7** A7: the 401k is exactly 3,000,000 at every month; Other 600,000 at 24 and 23,400,000 at 480; the gap is `[0, 12)`.
- **RT11-P8** Conservation (replaces RT10-P7): over at least fourteen fixed sets (RT10_SETS plus A2–A7), for every month `F <= t < E`, `k401 + ssa + other + uncovered = W(t) + D(t)` within half a cent, `<=` in the final month of an `until` drawdown, all four amounts non-negative; the sample is discriminating (a set with `D > 0` and a set with a short final month).
- **RT11-P9** Independent reference: an in-test plain-double iteration with the deposit (written apart from the implementation, no closed form) matches every month's total, `K` and `O` to within 1 cent, the four draw arrays to within 0.01 cent, and `T` and the gap exactly, for those sets plus A8.
- **RT11-P10** Monotone and isolated: for every surplus set, total `>=` the same input with the benefit's surplus removed (the benefit set to `m`), `monthlyK401Cents` identical, and the K draw identical. For `b <= m` the total is identical to the no-surplus run.
- **RT11-P11** A9: a claim after depletion deposits nothing and the whole result equals RT10's.
- **RT11-P12** A10: a start of 0 with a benefit above the spend gives `E = F`, no draw, no deposit; a total of 0 at a month `t >= F` ends the drawdown even when `S <= t`.
- **RT11-P13** A8 boundary: `b = m` no deposit and the ages read exactly 1,200,000 (no float dust); `b = m − 1` gives 1,199,532 at age 100; `b = m + 1` gives 1,200,468 at age 100.
- **RT11-P14** Overflow and empty: a start near the safe bound where a surplus pushes a total over the bound gives the unknown drawdown (`lasts` null, empty draws, no throw); a null start and an overflow start have empty draws; no spend has no `drawdown` key.

View and chart (`retirementUi.test.ts`; accounts of subtype `'401k'`, `'brokerage'` and null, fabricated `zqrt11_` ids; the chart body rendered statically):
- **RT11-U1** Additivity of the view: no-benefit sets and `b <= m` sets are byte-identical (after the RT10 key strip, plus `ssa` for in-force sets); `split`, `gap`, `markers`, `domain`, `headlines` are unchanged for EVERY set (including surplus sets); for surplus sets the per-point `value`, `other` and `balances` differ as stated, `k401` is identical.
- **RT11-U2** One figure: for every carrying point of every worked example (A1–A7) and the RT10 views, Source SSA cents equal `round(point.ssa × 100)`, the rendered sentence contains the same formatted number, and the track's y value at that point equals `point.ssa`. Compared by value, not through a shared constant. NEGATIVE: a Source SSA computed from the covered part (A2: 1,200,000) fails; a track value from `12 × b × f(n)` fails.
- **RT11-U3** A1 view: figures, shares 34/33/33 today, 67/33 at 63 and 64, no figure at age 65, track ends at 64.
- **RT11-U4** A2 view: 39 points; SSA 18,000 dollars at ages 62..99, none at 100; Source `[['ssa', 1_800_000, 100]]`; Other balance literals; Total absent (one line).
- **RT11-U5** A3 view: (a) no SSA at ages 60..64, 960,000 at 65, Source 40/60; (b) Source SSA 3,600,000 at 65, Other 6,000,000, 7,200,000, 12,000,000; the track's first carrying point is age 65.
- **RT11-U6** A4 view: today Other 42 / Uncovered 58; age 61 Balances 401k only, Source SSA 100; age 62 Balances three lines; card line "Uncovered from age 60 to 61".
- **RT11-U7** A5 view: spend 0 with a benefit shows Source SSA 100% from the claim age; spend 0 with no benefit shows none.
- **RT11-U8** A6 view: the inflated figures and the monthly figures 316,163 and 354,102 within tolerance; monthly equals `ssaCents / |A|` rounded.
- **RT11-U9** A7 view: `split` null, Balances at age 62 with both lines and Total, the 401k line constant.
- **RT11-U10** Sentence wording: a full window reads "a year"; a partial first window (a claim 6 months ahead) reads "over the next 6 months"; a one-month closing window reads "over the next 1 month"; the monthly figure is the average of the counted months (a claim-year window with 6 benefit months does not show half the benefit). NEGATIVE: a partial window labelled "a year".
- **RT11-U11** Track: the label's "/mo" number equals the first carrying point's monthly figure; the track is drawn only when a point carries a figure; no figure at `E`; with a benefit not in force nothing is drawn and no point carries `ssa` (typed 0, null amount, null claim age, spend null).
- **RT11-U12** Chart source: three `<ReferenceLine`, 260 and 32 px, no `fetch(`, "Social Security", "Uncovered", "Other investments", "401k", "Total" present; no new colour constant; the rewritten comments do not contain the superseded phrases (acceptance #11).
- **RT11-U13** Width discipline: the tooltip body is at most 300 px wide, every Source row non-wrapping, the sentence is allowed to wrap inside the cap, for the longest case (all four Source lines, 8-digit amounts, the longest "over the next 11 months" sentence).

## Negative controls
Each rule names the wrong behaviour that must fail a named test. The reviewer applies each mutation and expects the named test to go red.
| # | Rule | Mutation or input that must be rejected | Asserted by |
|---|---|---|---|
| 1 | Inputs with a benefit at most the spend, or none, are byte-identical to RT10 | any change to `monthlyCents`, points, `lasts`, gap, K band for such a set | RT11-P1, RT10-P1, RT11-U1, acceptance #3, #6 |
| 2 | The fixture proof is real | a regenerated fixture, a changed `baseSha`, or a test that strips everything | acceptance #6, RT11-P1 (non-empty surplus list, strict-greater check) |
| 3 | The surplus is saved in Other | surplus dropped (A2 Other flat at 1,000,000), or the deposit counted twice | RT11-P2, RT11-P9, RT11-U4 |
| 4 | The surplus never goes to the 401k | the deposit credited to K, K above 3,000,000 in A7, a 401k line growing | RT11-P7, RT11-P4, RT11-U9 |
| 5 | The deposit is inflated like the spend and not rounded per month | uninflated surplus or benefit; a per-month rounded sum (A6) | RT11-P6, RT11-P9, RT11-U8 |
| 6 | No deposit before the retirement age | the 36 months 24..59 banked in A3(b) (16,800,000 at age 65) | RT11-P3, RT11-U5 |
| 7 | Source and sentence and track show the FULL benefit | Source from the covered part (1,200,000 in A2); three places disagree | RT11-U2, RT11-U4 |
| 8 | The window is the 12 months starting at the point, clipped at `E`, `S` and `F` | 11 or 13 months; a claim-year window counting months before `S`; a window counting months before `F` | RT11-U10, RT11-P3, RT11-U5 |
| 9 | No SSA figure at `E` (age 100) | a figure or sentence on the end point | RT11-U4, RT11-U11 |
| 10 | The monthly figure is the average of the counted months | `ssaCents / 12` on a partial window; a first-month amount | RT11-U10, RT11-U8 |
| 11 | A partial window is never labelled "a year" | "a year" on `|A| < 12` | RT11-U10 |
| 12 | The gap, "Lasts", E and the Claims SSA marker are unchanged by a surplus | a gap that ends at `V`; a `lasts` "until" with `b > m`; a changed `endMonths` | RT11-P1, RT11-P4, RT11-U6, RT11-U1 |
| 13 | The gap closes at the claim month when the net is 0 | gap end 24 in A4 | RT11-P4 |
| 14 | A benefit equal to the spend is not a surplus; one cent above is one cent | float dust deposit at `b = m`; no deposit at `b = m + 1` | RT11-P13 |
| 15 | A claim after depletion, or a zero start, revives nothing | deposits after `E`; E extended; a figure on a point after `E` | RT11-P11, RT11-P12 |
| 16 | Spend null ignores the benefit; spend 0 saves all of it | spend null deep-equal broken; spend 0 deposits nothing | RT11-P5, RT11-U7 |
| 17 | Spend 0 with no benefit shows no Source | a Source section on that input | RT11-U7 |
| 18 | Conservation with the deposit | `k401 + ssa + other + uncovered` equal to `W(t)` (without `D`) for a surplus set | RT11-P8 |
| 19 | The track starts at the first carrying point | the track drawn from the claim age before `F` (A3) | RT11-U5, RT11-U11 |
| 20 | A benefit not in force draws no SSA anywhere | an SSA figure for a typed 0, a null amount, a null claim age, spend null | RT11-U11 |
| 21 | Comments no longer state the superseded rule | "no deposit", "covers only the spend", "not saved" left in the three source files | acceptance #11 |
| 22 | No RT1–RT10 assertion is lost beyond the listed ones | any removed `expect` outside the twelve entries; any removed `it(` or `describe(` | acceptance #7 |
| 23 | No new ReferenceLine; pinned strings stay | a fourth `<ReferenceLine` | acceptance #8, RT11-U12 |
| 24 | No file outside the named set | contract, migration, store, route, page, fixture edit | acceptance #6, #12 |
| 25 | No real figure | a currency-looking number in a changed file | acceptance #13 |

## Evidence required
- The printed output of the pure function and the view for A2, A3(b), A4, A6 and A7: per-point balances, Source lines and shares, SSA cents, monthly cents, window length `|A|`, the first deposit month, and, for A6, the independent reference's figures beside them. Pasted in GATES.md.
- The `Tests` and `Test Files` lines of acceptance #3 and #17, each with before and after counts, and `N0` from T2.
- The T5 measurement of the known failures on clean HEAD, so any tolerated failure is shown to be pre-existing.
- The output of acceptance #7 and the GATES.md list of every removed `expect` line mapped to an entry of "Superseded assertions", plus the answer to entry 2 (whether any `RT9_SETS` entry has a surplus).
- The fixture-regeneration check: the reviewer regenerates the RT10 baseline in a throwaway `git worktree` of `0b3213e`, diffs it against the committed fixture (identical), and then runs the new projection over every fixture input, printing which sets are surplus sets (names) and the exact keys that differ for each. The result must be the keys in "Why these stay equal" and nothing else. The list of removed non-comment source lines in the three source files (`git diff -U0 f0f672c -- <file> | grep -E '^-[^-]'`) is pasted, each justified as moved, renamed or the superseded rule.
- The count of fixture sets with a benefit in force, with a surplus, and without, and the statement that the no-benefit sets are byte-identical.
- Headless screenshots, shrunk with `sips -Z 900`, against a scratch database with fabricated accounts only (one 401k-subtype account and one brokerage account), using the copied `screenshots.mjs`, desktop and 390 px, tooltip open at (a) an A2-shaped surplus year (Source Social Security 100%, sentence, track), (b) an A4-shaped point after the claim, (c) a claim-year point with a partial window ("over the next N months"), (d) the last carrying point and the end point (no sentence). At 390 px for each: the tooltip box lies inside the viewport (left >= 0, right <= 390) at the first, middle and last point, no Source row wraps, `document.scrollWidth` equals `clientWidth`, and the SSA track's label reads the same monthly number as the sentence at the first carrying point. None may show a real balance or name.

## Failure modes to test
- **Sign.** A deposit applied as a withdrawal (Other falls when `b > m`); the surplus computed as `m − b` and floored, giving 0 forever; a negative surplus when `b < m`; `-0` in a reported value; a negative line in the tooltip from float dust.
- **Which pool.** The surplus added to the 401k pool or to a pool chosen by phase (before and after `V`); the surplus split between the pools; Other reset to 0 instead of revived.
- **Order inside the month.** A deposit made after the growth step (loses a month of growth); the deposit made before the depletion check (revives a zero total); the deposit made before the withdrawal when both exist (cannot, since `N` and `D` are never both positive, but the code path must not assume it).
- **Before `F`.** Deposits or SSA figures before the first withdrawal; the closed form up to `F` disturbed; "At <retirement age>" moved.
- **Inflation base.** The benefit or surplus inflated from the claim month instead of today; subtracted after inflating (float dust at `b = m`); the benefit inflated per year rather than per month.
- **Rounding.** Per-month rounding of the surplus or the benefit; the monthly figure computed from the unrounded sum; the share base from rounded dollars; a rounding on the 12-month figure that makes `12 × monthly` disagree with the yearly figure.
- **Window off by one.** 11 or 13 months; a window starting at `n + 1`; a claim-year window counting months before `S`; the end point carrying a figure; a partial closing year using 12; a window counting months before `F`.
- **Three places disagree.** Source from the draws, the sentence from `12 × b × f(n)`, the track from yet another expression; the track label using the typed monthly amount instead of the first point's monthly figure.
- **Gap and "Lasts".** The gap extended or restarted after the deposit revives Other; a `lasts` "until" on a surplus drawdown; a second gap run; the card line changed; "Runs out" drawn.
- **Null vs 0.** A point with no window showing "0 a year"; a typed 0 treated as a benefit; spend null treated as spend 0; a null amount for the chosen age falling back to a neighbour.
- **Empty and extreme.** A start of 0; a claim behind today (`S < 0`) with `F` ahead (A3-like); a claim after depletion; a spend of 0; a benefit above the safe range after deposits (overflow to the unknown drawdown, no throw); a window of one month at the end; both pools null.
- **Single pool.** A K-only start with `split` null that gains an Other balance (A7): the chart must not crash, the Balances must show both lines, the view must not add `k401` or `other` keys to the points when `split` is null.
- **Additivity.** A new field leaking into an existing key; `monthlyDraws.ssa` changing for `b <= m`; `drawdown` gaining a key on a no-spend result; a changed key in `retirement`, `gap`, `lasts` or `monthlyK401Cents` for a surplus set.
- **Copy and layout.** A partial window labelled "a year"; "1 months"; the sentence not wrapping inside 300 px at 390 px; the track label overlapping "Runs out" or the Y axis; a track that stays drawn after the last carrying point.
- **Scope.** An edit to the page, a contract, the fixture, a new dependency, or the form; a fourth `<ReferenceLine`; a change to the Source rules beyond the SSA line.
- **Time.** The JS clock used; the day of the month read.
- **Privacy.** A real figure, account name or birth date in a test, comment, fixture or screenshot.

## Rollback
Revert the commit (`git revert <sha>`). There is no migration and no data written, and the stored settings are untouched, so nothing needs restoring. After the revert `/retirement` returns to RT10: a benefit larger than the spend covers only the spend, the Source Social Security line shows the covered part, the sentence and the track show `12 × benefit` at the point, and the surplus is not saved.