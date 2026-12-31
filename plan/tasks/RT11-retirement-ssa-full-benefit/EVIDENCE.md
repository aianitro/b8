# RT11-retirement-ssa-full-benefit — evidence (implementer, 2026-12-31)

Base `f0f672c`. Owner amendment A0 (all spec defaults; Q1: nothing is deposited before the retirement age).
Every output below is pasted verbatim from the command as the spec writes it, run from `/Users/andreianpilogov/Documents/b8/app`.

## Status in one line

**Not green.** Every acceptance command passes except #3 and #17, which each show ONE failing assertion:
`RT10-U11` in `apps/web/lib/retirementUi.test.ts`. That assertion contradicts the frozen spec and is not on the spec's
superseded list, so it was left unedited (see "Spec conflict" below). It needs an orchestrator decision (an amendment that
adds RT10-U11 to the superseded list) before G2 can pass.

## Spec conflict: RT10-U11 (not in "Superseded assertions")

RT10-U11 ends with:

```
    // RT9-U5 shape: the SSA yearly figure is still on every point from the claim age, and only there.
    const v = VS3();
    for (const p of v.points) expect(p.ssa === undefined, String(p.age)).toBe(p.age < 62);
```

VS3 is RT9 S3 (claim 62, money runs out at T = 56). Its last point is the `end` point at age 64 years 8 months, `n = E = 56`.
SPEC "Windows that exist" and default 12 (accepted by the owner as A0-2) say the end point has an empty window and
therefore NO SSA figure. So `p.ssa` is undefined there while `p.age < 62` is false, and the assertion fails at that one
point. No implementation can satisfy both the spec and this line. The spec lists RT9-U6, RT10-U1, RT10-U5 and RT10-U8 as
the UI assertions that may change, and names RT10-U11 among those that must stay. Acceptance #7 would count an edit here
as a defect. Proposed amendment (one line, under the RT10-U11 describe):
`for (const p of v.points) expect(p.ssa === undefined, String(p.age)).toBe(p.age < 62 || p === v.points.at(-1));`
It was NOT applied.

## Files changed

- `apps/web/lib/domain/retirementProjection.ts`: the surplus deposit `D(t)` into O after the withdrawal and before growth;
  `monthlyDraws.ssa` is now the full benefit; RT9/RT10 header comments rewritten; new RT11 header.
- `apps/web/lib/retirementView.ts`: point `ssa` is now the window's full benefit (once-rounded cents / 100), new point key
  `ssaMonths` (|A|); new exports `windowSsa`, `WindowSsa`, `ssaMonthlyCents`; header comments.
- `apps/web/components/charts/RetirementProjectionChart.tsx`: sentence "a year" for |A| = 12 and "over the next N
  month(s)" otherwise, monthly from `ssaMonthlyCents`; the track label uses the first carrying point's monthly figure;
  comments. No colour, ReferenceLine, height or legend change.
- `apps/web/lib/domain/retirementProjection.test.ts`: superseded entries 1, 3-8 edited in place; RT11-P1..P14 added.
- `apps/web/lib/retirementUi.test.ts`: superseded entries 9-12 edited in place; RT11-U1..U13 added.
- No extra helper file (acceptance #12 prints 0). The fixture, contracts, store, route, page and form are untouched.

Behaviour note beyond the worked examples: an unknown (overflow) drawdown has empty draws, so its today point no longer
carries `ssa` (RT9 put one there from the typed amount). This follows "a point with no SSA window has no `ssa`".

## Superseded assertions: answer to entry 2

No `RT9_SETS` entry has a typed benefit above `spend/12` (largest ratio is S2 and S6 equal, where the benefit equals the
spend). RT9-P12 and RT9-P13 are unedited.

## Fixture counts

Projection fixture: 46 entries; 16 with a benefit in force; 1 surplus set (`Z3 (benefit above spend)`); 30 with no
benefit in force. View fixture: 25 entries; 1 surplus set (`VZ3`). The 30 no-benefit projection sets deep-equal the fixture
after stripping only `monthlyDraws` (RT10-P1, RT11-P1), and the in-force non-surplus ones do too. The no-benefit view sets
deep-equal the fixture after RT10's own strip (RT11-U1).

## Every removed line in the two test files, mapped to "Superseded assertions"

```
## apps/web/lib/domain/retirementProjection.test.ts
@@ -49 +49,2 @@
-//   - SSA covered, min(b, spend/12) × inflation^(t/12)  → `drawdown.monthlyDraws.ssa[t]`
@@ -1437 +1454,3 @@ describe('RT9-P14 no spend and spend 0', () => {
-    for (const v of r.drawdown.monthlyCents) expect(v).toBe(1_500_000);
@@ -1521 +1570,2 @@ describe('RT10-P1 additivity against the 0b3213e baseline', () => {
-      expect(stripRt10(r), name).toEqual(result);
@@ -1589,2 +1639,3 @@ describe('RT10-P4 Social Security covers only the spend', () => {
-    for (let t = 0; t < 456; t++) expect(draw(z3, t), `t=${t}`).toEqual({ k: 0, s: 100_000, o: 0, u: 0 });
@@ -1589,2 +1639,3 @@ describe('RT10-P4 Social Security covers only the spend', () => {
-    expect(z3.drawdown.monthlyDraws.ssa).not.toContain(150_000);
@@ -1595 +1646,5 @@ describe('RT10-P4 Social Security covers only the spend', () => {
-      r.drawdown.monthlyDraws.ssa.forEach((s, t) => expect(s, `${name} t=${t}`).toBeLessThanOrEqual(W(input, t) + 1e-6));
@@ -1645,2 +1700,3 @@ describe('RT10-P7 conservation', () => {
-      if (last) expect(sum, `${name} t=${t}`).toBeLessThanOrEqual(W(input, t) + 0.5);
@@ -1645,2 +1700,3 @@ describe('RT10-P7 conservation', () => {
-      else expect(Math.abs(sum - W(input, t)), `${name} t=${t}`).toBeLessThanOrEqual(0.5);
@@ -1656 +1712 @@ describe('RT10-P7 conservation', () => {
-      return d.k401[t] + d.ssa[t] + d.other[t] + d.uncovered[t] < W(input, t) - 0.5;
@@ -1682 +1738,2 @@ describe('RT10-P8 the draws are the pools the projection reported', () => {
-      o = (o - d.other[t]) * g;
@@ -1743 +1800,2 @@ describe('RT10-P11 empty and boundary', () => {
- * O. Social Security covers min(benefit, spend/12) of a claimed month. A phase-2 month whose shortfall is at least half a
@@ -1779 +1837 @@ function rt10Reference(input: RetirementProjectionInput) {
-      ss = claimed ? Math.min(benefit, spendM) * infl : 0;
@@ -1885 +1943,2 @@ describe('RT10-P14 the 401k waits for V; the benefit covers min(typed, spend/12)
-      const expected = t >= from ? Math.min(ssa.monthlyCents, input.annualSpendCents! / 12) * Math.pow(q, t / 12) : 0;
## apps/web/lib/retirementUi.test.ts
@@ -1114 +1128 @@ describe('RT9-U6 the SSA benefit line (owner 2026-12-31)', () => {
-    const v = VS3(); // claim 62; the fixture's yearly benefit is 12 × the typed monthly amount
@@ -1118 +1134,7 @@ describe('RT9-U6 the SSA benefit line (owner 2026-12-31)', () => {
-      else expect(p.ssa, String(p.age)).toBeCloseTo(12_000 * Math.pow(f, p.age - 60), 2);
@@ -1160 +1182,7 @@ const RT10_POINT_KEYS = ['balances', 'source'] as const;
-const stripPoints = (v: RetirementView): RetirementView => {
@@ -1166 +1194 @@ const stripPoints = (v: RetirementView): RetirementView => {
-      for (const k of RT10_POINT_KEYS) delete out[k];
@@ -1181 +1227,3 @@ describe('RT10-U1 additivity against the 0b3213e baseline', () => {
-      expect(stripPoints(v), name).toEqual(result);
@@ -1288,2 +1338,4 @@ describe('RT10-U5 Z3: a benefit above the spend', () => {
-      expect(p.ssa, p.label).toBe(18_000); // the whole yearly benefit in dollars, as before
@@ -1288,2 +1338,4 @@ describe('RT10-U5 Z3: a benefit above the spend', () => {
-      expect(bal10(p), p.label).toEqual([['other', 1_000_000]]);
@@ -1291 +1343 @@ describe('RT10-U5 Z3: a benefit above the spend', () => {
-      else expect(src10(p), p.label).toEqual([['ssa', 1_200_000, 100]]);
@@ -1293 +1345 @@ describe('RT10-U5 Z3: a benefit above the spend', () => {
-    expect(v.points.some((p) => p.source?.lines.some((l) => l.cents === 1_800_000))).toBe(false);
@@ -1377 +1429 @@ describe('RT10-U8 the tooltip body markup', () => {
-    age: 62, label: 'Age 62', value: 30_000, today: false, k401: 10_000, other: 20_000, ssa: 18_000,
```

Mapping: line 49 is the RT10 header comment (meaning of the SSA draw). RT9-P14 loop: entry 1. RT10-P1 deep-equal: entry 3
(now skipped only for `RT11_SURPLUS_SETS`). RT10-P4 three lines: entry 4. RT10-P7 two `expect` lines and the
discriminating filter: entry 5. RT10-P8 `o = ...`: entry 6. The rt10Reference comment and `ss = ...`: entry 7 (hunk header
shows the RT10-P11 describe because the reference sits between P11 and P12). RT10-P14 `const expected`: entry 8. RT9-U6
two lines: entry 9. `stripPoints` signature/loop and the RT10-U1 deep-equal: entry 10. RT10-U5 four lines: entry 11.
RT10-U8 `FULL` literal (gains `ssaMonths: 12`): entry 12.

## Acceptance

### 1
```
exit=0
```
### 2 (run in the background into `$TMPDIR/rt11-eslint.txt`; the pages-directory line is eslint's standing notice)
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```
### 3 (before: `Tests 382 passed (382)` and N0 = 134, GATES.md G0)
```
      Tests  1 failed | 495 passed (496)
      14
      13
     134
```
FAIL. The one failure is RT10-U11, see "Spec conflict". RT11-P ids 14, RT11-U ids 13, RT1/RT2/RT8/RT9/RT10 ids 134 = N0.
### 4
```
114
```
(The count includes one line per `it.each` row, so it exceeds 27.)
### 5
```
all-present
exit=0
```
### 6
```
       0
0b3213e 46 25
exit=0
```
### 7
```
0
0
       0
       0
```
### 8
```
       3
1
1
0
```
### 9
```
1
apps/web/lib/retirementView.ts:0
apps/web/components/charts/RetirementProjectionChart.tsx:2
4
5
4
2
7
2
11
```
### 10
```
       0
```
### 11
```
       0
```
### 12
```
       0
```
### 13
```
       0
```
### 14
```
       0
```
### 15
```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  13 passed (13)
   Start at  12:26:38
   Duration  2.26s (tests 89%, import 8%, transform 3%)

exit=0
```
### 16 (tail; `next dev` was not run, so `.next/dev` was not removed)
```
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```
### 17 (before the run: `git ls-files -o --exclude-standard | grep ' 2\.'` printed nothing; dataless count 0)
```
AssertionError: 64.66666666666667: expected true to be false // Object.is equality

- Expected
+ Received

- false
+ true

 ❯ lib/retirementUi.test.ts:1540:74
    1538|     // RT9-U5 shape: the SSA yearly figure is still on every point fro…
    1539|     const v = VS3();
    1540|     for (const p of v.points) expect(p.ssa === undefined, String(p.age…
       |                                                                          ^
    1541|   });
    1542| });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed | 204 passed (205)
      Tests  1 failed | 4125 passed (4126)
   Start at  12:27:30
   Duration  13.85s (tests 55%, import 33%, transform 11%, worker 1%)

    Isolate  205 workers spawned · ~143ms startup each (spawn + environment, per file)
             at least ~4.05s faster with isolate: false — reuses workers across files instead of one per file

exit=1
```
FAIL, the same single assertion as #3. No other file failed, so none of the tolerated pre-existing failures occurred in
this run. The clean-HEAD full-suite count was not re-measured here; the after count is the HEAD count plus the 114 new
cases in the two retirement files (382 to 496).

## Worked examples: view output (fabricated, `zqrt11_` ids)

Printed by a scratch script (`buildRetirementView` + `projectRetirement`, nothing stored). For A6 the last line is an
independent running-factor reference written apart from the implementation.

```
### A2: lasts={"kind":"past","age":100} E=456 gap=null split=null firstDepositMonth=0 card=Lasts past 100
  age 62 n=0: Balances [other 1000000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 63 n=12: Balances [other 1600000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 64 n=24: Balances [other 2200000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 65 n=36: Balances [other 2800000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 99 n=444: Balances [other 23200000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 100 n=456: Balances [other 23800000] | Source [none] | SSA none
### A3(b): lasts={"kind":"past","age":100} E=480 gap=null split=null firstDepositMonth=60 card=Lasts past 100
  age 60 n=0: Balances [other 6000000] | Source [none] | SSA none
  age 61 n=12: Balances [other 6000000] | Source [none] | SSA none
  age 62 n=24: Balances [other 6000000] | Source [none] | SSA none
  age 63 n=36: Balances [other 6000000] | Source [none] | SSA none
  age 64 n=48: Balances [other 6000000] | Source [none] | SSA none
  age 65 n=60: Balances [other 6000000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 66 n=72: Balances [other 7200000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 67 n=84: Balances [other 8400000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 68 n=96: Balances [other 9600000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 69 n=108: Balances [other 10800000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 70 n=120: Balances [other 12000000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 100 n=480: Balances [other 48000000] | Source [none] | SSA none
### A4: lasts={"kind":"past","age":100} E=480 gap={"startMonths":5,"endMonths":12} split={"k401Cents":10000000,"otherCents":1000000} firstDepositMonth=12 card=Lasts past 100 / Uncovered from age 60 to 61
  age 60 n=0: Balances [k401 10000000, other 1000000, total 11000000] | Source [other 1000000 (42%), uncovered 1400000 (58%)] | SSA none
  age 61 n=12: Balances [k401 10000000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 62 n=24: Balances [k401 10000000, other 1200000, total 11200000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 63 n=36: Balances [k401 10000000, other 2400000, total 12400000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 99 n=468: Balances [k401 10000000, other 45600000, total 55600000] | Source [ssa 3600000 (100%)] | SSA ssaCents 3600000, |A| 12, monthly 300000
  age 100 n=480: Balances [k401 10000000, other 46800000, total 56800000] | Source [none] | SSA none
### A6: lasts={"kind":"past","age":100} E=480 gap=null split=null firstDepositMonth=0 card=Lasts past 100
  age 60 n=0: Balances [other 5000000] | Source [ssa 3793949 (100%)] | SSA ssaCents 3793949, |A| 12, monthly 316162
  age 61 n=12: Balances [other 6264650] | Source [ssa 4249223 (100%)] | SSA ssaCents 4249223, |A| 12, monthly 354102
  age 62 n=24: Balances [other 7681058] | Source [ssa 4759130 (100%)] | SSA ssaCents 4759130, |A| 12, monthly 396594
  age 63 n=36: Balances [other 9267434] | Source [ssa 5330226 (100%)] | SSA ssaCents 5330226, |A| 12, monthly 444186
  age 99 n=468: Balances [other 870033352] | Source [ssa 315205956 (100%)] | SSA ssaCents 315205956, |A| 12, monthly 26267163
  age 100 n=480: Balances [other 975102004] | Source [none] | SSA none
### A7: lasts={"kind":"past","age":100} E=480 gap={"startMonths":0,"endMonths":12} split=null firstDepositMonth=12 card=Lasts past 100 / Uncovered from age 60 to 61
  age 60 n=0: Balances [k401 3000000] | Source [uncovered 1200000 (100%)] | SSA none
  age 61 n=12: Balances [k401 3000000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 62 n=24: Balances [k401 3000000, other 600000, total 3600000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 63 n=36: Balances [k401 3000000, other 1200000, total 4200000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 99 n=468: Balances [k401 3000000, other 22800000, total 25800000] | Source [ssa 1800000 (100%)] | SSA ssaCents 1800000, |A| 12, monthly 150000
  age 100 n=480: Balances [k401 3000000, other 23400000, total 26400000] | Source [none] | SSA none
### A6 reference: total t=0 5000000, t=12 6264650, t=24 7681058; SSA window n=0 3793949 (monthly 316162), n=12 4249223 (monthly 354102)
```

## Not done here

- The 390 px and desktop screenshot probe: left to the orchestrator's harness, as dispatched.
- The fixture-regeneration check in a throwaway worktree of `0b3213e`: the reviewer's step per the spec.
- Nothing committed or pushed.


## G3 cycle: REVIEW-1 N1 and N4 (implementer, 2026-12-31, after the orchestrator's A1)

`git status` before starting: the same five source/test files modified, `plan/QUEUE.md` modified, the task folder
untracked. A1 (the RT10-U11 end-point line) was already in `retirementUi.test.ts`. Its expect line begins with `for`, so
acceptance #7 does not count it.

### N1: a surplus set with growth, inflation and S > 0

- Added `A4_GROWTH` = A4 shape (`two(10_000_000, 1_000_000)`, claim 61, so S = 12, benefit 300,000) with growth 500 bp and
  inflation 300 bp. It is listed in `RT11_EXAMPLES`, so RT11-P8 (conservation) and RT11-P9 (independent reference) cover it.
- I did not edit RT10-P8 or its set list, because the cycle allows new tests only. The rebuild with the deposit is the new
  RT11-P15. It mirrors RT10-P8's rebuild with the spec's month order (pay, deposit `D(t)` inflated from today, grow) and runs
  over every RT11 set, `A4_GROWTH` included. A second RT11-P15 case pins that the set discriminates: S = 12, growth and
  inflation above 0, and a deposit every month from S.

Mutation 1, the deposit after growth (`o = (o - payO + deposit) * g` becomes `o = (o - payO) * g + deposit` in
`retirementProjection.ts`). Two RT files, failures grouped by test:
```
   1       Tests  2 failed | 534 passed (536)
   1  FAIL  lib/domain/retirementProjection.test.ts > RT11-P15 set A4 with growth and inflation
   1  FAIL  lib/domain/retirementProjection.test.ts > RT11-P9 set A4 with growth and inflation
```

Mutation 2, the deposit inflated from the claim month (`surplusMonthly * inflate` becomes
`surplusMonthly * Math.pow(inflation, (t - S) / 12)`):
```
   1       Tests  2 failed | 534 passed (536)
   1  FAIL  lib/domain/retirementProjection.test.ts > RT11-P15 set A4 with growth and inflation
   1  FAIL  lib/domain/retirementProjection.test.ts > RT11-P9 set A4 with growth and inflation
```

After each mutation the file was restored from a copy, and `cmp` confirmed it was byte-identical.

### N4: no zero shown for a missing monthly figure

In `RetirementProjectionChart.tsx` the three `ssaMonthlyCents(...) ?? 0` uses are gone.
- The sentence prints "(… a month)" only when the monthly figure is non-null.
- The track label prints " · …/mo" only when it is non-null. Otherwise the label reads "Social Security" alone.
- The literal "a year (" stays in the source (acceptance #9, RT11-U12).
- New test RT11-U14 checks the null case (no "a month", no "/mo", no zero amount) and a negative control (both parts
  present when the figure exists).

### Re-run outputs (verbatim)

iCloud conflict copies before the suite (`git ls-files -o --exclude-standard | grep ' 2\.'`, grep exit 1 means none):
```
copies-grep-exit=1
```
#### 1
```
exit=0
```
#### 3
```
      Tests  536 passed (536)
      15
      14
     134
```
#### 5
```
all-present
exit=0
```
#### 7
```
0
0
       0
       0
```
#### Full unit suite (`cd apps/web && npx vitest run; echo "exit=$?"`, tail)
```

 Test Files  205 passed (205)
      Tests  4166 passed (4166)
   Start at  12:44:10
   Duration  14.95s (tests 54%, import 33%, transform 11%, worker 1%)

    Isolate  205 workers spawned · ~154ms startup each (spawn + environment, per file)
             at least ~4.35s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```
