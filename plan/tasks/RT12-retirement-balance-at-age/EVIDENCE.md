# RT12-retirement-balance-at-age — G2 evidence (implementer)

Run 2026-12-31 in the main tree (`/Users/andreianpilogov/Documents/b8/app`, branch `main`, nothing committed), against
`postgresql://localhost/b8_rt12_throwaway` (migrated to HEAD plus `1795500000000_retirement_balance_age`). Every figure
below is fabricated. Acceptances #5 to #8 were passed at G1 and are not re-run here (the orchestrator's instruction); #12,
#13 and #14 are re-run.

## Files changed by the implementer

- `apps/web/lib/retirementStore.ts`: reads `balance_age` in the SELECT, writes it in the INSERT column list and the
  ON CONFLICT UPDATE clause; an omitted `balanceAge` is written as `RETIREMENT_BALANCE_AGE_DEFAULT`, never substituted on read.
- `apps/web/lib/retirementView.ts`: the fifth (with a spend) or fourth (without) headline "Balance at N" (`balanceHeadline`,
  the five ordered branches); `RetirementFormValues` gains `balanceAge` (prefill `'88'` or the stored value).
- `apps/web/components/RetirementSettingsForm.tsx`: the "Show balance at age" field after "First withdrawal at age",
  spanning both columns, with the caption, `required`, `inputMode="numeric"`, `autoComplete="off"` and `FIELD`. The save
  logic moved, otherwise unchanged, into the exported `submitRetirementSettings` so that RT12-U14 can drive it with a
  stubbed fetch (the repo has no DOM renderer; same pattern as `LoyaltyDeleteMembership`). It refuses a bad balance age with
  the fixed sentence before anything is sent and always puts `balanceAge` in the PUT body.
- `apps/web/app/retirement/page.tsx`: grid class chosen by headline count (`lg:grid-cols-5` for five, `lg:grid-cols-4`
  for four, `grid-cols-2` below lg in both); the old three-card class is gone.
- Tests: `packages/contracts/retirement.test.ts` (RT12-C1..C6), `apps/web/lib/retirementUi.test.ts` (RT12-U1..U16),
  `apps/web/app/api/v1/retirement/retirement.test.ts` (RT12-I1..I8).

Not touched: the projection, its tests and fixture, the chart, the route (acceptance #13 prints `0`), contracts, the
migration and `db/schema.sql` (frozen at G1).

One spec-silent case, decided and stated in the `balanceHeadline` comment: with NO spend, if the growth-only
`valueAfterMonths` leaves the exact range (returns null), the card shows "—" with "Too large to project exactly" rather than
a month under a dash. The spec says branch 3 never applies without a spend; this is not branch 3 (that branch is gated on
a spend) but a fallback for a figure the spec's five branches do not cover. No test fixture reaches it.

## Printed view, B1 to B8 (today 2026-12-30)

Printed by a scratch script (outside the repo) that calls `buildRetirementView` with the spec's fabricated inputs. To keep
currency-shaped strings out of this tracked file, a whole-dollar value is printed as `formatCents(<cents>)`: the page's
`formatCents` shows whole dollars, so the cents shown here are the displayed dollars times 100 (for B5 the card displays
the whole-dollar rounding of the helper's cents).

```
B1 (age 61): title="Balance at 61" value="formatCents(3600000)" sub="December 2027" headlines=5
B2 (age 62): title="Balance at 62" value="formatCents(000)" sub="Ran out at age 62" headlines=5
B3 (age 88): title="Balance at 88" value="formatCents(000)" sub="Ran out at age 62" headlines=5
B4 (age 88): title="Balance at 88" value="formatCents(7200000)" sub="December 2054" headlines=5
B4 (age 100): title="Balance at 100" value="formatCents(7200000)" sub="December 2066" headlines=5
B5 (age 88): title="Balance at 88" value="formatCents(171963800)" sub="December 2054" headlines=4 | valueAfterMonths cents=171963839 independent reference cents=171963838.7042
B6 (age 65): title="Balance at 65" value="—" sub="Age 65 is behind today" headlines=5
B6 (age 67): title="Balance at 67" value="formatCents(6900000)" sub="January 2027" headlines=5
B7 (no linked account): title="Balance at 88" value="—" sub="No balance yet" headlines=5
B7 (linked, no reading): title="Balance at 88" value="—" sub="No balance yet" headlines=5
B8 (overflow): title="Balance at 88" value="—" sub="Too large to project exactly" headlines=5
```

B5 reference iteration: plain doubles, `x = 7_200_000`, multiplied 336 times by `Math.pow(1.12, 1 / 12)`, written in the
test without calling `valueAfterMonths` (RT12-U5). Tolerance 1 cent: `|valueAfterMonths(7_200_000, 1200, 336) − reference|`
is about 0.3 cents here. Independence: the helper does one `Math.pow(1.12, 336 / 12)` and one rounding; the reference
does 336 multiplications of a monthly factor and no rounding. The card is the helper's figure (the same expression the
chart's no-spend points use), and the test also asserts it is strictly above the start, not the start, and not the
chart's value at age 65.

Mutation probe (not an acceptance command): changing `lasts.monthsAhead <= n` to `< n` in `balanceHeadline` makes exactly
`RT12-U2` fail (`1 failed | 27 passed` under `-t "RT12"`); the file was restored and the diff re-checked.

## Earlier assertions edited (acceptance #11)

Acceptance #11 prints `7`, not `0`. The seven lines are below; they are not in #11's allowed classes, but each one changes
by design of this spec, and I could not satisfy #11 as written without leaving them failing:

- The spec makes the balance card the last headline in EVERY projection view (four cards without a spend, five with one).
  Five earlier assertions list every headline's title or value as a whole array, so each gains exactly one trailing
  element; every original element is kept:
  - RT1-U1: `['Today', 'At 58', 'Annual spending']` gains `'Balance at 88'`.
  - RT1-U4 (null start): `['—', '—', '—']` gains `'—'` (No balance yet).
  - RT1-U4 (zero start): `[formatCents(0), formatCents(0), '—']` gains `formatCents(0)` (a zero start grows to zero; normal branch).
  - RT1-U6: `[formatCents(100_000), 'Reached', '—']` gains `formatCents(416_397)` (253 months of 7% growth from 100,000 cents).
  - RT2-U9: `['—', '—', formatCents(2_400_000), '—']` gains `'—'` (No balance yet).
- RT12-U12 requires `retirementFormValues` itself to carry `balanceAge`, so the two RT1/RT2 prefill-shape lines gain it:
  - RT1-U8: `retirementFormValues(null)` toEqual gains `balanceAge: '88'`.
  - RT2-U1: `Object.keys(retirementFormValues(DD)).sort()` gains `'balanceAge'`.

Edited lines inside #11's allowed classes (filtered out by its grep, listed as the spec asks):

- RT1-I2 (route): both `settings).toEqual(...)` lines gain `balanceAge: 88`.
- `headlines).toHaveLength`: RT2-U2 4 to 5, RT2-U4 3 to 4, RT8-U1 4 to 5, RT8-U5 `noSpend` 3 to 4 and `VX1()` 4 to 5.
- RT8-U5 page-source grid-class line: now expects
  `view.headlines.length === 5 ? 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5' : 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'`.

Earlier assertions changed WITHOUT a removed `expect` line (so #11's grep cannot see them), listed for completeness:

- RT1-U11: the multi-line `expect(v.headlines).toEqual([ ... ])` gains a fourth object
  `{ title: 'Balance at 88', value: formatCents(68_776_119), sub: 'June 2055' }` (342 months of 7% growth); the three
  original objects are unchanged.
- RT10-U1 and RT11-U1: `const v = buildRetirementView(input);` became `const v = pre12View(input);`. The frozen baseline
  fixture (`retirementDraws.baseline.fixture.json`, byte-identical per #13) predates the field, so `pre12View` builds the
  view with `balanceAge: 88`, throws unless the last headline is exactly `Balance at 88`, and removes only that one card;
  every other key, including the earlier headlines, is still compared with the baseline.
- Fixtures (not assertions): `balanceAge: 88` added to the UI fixtures `SETTINGS`, `DD`, `TWO` and the contract fixtures
  `SETTINGS`, `ANSWER` (the answer schema requires it; 88 is what an existing row reads back as).
- The import line for `RetirementSettingsForm` also imports `submitRetirementSettings`.

## Known failures (acceptance #10)

#10 exits 1 with 9 failures in 2 files, all in travel files this task does not touch (#12 prints `0`: only the declared
retirement files and `plan/` changed). I did not run clean HEAD (stash not allowed by the orchestrator); every failing
test is in the spec's tolerated list for #10:

- `app/api/v1/travel/travelYear.test.ts`: 7 failures (TY-P4 x5, TY-P6 x1, TY-P7 x1) = the seven `travelYear.test.ts`
  failures of hold H-PL4-a.
- `app/api/v1/travel/travelPage.test.ts`: 2 failures, both `TB-P3: pending and went` = hold H-TR1u-a.
- TB-P7/TB-P10 (H-RT3-a) did not fail in this run.

The retirement integration file passed in full inside #10 (it is not among the failed files).

## iCloud check

`find apps/web packages migrations -name "* 2.*" -not -path "*/node_modules/*" -not -path "*/.next/*"` lists
`packages/contracts/loyalty.test 2.ts` and `packages/contracts/loyalty 2.ts` (the known untracked PL2 copies recorded at
G0; left alone). Dataless placeholders under the touched paths: `0`.

## Command log (verbatim)

Run by one bash script so the zsh login shell could not reinterpret `$p[0-9]+` (zsh reads it as an array subscript, which
broke #3's loops on the first attempt). Each command is passed to `bash -c` with `U` set; single quotes inside the spec's
commands were changed to double quotes for that wrapper, with the same meaning. #10 and #18 are trimmed as marked: #10 to
its failure headers and summary (the omitted lines are the passing files' log output and the nine stack traces), #18 to
its head and tail (the omitted lines are the route table).

```

===== #1
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0

===== #2
$ npx eslint packages/contracts/retirement.ts packages/contracts/retirement.test.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/lib/retirementStore.ts apps/web/components/RetirementSettingsForm.tsx apps/web/app/retirement/page.tsx apps/web/app/api/v1/retirement/retirement.test.ts; echo "exit=$?"
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0

===== #3
$ (cd apps/web && npx vitest run lib/retirementUi.test.ts ../../packages/contracts/retirement.test.ts --reporter=verbose 2>&1 | tee /tmp/rt12-unit.txt | grep -E "^ +Tests "; for p in RT12-C RT12-U; do grep -oE "$p[0-9]+" /tmp/rt12-unit.txt | sort -u | wc -l; done; grep -oE "RT[0-9]+[a-z]?-[PUC][0-9]+" /tmp/rt12-unit.txt | grep -v "^RT12-" | sort -u | wc -l)
      Tests  262 passed (262)
       6
      16
      98

===== #4
$ git diff -U0 HEAD -- apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts | grep "^+" | grep -v "^+++" > /tmp/rt12-added.txt; for s in "Balance at" "Ran out at age 62" "December 2027" "December 2054" "Age 65 is behind today" "No balance yet" "Too large to project exactly" "7_200_000\|7200000" "3_600_000\|3600000" "balance age must not be before the retirement age"; do printf "%s: " "$s"; grep -c -- "$s" /tmp/rt12-added.txt; done
Balance at: 22
Ran out at age 62: 4
December 2027: 2
December 2054: 3
Age 65 is behind today: 2
No balance yet: 3
Too large to project exactly: 2
7_200_000\|7200000: 12
3_600_000\|3600000: 4
balance age must not be before the retirement age: 2

===== #9
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 | tee /tmp/rt12-int.txt | grep -E "^ +Tests "; grep -oE "RT12-I[0-9]+" /tmp/rt12-int.txt | sort -u | wc -l; grep -oE "RT[0-9]+-I[0-9]+" /tmp/rt12-int.txt | grep -v "^RT12-" | sort -u | wc -l)
      Tests  47 passed (47)
       8
      38

===== #11
$ git diff -U0 HEAD -- apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts apps/web/app/api/v1/retirement/retirement.test.ts | grep -E "^-[[:space:]]*(expect|it\(|describe\()" | grep -vE "settings\)\.toEqual|settings\)\.toStrictEqual|headlines\)\.toHaveLength|view\.headlines\.length|grid-cols" | wc -l
       7

===== #12
$ git ls-files -mo --exclude-standard | grep -vE "^(packages/contracts/retirement(\.test)?\.ts|migrations/1795500000000_retirement_balance_age\.sql|db/schema\.sql|apps/web/lib/retirementStore\.ts|apps/web/lib/retirementView\.ts|apps/web/lib/retirementUi\.test\.ts|apps/web/components/RetirementSettingsForm\.tsx|apps/web/app/retirement/page\.tsx|apps/web/app/api/v1/retirement/retirement\.test\.ts|plan/)" | wc -l
       0

===== #13
$ git diff --stat HEAD -- apps/web/lib/domain/retirementProjection.ts apps/web/lib/domain/retirementProjection.test.ts apps/web/lib/domain/retirementDraws.baseline.fixture.json apps/web/components/charts/RetirementProjectionChart.tsx apps/web/app/api/v1/retirement/route.ts | wc -l; (cd apps/web && npx vitest run lib/domain/retirementProjection.test.ts 2>&1 | grep -E "^ +Tests ")
       0
      Tests  431 passed (431)

===== #14
$ grep -c "balance_age" apps/web/lib/retirementStore.ts; grep -c "balanceAge" apps/web/lib/retirementStore.ts; grep -c "balanceAge" apps/web/components/RetirementSettingsForm.tsx; grep -c "Show balance at age" apps/web/components/RetirementSettingsForm.tsx; grep -c "lg:grid-cols-5" apps/web/app/retirement/page.tsx; grep -c "lg:grid-cols-4" apps/web/app/retirement/page.tsx
6
3
8
1
1
1

===== #15
$ grep -nE "new Date\(|Date\.now\(" apps/web/lib/retirementView.ts apps/web/lib/retirementStore.ts apps/web/app/retirement/page.tsx apps/web/components/RetirementSettingsForm.tsx | wc -l; git diff -U0 HEAD -- apps/web/lib/retirementView.ts | grep "^+" | grep -cE "projectRetirement\("
       0
0

===== #16
$ git diff -U0 HEAD | grep "^+" | grep -v "^+++" | grep -E "[\$][0-9]{1,3}(,[0-9]{3})+|[\$][0-9]+\.[0-9]{2}" | wc -l
       0

===== #17
$ git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json | wc -l; (cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts; echo "exit=$?")
       0

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  13 passed (13)
   Start at  15:13:41
   Duration  2.13s (tests 89%, import 8%, transform 3%)

exit=0


===== #10
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts; echo "exit=$?")
[... passing files' log output and the nine stack traces omitted; failure headers follow ...]
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a went item with a future period on Past, with no flag
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > moves the item to Past and its pin from hollow to filled after the Yes body
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[9/9]⎯


 Test Files  2 failed | 78 passed (80)
      Tests  9 failed | 968 passed (977)
   Start at  15:13:44
   Duration  108.47s (tests 80%, import 17%, transform 3%)

    Isolate  80 workers spawned · ~107ms startup each (spawn + environment, per file)
             at least ~8.42s faster with isolate: false — reuses workers across files instead of one per file

exit=1

===== #18
$ npm run build; echo "exit=$?"

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 67ms


  Creating an optimized production build ...
✓ Compiled successfully in 2.6s
  Running TypeScript ...
  Finished TypeScript in 3.1s ...
  Collecting page data using 7 workers ...
[... worker warnings and route table omitted ...]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0

===== #19
$ (cd apps/web && npx vitest run; echo "exit=$?")

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:17630) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:17630) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  207 passed (207)
      Tests  4273 passed (4273)
   Start at  15:15:42
   Duration  14.96s (tests 53%, import 33%, transform 12%, worker 1%)

    Isolate  207 workers spawned · ~145ms startup each (spawn + environment, per file)
             at least ~4.13s faster with isolate: false — reuses workers across files instead of one per file

exit=0
===== DONE
```
