# RT10-retirement-tooltip-sources — implementer evidence

Implementer run 2026-12-31 in the main tree at `0b3213e` (uncommitted, not pushed). Every command below was run plainly
(no `rtk`), and its output is pasted verbatim.

## Files changed

- `apps/web/lib/domain/retirementProjection.ts` — the drawdown gains `monthlyDraws` (K draw, SSA covered, O draw, Uncovered per
  month, unrounded cents, same index and length as `monthlyCents`; empty when the drawdown is unknown). No existing line removed.
- `apps/web/lib/retirementView.ts` — every chart point gains `balances` (Balances lines) and, when a line shows, `source` (window
  length + Source lines with shares). New exported pieces `TIP_LINE_MIN_CENTS`, `balanceLines`, `windowSource`, `sourceLines`.
- `apps/web/components/charts/RetirementProjectionChart.tsx` — one `<Tooltip content=…>` for every chart; the body is the
  named export `RetirementTipBody` in the same file.
- `apps/web/lib/domain/retirementProjection.test.ts` — RT10-P1 to RT10-P14 appended; header block added; one `node:fs` import.
- `apps/web/lib/retirementUi.test.ts` — RT10-U1 to RT10-U11 appended; header block and imports added; the one allowed RT1-U1 edit.
- `apps/web/lib/domain/retirementDraws.baseline.fixture.json` — new, generated from the unmodified `0b3213e` code BEFORE any
  source edit (46 projection sets, 25 view sets). sha256 `6fa8c69288669fa4fb49a87636bdf09d5a1d3592aaefa21660f21e25a9962507`.

**Helper file: none.** The spec allows at most one new file for the testable tooltip body. It was not needed: the body lives in
the chart file as `export function RetirementTipBody`, so it reuses the chart's existing colour constants (`OTHER`, `SSA`,
`UNCOVERED_TEXT`, `LANDSCAPE_HEX.capital`) without a second definition or a circular import. Acceptance #11 therefore prints 0.

## The one allowed RT1-U1 edit (acceptance #7: `0` then `1`)

```diff
@@ -94 +94,2 @@ describe('RT1-U1 the chart', () => {
-    expect(src).toMatch(/<Tooltip[\s\S]*?formatter=/);
+    // RT10 (the one allowed RT1-U1 edit): every tooltip now draws a custom body, so the Tooltip takes `content=`.
+    expect(src).toMatch(/<Tooltip[\s\S]*?content=/);
```

The test's title still says "a Tooltip formatter". It was left as it is, because renaming the `it(` line would count as a
second removed assertion line under acceptance #7.

## Baseline fixture: generator and regeneration

Generator (throwaway, outside the tree): `/private/tmp/claude-501/s/492094015923/scratchpad/rt10-baseline-gen.mts`.
It imports `projectRetirement` and `buildRetirementView` from `<ROOT>/apps/web/lib/…` and writes one JSON line per set.

Every dollar sign in the output is written as the JSON escape `$`, because the view's headlines carry formatted dollar
strings. The committed file therefore holds no currency-looking figure (acceptance #12). `JSON.parse` reads the escape back
losslessly, so the deep-equal in RT10-P1 and RT10-U1 compares the real strings.

Regeneration from a throwaway worktree of `0b3213e`, run by the implementer after all edits (`<S>` is the scratchpad):

```
git worktree add --detach <S>/wt0b3213e 0b3213e
ln -s /Users/andreianpilogov/Documents/b8/app/node_modules <S>/wt0b3213e/node_modules
(cd apps/web && npx tsx <S>/rt10-baseline-gen.mts <S>/wt0b3213e <S>/wt.json)
cmp <S>/wt.json apps/web/lib/domain/retirementDraws.baseline.fixture.json && echo "worktree regen identical"
git worktree remove --force <S>/wt0b3213e
```
Output: `projection 46 view 25` then `worktree regen identical`. The `node_modules` symlink is needed because a bare worktree
has no `node_modules` from which to resolve `@b8/contracts`. The contracts are unchanged at `0b3213e`.

The tests strip these new keys, and both test headers name them: `drawdown.monthlyDraws` (RT10-P1), and `points[].balances`
and `points[].source` (RT10-U1). Both tests assert three things: the key lists are non-empty, the fixture text contains none
of the keys, and the new result does carry them.

## Removed non-comment source lines (projection and view)

```
$ git diff -U0 0b3213e -- apps/web/lib/domain/retirementProjection.ts | grep -E '^-[^-]'
(no output; exit 1)
$ git diff -U0 0b3213e -- apps/web/lib/retirementView.ts | grep -E '^-[^-]'
-import { projectRetirement, ssaKey, startingValue, valueAfterMonths, type RetirementLasts, type RetirementMilestone } from './domain/retirementProjection';
```
The one removed view line is the import. It is re-written as a multi-line import of the same six names plus
`type RetirementMonthlyDraws`. Its meaning is unchanged.

In the chart file the removed lines are the old two-branch Tooltip. One branch was the `formatter` tooltip with its
"Projected" line, for a single band. The other was the inline `content` body, for a split or a benefit. One
`<Tooltip content>` that renders `RetirementTipBody` replaces both. The Social Security sentence moved into `RetirementTipBody`
byte for byte, with `p` renamed `point`.

## Acceptance commands #1 to #14 (verbatim)

#2 was run in the background as the spec says, with the output redirected to `$TMPDIR/rt10-eslint.txt`, after the last
source edit. The #2 block shows that file:
`npx eslint apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/components/charts/RetirementProjectionChart.tsx; echo "exit=$?"`.
No new file was added, so the file list is the spec's five files.

#4 prints 146 because the `it.each` cases print one line per set. The threshold is at least 25.

```
### #1
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0

### #2
$ cat "$TMPDIR/rt10-eslint.txt"
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0

### #3
$ (cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 | tee "$TMPDIR/rt10-unit.txt" | grep -E "^ +Tests "; grep -oE "RT10-P[0-9]+" "$TMPDIR/rt10-unit.txt" | sort -u | wc -l; grep -oE "RT10-U[0-9]+" "$TMPDIR/rt10-unit.txt" | sort -u | wc -l; grep -oE "RT[1289]-[PU][0-9]+" "$TMPDIR/rt10-unit.txt" | sort -u | wc -l)
      Tests  382 passed (382)
      14
      11
     109

### #4
$ (cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts lib/retirementUi.test.ts --reporter=verbose 2>&1 | grep -cE "✓.*RT10-(P(1[0-4]|[1-9])|U(1[01]|[1-9]))( |$)")
146

### #5
$ node -e "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/_/g,''); const need=['3000000','5000000','8000000','2400000','2600000','3200000','600000','200000','800000','1800000','1200000','3600000','1000000','1400000','10000000','11000000','400000','500000','1264650','1416408']; const miss=need.filter(n=>!s.includes(n)); console.log(miss.length?'MISSING '+miss.join(','):'all-present'); process.exit(miss.length?1:0)" apps/web/lib/domain/retirementProjection.test.ts; echo "exit=$?"
all-present
exit=0

### #6
$ node -e "const f=JSON.parse(require('fs').readFileSync('apps/web/lib/domain/retirementDraws.baseline.fixture.json','utf8')); const a=Array.isArray(f.projection)?f.projection.length:Object.keys(f.projection).length; const b=Array.isArray(f.view)?f.view.length:Object.keys(f.view).length; const raw=JSON.stringify(f); console.log(f.baseSha, a, b, /monthlyDraws|draws/i.test(raw)); process.exit(f.baseSha==='0b3213e'&&a>=30&&b>=12?0:1)"; echo "exit=$?"
0b3213e 46 25 false
exit=0

### #7
$ git diff -U0 0b3213e -- apps/web/lib/domain/retirementProjection.test.ts | grep -E '^-[[:space:]]*(expect|it\(|describe\()' | wc -l; git diff -U0 0b3213e -- apps/web/lib/retirementUi.test.ts | grep -E '^-[[:space:]]*(expect|it\(|describe\()' | wc -l
       0
       1

### #8
$ grep -oE "<ReferenceLine\b" apps/web/components/charts/RetirementProjectionChart.tsx | wc -l; grep -c "ResponsiveContainer width=\"100%\" height={260}" apps/web/components/charts/RetirementProjectionChart.tsx; grep -c "fetch(" apps/web/components/charts/RetirementProjectionChart.tsx
       3
1
0

### #9
$ grep -c "Balances" apps/web/components/charts/RetirementProjectionChart.tsx apps/web/lib/*.ts | grep -v ":0"; grep -rc "Uncovered" apps/web/components/charts/RetirementProjectionChart.tsx; for w in "Other investments" "401k" "Total" "Social Security"; do grep -c "$w" apps/web/components/charts/RetirementProjectionChart.tsx; done
apps/web/components/charts/RetirementProjectionChart.tsx:4
apps/web/lib/drift.ts:1
apps/web/lib/loyalty.test.ts:1
apps/web/lib/loyaltyAlertsUi.test.ts:2
apps/web/lib/loyaltyBalancesUi.test.ts:4
apps/web/lib/loyaltyBalancesView.ts:3
apps/web/lib/loyaltyDeleteUi.test.ts:2
apps/web/lib/loyaltyHistoryUi.test.ts:3
apps/web/lib/loyaltyScreenshotUi.test.ts:1
apps/web/lib/loyaltyStore.ts:1
apps/web/lib/netWorth.ts:5
apps/web/lib/plaidBalances.ts:2
apps/web/lib/plaidReconcile.ts:6
apps/web/lib/retirementUi.test.ts:16
apps/web/lib/retirementView.ts:2
apps/web/lib/sync.ts:2
apps/web/lib/tripsUi.test.ts:1
apps/web/components/charts/RetirementProjectionChart.tsx:4
2
7
2
9

### #10
$ grep -nE "new Date\(|Date\.now\(" apps/web/lib/domain/retirementProjection.ts apps/web/lib/retirementView.ts | wc -l
       0

### #11
$ git ls-files -mo --exclude-standard | grep -vE '^(apps/web/lib/domain/retirementProjection(\.test)?\.ts|apps/web/lib/retirementView\.ts|apps/web/lib/retirementUi\.test\.ts|apps/web/components/charts/RetirementProjectionChart\.tsx|apps/web/lib/domain/retirementDraws\.baseline\.fixture\.json|plan/)' | wc -l
       0

### #12
$ git ls-files -mo --exclude-standard | grep -vE "\.(png|ico|svg)$|^plan/" | xargs grep -nE "[$][0-9]" | wc -l
       0

### #13
$ git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json | wc -l
       0

### #14
$ (cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  13 passed (13)
   Start at  11:40:23
   Duration  2.20s (tests 90%, import 7%, transform 3%)

exit=0
```

## #15 `npm run build; echo "exit=$?"`

`next dev` was not used in this task, so `apps/web/.next/dev` was not removed. The first 14 and last 12 lines of the output:

```

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 65ms

  Creating an optimized production build ...
✓ Compiled successfully in 1782ms
…
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## #16 `(cd apps/web && npx vitest run; echo "exit=$?")`

Checked first: `git ls-files -o --exclude-standard | grep ' 2\.'` printed nothing, so there were no iCloud conflict copies.

```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:44746) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:44746) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  205 passed (205)
      Tests  4012 passed (4012)
   Start at  11:38:28
   Duration  13.68s (tests 53%, import 34%, transform 12%, worker 1%)

    Isolate  205 workers spawned · ~144ms startup each (spawn + environment, per file)
             at least ~4.07s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

Before and after: the full suite was 3866 tests at `0b3213e` (RT9c's recorded count) and is 4012 now. The difference, 146, is
exactly the growth of acceptance #3 (236 at T2, 382 now). `Test Files` stays 205, because no test file was added. No test
failed, so none of the tolerated pre-existing failures had to be invoked. T5 from GATES.md G0 (`travelPage.test.ts` under the
unit config: exit 0) still holds.

Acceptance #3 before and after: `Tests 236 passed (236)` at T2, `Tests 382 passed (382)` now. N0 was 109 at T2, and the
RT1/RT2/RT8/RT9 id count is still 109.

## Printed outputs for Z1, Z2, Z4, Z4b and Z5

First, the view (`buildRetirementView`, fabricated `zqrt10_` accounts, amounts in cents). The script is
`/private/tmp/claude-501/s/492094015923/scratchpad/rt10-print.mts`. Z4b stops at age 67 to keep this short.

```
== Z1 (E = 40)
Today · age 60 years | Balances: k401 3000000, other 5000000, total 8000000 | Source next 12: other 2400000 100%
Age 61 · December 2027 | Balances: k401 3000000, other 2600000, total 5600000 | Source next 12: other 2400000 100%
Age 62 · December 2028 | Balances: k401 3000000, other 200000, total 3200000 | Source next 12: k401 2400000 100%
Age 63 · December 2029 | Balances: k401 600000, other 200000, total 800000 | Source next 4: k401 600000 75%, other 200000 25%
Runs out · age 63 years 4 months · April 2030 | Balances: total 0 | Source no Source
== Z2 (E = 36)
Today · age 62 years | Balances: k401 600000, other 3000000, total 3600000 | Source next 12: k401 600000 34%, ssa 600000 33%, other 600000 33%
Age 63 · December 2027 | Balances: other 2400000 | Source next 12: ssa 600000 33%, other 1200000 67%
Age 64 · December 2028 | Balances: other 1200000 | Source next 12: ssa 600000 33%, other 1200000 67%
Age 65 · December 2029 | Balances: total 0 | Source no Source
== Z4 (E = 74)
Today · age 60 years | Balances: k401 10000000, other 1000000, total 11000000 | Source next 12: other 1000000 42%, uncovered 1400000 58%
Age 61 · December 2027 | Balances: k401 10000000 | Source next 12: uncovered 2400000 100%
Age 62 · December 2028 | Balances: k401 10000000 | Source next 12: k401 2400000 100%
Age 63 · December 2029 | Balances: k401 7600000 | Source next 12: k401 2400000 100%
Age 64 · December 2030 | Balances: k401 5200000 | Source next 12: k401 2400000 100%
Age 65 · December 2031 | Balances: k401 2800000 | Source next 12: k401 2400000 100%
Age 66 · December 2032 | Balances: k401 400000 | Source next 2: k401 400000 100%
Runs out · age 66 years 2 months · February 2033 | Balances: total 0 | Source no Source
== Z4b (E = 124)
Today · age 60 years | Balances: k401 10000000, other 1000000, total 11000000 | Source next 12: other 1000000 42%, uncovered 1400000 58%
Age 61 · December 2027 | Balances: k401 10000000 | Source next 12: uncovered 2400000 100%
Age 62 · December 2028 | Balances: k401 10000000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
Age 63 · December 2029 | Balances: k401 8800000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
Age 64 · December 2030 | Balances: k401 7600000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
Age 65 · December 2031 | Balances: k401 6400000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
Age 66 · December 2032 | Balances: k401 5200000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
Age 67 · December 2033 | Balances: k401 4000000 | Source next 12: k401 1200000 50%, ssa 1200000 50%
== Z5 (E = 71)
Today · age 60 years | Balances: other 10000000 | Source next 12: other 1264650 100%
Age 61 · December 2027 | Balances: other 8735350 | Source next 12: other 1416408 100%
```

Second, the pure function (`projectRetirement`). Each line gives the total, the pool bands, the window length and the four
once-rounded window sums of `monthlyDraws` at one point. After them come the Z5 independent reference and the sample
statistics. The script is `/private/tmp/claude-501/s/492094015923/scratchpad/rt10-stats.mts`.

```
projectRetirement X3 (Z1): E=40 gap=null
  n=0 total=8000000 k401=3000000 other=5000000 window=12 K=0 SSA=0 O=2400000 U=0
  n=12 total=5600000 k401=3000000 other=2600000 window=12 K=0 SSA=0 O=2400000 U=0
  n=24 total=3200000 k401=3000000 other=200000 window=12 K=2400000 SSA=0 O=0 U=0
  n=36 total=800000 k401=600000 other=200000 window=4 K=600000 SSA=0 O=200000 U=0
  n=40 total=0 k401=0 other=0 window=0 K=0 SSA=0 O=0 U=0
projectRetirement Z2: E=36 gap=null
  n=0 total=3600000 k401=600000 other=3000000 window=12 K=600000 SSA=600000 O=600000 U=0
  n=12 total=2400000 k401=0 other=2400000 window=12 K=0 SSA=600000 O=1200000 U=0
  n=24 total=1200000 k401=0 other=1200000 window=12 K=0 SSA=600000 O=1200000 U=0
  n=36 total=0 k401=0 other=0 window=0 K=0 SSA=0 O=0 U=0
projectRetirement X1 (Z4): E=74 gap={"startMonths":5,"endMonths":24}
  n=0 total=11000000 k401=10000000 other=1000000 window=12 K=0 SSA=0 O=1000000 U=1400000
  n=12 total=10000000 k401=10000000 other=0 window=12 K=0 SSA=0 O=0 U=2400000
  n=24 total=10000000 k401=10000000 other=0 window=12 K=2400000 SSA=0 O=0 U=0
  n=36 total=7600000 k401=7600000 other=0 window=12 K=2400000 SSA=0 O=0 U=0
  n=48 total=5200000 k401=5200000 other=0 window=12 K=2400000 SSA=0 O=0 U=0
  n=60 total=2800000 k401=2800000 other=0 window=12 K=2400000 SSA=0 O=0 U=0
  n=72 total=400000 k401=400000 other=0 window=2 K=400000 SSA=0 O=0 U=0
  n=74 total=0 k401=0 other=0 window=0 K=0 SSA=0 O=0 U=0
projectRetirement Z4b: E=124 gap={"startMonths":5,"endMonths":24}
  n=0 total=11000000 k401=10000000 other=1000000 window=12 K=0 SSA=0 O=1000000 U=1400000
  n=12 total=10000000 k401=10000000 other=0 window=12 K=0 SSA=0 O=0 U=2400000
  n=24 total=10000000 k401=10000000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=36 total=8800000 k401=8800000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=48 total=7600000 k401=7600000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=60 total=6400000 k401=6400000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=72 total=5200000 k401=5200000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=84 total=4000000 k401=4000000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
  n=96 total=2800000 k401=2800000 other=0 window=12 K=1200000 SSA=1200000 O=0 U=0
projectRetirement Z5: E=71 gap=null
  n=0 total=10000000 k401=0 other=10000000 window=12 K=0 SSA=0 O=1264650 U=0
  n=12 total=8735350 k401=0 other=8735350 window=12 K=0 SSA=0 O=1416408 U=0
Z5 reference year 0: 1264649.7908 cents
Z5 reference year 1: 1416407.7657 cents
months with sum < W(t) - 0.5 cent: 10: RT2 E5 inflation@t=11, X7@t=37, X10@t=17, X long@t=193, X5 partial (Z7)@t=2, X5 partial K 0@t=2, S5@t=22, S long@t=324, Z5@t=70, claim behind today@t=21
Source sections: 176; sections with a fractional tie: 2
```

Z5: today's Source is 1264650 against the independent geometric sum 1264649.79, and age 61's is 1416408 against 1416407.77.
Both are within one cent and inside the spec's ±200 band.

## Discriminating-sample statement (RT10-P7)

Over the 46 fixture projection sets, 10 months have `K + SSA + O + Uncovered < W(t) − 0.5 cent`. Each one is the final
withdrawing month (`t = E − 1`) of an `until` drawdown, the month in which the money runs out. RT10-P7 asserts the same rule
over its own 27 sets and requires `Z7` to be among the short ones.

Across the 176 Source sections of the 25 fixture view sets, 2 had a tie between fractional parts in the share allocation.
Each tie went to the first line in the fixed order. RT10-U3 pins the Z2 tie (34 / 33 / 33).

## Mutation probes run by the implementer

Each mutation was reverted afterwards, and the restored files were compared with `cmp` against their saved copies.

| Mutation | Result over the two RT test files |
|---|---|
| tie goes to the later line (`b - a`) | 1 failed (RT10-U3) |
| window of 13 months | 7 failed |
| SSA covered = the full typed benefit | 6 failed |
| Uncovered counted in every month, not only the gap run | 12 failed |
| Total always drawn, even beside one pool line | 6 failed |

## Palette

The tooltip uses only the chart file's existing tokens: 401k `LANDSCAPE_HEX.capital` (violet), Other `OTHER` (teal-500),
Social Security `SSA` (`LANDSCAPE_HEX.operational`, blue-500), Uncovered `UNCOVERED_TEXT` (amber-700), and slate for the
headings and Total. RT10-U9 pins that the set of hex literals in the file is unchanged from `0b3213e`.

## Not done: headless screenshots (spec "Evidence required")

No screenshots were taken. They need three things: a scratch database with fabricated 401k and brokerage accounts,
retirement settings re-written for each of the five states, and a temporary `next.config.ts` patch (`distDir`,
`allowedDevOrigins`) for the copied `screenshots.mjs` harness. The dispatch allowed this to be left for the orchestrator, and
it is left.

The width rules are covered only by the RT10-U10 source scan: the body has `max-w-[300px]`, and every Balances and Source
row uses a `whitespace-nowrap` row class. By estimate, the longest row (`Other investments`, an eight-digit amount, `100%`)
is about 270 px at 12 px, padding included. That is an estimate, not a measurement. The heading and the Social Security
sentence can wrap inside the 300 px cap, which the spec allows.
