# RT1-retirement-projection — implementer evidence

Implementer, 2026-12-30. Main tree, not committed. Contracts, migration and `db/schema.sql` untouched (frozen at G1).
Every figure below is fabricated (spec worked examples or the scratch harness's invented accounts).

## Files

New:
- `apps/web/lib/domain/retirementProjection.ts`: the pure projection (`projectRetirement`, `valueAfterMonths`), plus
  `numericToCents` (exact decimal parse through `giftMatch.cents`) and `startingValue` (integer sum, counts accounts with
  no reading separately).
- `apps/web/lib/retirementStore.ts`: `loadRetirement`, `saveRetirement`, `databaseToday`. Readings go through
  `latestValuationByAccount` only (run twice over the same unordered rows: value in cents, then the instant, which gives
  the winning reading's date). The save is one transaction: rules checked inside it, then settings upsert, links delete,
  links insert.
- `apps/web/lib/retirementView.ts`: pure view logic (headlines, notices, chart points and markers, form defaults).
- `apps/web/app/api/v1/retirement/route.ts`: GET and PUT, the `fares/settings` precedent (`placesResponses` caller and
  envelope). Refusals use fixed sentences that echo nothing.
- `apps/web/app/retirement/page.tsx`: server page, today from `CURRENT_DATE`.
- `apps/web/components/charts/RetirementProjectionChart.tsx`, `components/RetirementSettingsForm.tsx`,
  `components/RetirementEditButton.tsx`.
- Tests: `apps/web/lib/domain/retirementProjection.test.ts` (RT1-P1..P18), `apps/web/lib/retirementUi.test.ts`
  (RT1-U1..U13), `apps/web/app/api/v1/retirement/retirement.test.ts` (RT1-I1..I14). The contract test
  `packages/contracts/retirement.test.ts` (RT1-C1..C10) is G1's and was not edited.

Edited: `apps/web/components/Sidebar.tsx` (one entry directly under Properties, plus one icon import line),
`apps/web/lib/giftSurfaceRegistry.ts` (route and page, both `numeric-only`), `apps/web/scripts/gifts-surface-check.mjs`
(PAGES entry).

Palette: the page follows the slate palette of `/net-worth` and `/properties` (the neighbouring pages); the series is
the capital violet from `lib/chartColors.ts`, the markers slate-400. No conflict with `uiux-promax` beyond its older
`gray-*` muted text, where the page follows the slate files around it.

## Findings for the orchestrator

1. **Acceptance #14 cannot print `0` as written.** It greps whole files, so it counts SQL placeholders and four lines
   I may not touch: `db/schema.sql` lines 139, 451 and 919 (frozen, G1; the latter two are SQL placeholders in comments)
   and `plan/QUEUE.md` line 64 (orchestrator's). The other five matches are SQL placeholders in this task's store and
   integration test. No money figure was written anywhere; the UI test's currency strings were rewritten to use
   `formatCents(...)` so none remains. Suggested amendment: count added lines only, excluding placeholders, e.g.
   `git diff HEAD | grep "^+" | grep -vE "[$][0-9]+(::|,|\)| AND)" | grep -cE "[$][0-9]"` plus the untracked files.
2. **RT1-P12's "exactly 19 points" contradicts its own enumeration.** "today + ages 47..65" is 1 + 19 = 20 points, and
   the spec's rule (today plus every whole age after today up to the withdrawal age, as worked examples 1 and 2 and
   RT1-P8 confirm) gives 20. The test asserts the enumeration (`['today', 47, …, 65]`, 19 age points) and says so in a
   comment.
3. **Acceptance #3 needs at least 40 ids, but the named cases are 33** (C1..C10, P1..P14, U1..U9). Eight further cases
   were added from the spec's "Failure modes to test": P15 (milestone month is the birth month), P16 (twelve months is
   exactly one step), P17 (a malformed today is refused), P18 (a negative start is not clamped), U10 (axis domain holds
   the markers at a fractional age), U11 (headline slots and their cents), U12 (stored settings with a birth after the
   database date), U13 (one sidebar entry directly under Properties).
4. **Acceptance #12 fails under zsh** (`no matches found: --include=*.ts`) because the glob is unquoted. Under bash it
   prints `1`. Output of both below.
5. Notice wording: the spec writes "not counting N account(s)"; the page pluralises ("not counting 1 account with no
   balance yet", "not counting 2 accounts …"). RT1-U5 pins both.
6. A linked account whose subtype later leaves the retirement list stays linked and summed (A0-1), but it is not in the
   `accounts` choices, so the form does not offer it and a save from the form unlinks it. Stated in the form's header
   comment. The route refuses it on PUT, as A0-1 requires.

## Worked examples (pure function output)

```
EX1 {"ok":true,"ageMonths":714,"startCents":10000000,"retirement":{"age":60,"status":"future","monthsAhead":6,"year":2027,"month":6,"valueCents":10344080},"withdrawal":{"age":61,"status":"future","monthsAhead":18,"year":2028,"month":6,"valueCents":11068166},"points":[{"kind":"today","age":59.5,"monthsAhead":0,"year":2026,"month":12,"valueCents":10000000},{"kind":"age","age":60,"monthsAhead":6,"year":2027,"month":6,"valueCents":10344080},{"kind":"age","age":61,"monthsAhead":18,"year":2028,"month":6,"valueCents":11068166}]}
EX2 {"ok":true,"ageMonths":720,"startCents":10000000,"retirement":{"age":60,"status":"now","monthsAhead":0,"year":2026,"month":12,"valueCents":10000000},"withdrawal":{"age":62,"status":"future","monthsAhead":24,"year":2028,"month":12,"valueCents":11449000},"points":[{"kind":"today","age":60,"monthsAhead":0,"year":2026,"month":12,"valueCents":10000000},{"kind":"age","age":61,"monthsAhead":12,"year":2027,"month":12,"valueCents":10700000},{"kind":"age","age":62,"monthsAhead":24,"year":2028,"month":12,"valueCents":11449000}]}
```

## Acceptance commands (verbatim)

### #1
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

### #2
```
$ npm run lint; echo "exit=$?"
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```
The five warnings are pre-existing (`lib/domain/digest.ts`, `public/sw.js`, `scripts/seed-demo.mjs`); none is in a
retirement file.

### #3
```
      Tests  83 passed (83)
      41
```
Before: the contract file alone (G1) had 40 tests and 10 ids. After: 83 tests, 41 ids.

### #4
(timings stripped with `sed 's/ [0-9]*ms$//'` for readability; nothing else changed)
```
 ✓ lib/domain/retirementProjection.test.ts > RT1-P1 worked example 1 > RT1-P1 milestones at 6 and 18 months are 10,344,080 and 11,068,166 cents in 2027 and 2028, with exactly 3 points
 ✓ lib/domain/retirementProjection.test.ts > RT1-P1 worked example 1 > RT1-P1 only the year and month of today are read: the 1st and the 31st give the same answer
 ✓ lib/domain/retirementProjection.test.ts > RT1-P2 worked example 2 > RT1-P2 the retirement milestone is now, and the points are exactly today / 61 / 62
 ✓ lib/domain/retirementProjection.test.ts > RT1-P3 fractional-year rule (negative control) > RT1-P3 six months is neither simple interest, nor no growth, nor a full year; eighteen months is not annual-then-simple
 ✓ lib/domain/retirementProjection.test.ts > RT1-P4 one rounding, at the end > RT1-P4 each point is Math.round(start × 1.07^(n/12)), and the headline equals the chart point of the same age
 ✓ lib/domain/retirementProjection.test.ts > RT1-P4 one rounding, at the end > RT1-P4 a chain rounded every month differs from the reported points
 ✓ lib/domain/retirementProjection.test.ts > RT1-P5 zero rate and zero start > RT1-P5 a zero rate keeps every value exactly at the start
 ✓ lib/domain/retirementProjection.test.ts > RT1-P5 zero rate and zero start > RT1-P5 a zero start is 0 everywhere, not null
 ✓ lib/domain/retirementProjection.test.ts > RT1-P6 null versus 0 (negative control) > RT1-P6 a null start gives null milestones and no points; a zero start gives zeros; the two differ
 ✓ lib/domain/retirementProjection.test.ts > RT1-P7 both milestones passed > RT1-P7 birth 1960-01 at ages 60 and 65: both passed with null values and only today's point
 ✓ lib/domain/retirementProjection.test.ts > RT1-P8 retirement passed, withdrawal ahead > RT1-P8 birth 1963-01: retirement passed, withdrawal 13 months ahead, points today / 64 (n = 1) / 65
 ✓ lib/domain/retirementProjection.test.ts > RT1-P9 equal ages > RT1-P9 retirement = withdrawal = 65 gives one point at 65 and the same value on both milestones
 ✓ lib/domain/retirementProjection.test.ts > RT1-P10 age order (negative control) > RT1-P10 a retirement age after the withdrawal age is refused, never swapped
 ✓ lib/domain/retirementProjection.test.ts > RT1-P11 future birth (negative control) > RT1-P11 a birth year-month after today is an invalid-birth result, never a negative age
 ✓ lib/domain/retirementProjection.test.ts > RT1-P12 the point set > RT1-P12 birth 1980-06, defaults: ages increase, nothing at or before today but today, ends at 65, holds 60, 47 is in 2027
 ✓ lib/domain/retirementProjection.test.ts > RT1-P13 overflow > RT1-P13 a value beyond Number.MAX_SAFE_INTEGER cents is null, not a damaged integer
 ✓ lib/domain/retirementProjection.test.ts > RT1-P14 integer cents > RT1-P14 readings of 0.10 and 0.20 sum to exactly 30 cents
 ✓ lib/domain/retirementProjection.test.ts > RT1-P14 integer cents > RT1-P14 an account with no reading is counted apart, never as 0; none with a reading is null
```

### #5
```
up=0
1795100000000_retirement_projection
```

### #6
```
down=0
up2=0
2
```

### #7
```
      Tests  14 passed (14)
      14
```
Before: the file did not exist. After: 14 tests, 14 ids.

### #8
```
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts; echo "exit=$?")
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
 Test Files  1 failed | 77 passed (78)
      Tests  7 failed | 886 passed (893)
exit=1
```
`exit=1` from exactly the seven known `travelYear.test.ts` failures (H-PL4-a), which the spec says to record. No other
file fails. Before (derived: this run minus the new file): 77 files, 879 tests, seven of them the known failures; after: 78 files,
893 tests.

### #9
```
 Test Files  1 passed (1)
      Tests  13 passed (13)
exit=0
```

### #10
```
apps/web/lib/giftSurfaceRegistry.ts:1
apps/web/scripts/gifts-surface-check.mjs:1
1
```

### #11
```
1
```

### #12
Under zsh, as written:
```
(eval):9: no matches found: --include=*.ts
0
```
Under bash (`bash -c '…'`, same command):
```
1
```

### #13
```
       0
```

### #14
```
       9
apps/web/app/api/v1/retirement/retirement.test.ts:59:     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'capital
apps/web/app/api/v1/retirement/retirement.test.ts:65:  q(`INSERT INTO account_valuations (account_id, value, s
apps/web/lib/retirementStore.ts:175:              WHERE id = ANY($1::text[]) AND type = 'investment' AND NOT i
apps/web/lib/retirementStore.ts:185:         VALUES (TRUE, $1, $2, $3, $4, $5)
apps/web/lib/retirementStore.ts:194:        await q.query(`INSERT INTO retirement_accounts (account_id) SELECT
db/schema.sql:139:-- renders $0. Nothing may collapse the first case into the second.
db/schema.sql:451:-- Serves `WHERE fingerprint = $1 AND delivered`. Not partial on delivered, so the diagnosti
db/schema.sql:919:--      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
plan/QUEUE.md:64:| M4-14-python-eval-runner | 14 ([evals/README.md](../evals/README.md)) | **MERGED** 2026-09-
```
NOT `0`. See finding 1: five SQL placeholders in this task's files, four lines in files outside this task's write scope.

### #15
```
       0
```

### #16
```
$ npm run build; echo "exit=$?"
├ ƒ /api/v1/retirement
├ ƒ /retirement
exit=0
```

### #17
```
$ (cd apps/web && npx vitest run; echo "exit=$?")
 Test Files  201 passed (201)
      Tests  3324 passed (3324)
exit=0
```
Before (derived: this run minus the two new unit files, which hold 43 tests): 199 files, 3281 tests. No known flake tripped this run.

## Mutation probes (reverted, files byte-compared after)

- Store value pass replaced by last-row-wins (`new Map(rows.map(...))`): RT1-I3 and RT1-I4 fail (2 failed, 12 passed).
- Exponent replaced by `Math.floor(monthsAhead / 12)`: RT1-P1, P3, P4 and P18 fail (4 failed, 23 passed).

## Screenshots (scratch database `b8_rt1_shots`, fabricated accounts only, production server, headless Chrome)

Harness: `/private/tmp/claude-501/s/665089266348/scratchpad/rt1shots.mjs` (own database, dropped at the end). Files in
`/private/tmp/claude-501/s/665089266348/scratchpad/shots/`: `empty-desktop.png`, `empty-phone.png`,
`projection-desktop.png`, `projection-phone.png` (and `-s` copies shrunk with `sips -Z 900`).

Probe read back from each page:
```
empty-desktop       scrollWidth 1440 = clientWidth 1440; charts 0; field font sizes all 14px
empty-phone         scrollWidth 390 = clientWidth 390; charts 0; field font sizes all 16px
projection-desktop  scrollWidth 1440 = clientWidth 1440; charts 1; reference lines 2
projection-phone    scrollWidth 390 = clientWidth 390; charts 1; reference lines 2; field font sizes all 16px
```
The first phone run showed the "401k withdrawals" label overlapping the "Retire" line at 390 px; the label moved inside
the plot's bottom edge and the run was repeated (the numbers above are from the second run).

Accounts the scratch database holds that are `investment` and not a liability (type/subtype counts):
`investment|401k|1; investment|brokerage|1; investment|ira|1; investment|roth|1; investment|stock plan|1`. The picker
offered three of them (401k, IRA, Roth); brokerage and stock plan were not offered, and neither was the checking account.

## PAGES entry diff

```
+  // RT1: the retirement projection, account valuations only (its empty state on the check's database).
+  'app/retirement/page.tsx': { cls: 'numeric-only', url: () => '/retirement' },
```
`scripts/gifts-surface-check.mjs` itself was not run (it needs a full `next dev` scenario run); the wiring test #9 is
green.
