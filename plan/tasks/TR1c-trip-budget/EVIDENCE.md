# TR1c-trip-budget — implementer evidence (G2 input)

Implementer run, 2026-12-15. Every figure below comes from fabricated `ZQ1C` fixtures in the scratch database
`b8_tr1c_throwaway`; none is from the ledger. Dollar signs and thousands separators are left out of quoted output
on purpose (AGENTS.md): where the app printed a formatted figure, it is quoted here as plain two-decimal text and
the substitution is said.

Full raw outputs of every acceptance command are kept outside the repo under
`/private/tmp/claude-501/s/353209721973/scratchpad/g2c-final/NN.txt` (NN = acceptance number), written by
`/private/tmp/claude-501/s/353209721973/scratchpad/g2c-final-run.sh`, which holds each command verbatim from SPEC.md
(Markdown `\|` typed as `|`) and was run with **bash** from `/Users/andreianpilogov/Documents/b8/app`. The recorded
run is one uninterrupted pass of #1 to #24 in order, on the final tree, AFTER every mutation had been reverted. An
earlier full pass before the mutations (`.../scratchpad/g2c/NN.txt`) gave the same results line for line.

## What was built

- **Pure module** `apps/web/lib/domain/tripBudget.ts` (names SPEC.md asks for):
  - `budgetDifferenceOf(budget, actual)` — `budget − actual` by TR1a's whole-cents BigInt `subtractMoney`; `null`
    budget gives `null` (U1).
  - `tripContribution(budget, estimate)` — `budget === null ? estimate : budget` (U2).
  - `plannedForYear(trips, year)` — filters by TR1a's unchanged `rollupYearOf` (start year), sums the
    contributions once with `sumMoney`; returns `{ planned, tripCount }` (U3).
  - `budgetHeadline(budgetDifference)` — label `Left of budget` / `Over budget` and the formatted figure, the over
    figure as the absolute amount (string mapping only; shared by the strip and the cards).
- **Store** `apps/web/lib/tripsStore.ts`: `tripRows` selects `tr.budget::text`; `coreOf` adds `budget` and
  `budgetDifference = budgetDifferenceOf(budget, actual)` where `actual` is the existing `eligibleCharges(viewer)`
  sum (so gift masking reaches it with no second read path). `createTrip` inserts `budget` (absent and `null` both
  NULL; text through `normaliseEstimate`, so `"1200.5"` is stored `1200.50`). `patchTrip` reads the stored budget
  under the existing `FOR UPDATE` and writes a merged value: absent keeps it, `null` clears it, text sets it (no
  `COALESCE` in SQL). `rollup` now sums lines per trip in a subquery before the join (the budget sits on the trip
  row, so a plain `LEFT JOIN trip_lines` would repeat it once per line) and hands the rows to `plannedForYear`.
  The Travel category query and `gapOf` are unchanged.
- **Routes**: `apps/web/app/api/v1/trips/route.ts` and `[id]/route.ts` — comments only (the strict contract does the
  validation; `{ budget: null }` alone passes the contract's "nothing to change" rule, which tests `undefined`).
- **UI**:
  - `components/TripForm.tsx`: `TripFormValue.budget` and a Budget field (label `Budget` + muted `(optional)`,
    `aria-label="Budget"`, `inputMode="decimal"`, `text-base sm:text-sm`); exported `budgetForRequest(text)` maps a
    blank (or spaces only) to `null`, else the trimmed text. Changing precision clears the dates only.
  - `components/TripAddControl.tsx` and `components/TripHeader.tsx` send `budget: budgetForRequest(v.budget)`; Edit
    opens with `trip.budget ?? ''`.
  - **Strip component: `components/TripFigures.tsx`** (UI4), rendered in `app/trips/[id]/page.tsx` between
    `TripHeader` and `TripLines`; `<dl data-trip-figures>` with `data-figure="budget" | "planned" | "actual" |
    "headline"`; returns `null` when `budget` is null. Added to `TRIP_COMPONENTS` in `lib/tripsUi.test.ts` (one added
    line).
  - `components/TripsList.tsx`: budgeted card (chosen by `t.budget !== null`) shows Budget, Actual and the headline;
    an unbudgeted card is TR1a's markup unchanged.
  - `components/TripRollup.tsx`: footnote is the B5 sentence.
- **Tests**: `apps/web/lib/domain/tripBudget.test.ts` (T1C-U1..U3), `apps/web/lib/tripBudgetUi.test.ts`
  (T1C-UI1..UI5), `apps/web/app/api/v1/trips/tripBudget.test.ts` (T1C-I1..I10). T1C-C1..C4 were written at G1.
  Existing-test edits are exactly S5 to S8 (see #15).

Nothing under `packages/contracts/**`, `migrations/**` or `db/schema.sql` was edited in this step. No contract flaw
was found.

### Palette

The trips pages are `gray-*` (TR1a and TR1b components beside them). The strip and the budgeted card use the same
gray tokens and `text-red-600` (the skill's "over budget") for the Over figure only. No slate, no new hue.

## Acceptance commands (final pass)

| # | Result (verbatim, from `g2c-final/NN.txt`) |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `exit=0` (one pre-existing Next lint notice "Pages directory cannot be found …", no problem reported) |
| 4 | `22` |
| 5 | `Test Files  1 passed (1)`, `Tests  96 passed (96)`, `exit=0` |
| 6 | `Test Files  6 passed (6)`, `Tests  31 passed (31)`, `exit=0` |
| 7 | `Test Files  153 passed (153)`, `Tests  1691 passed (1691)`, `exit=0` — baseline 151 / 1645; no flaky file failed in either full pass, so no lone re-run was needed |
| 8 | applied list ends `INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1794000000000_trip_budget', NOW());`, `exit=0`, then exactly `1794000000000_trip_budget.sql` |
| 9 | `numeric\|12\|2\|YES\|none`, `1`, `0.00\|false`, `t`, `DELETE 2` — see note A |
| 10 | `0`, `5`, `1`, `exit=0` |
| 11 | `1` |
| 12 | `Test Files  1 passed (1)`, `Tests  10 passed (10)`, `exit=0` |
| 13 | `Test Files  2 passed (2)`, `Tests  30 passed (30)`, `exit=0` |
| 14 | `Test Files  63 passed (63)`, `Tests  548 passed (548)`, `exit=0` — baseline 62 / 538 |
| 15 | every line `ok …` (below), `exit=0` |
| 16 | `0` then `62` |
| 17 | `Tests  20 passed (20)`, `exit=0`, then `0` |
| 18 | `exit=0`, last line `OK H1-H27`, H27 PASS count `6` |
| 19 | `exit=0` |
| 20 | `TRIPS-BUDGET OK desktop (…)`, `TRIPS-BUDGET OK phone (…)`, `exit=0`; `pixelWidth` 1440 and 390 for each pair; `docs-dirty=0` |
| 21 | `0` and `0` |
| 22 | `0`, `0`, `apps/web/components/TripsList.tsx:0`, `apps/web/components/TripRollup.tsx:0`, `apps/web/app/trips/page.tsx:0` |
| 23 | `grep-exit=1` |
| 24 | `grep-exit=1` then `0` |

**Note A (#9).** The spec's expected third line is `0.00|f`; Postgres prints `0.00|false`, because the command
concatenates a boolean into text (`b||'|'||n`), and `boolean::text` is `false`, not psql's `f` display form. The
fact under test (zero stored as `0.00`, not null) holds. G1 recorded the same `0.00|false`. Not a code issue; the
spec wording is the orchestrator's call.

### #15 numstat lines

```
ok packages/contracts/trips.test.ts deletions=4 max=4
ok apps/web/app/api/v1/trips/trips.test.ts deletions=2 max=3
ok apps/web/app/api/v1/trips/tripSuggest.test.ts deletions=1 max=2
ok apps/web/lib/tripsUi.test.ts deletions=0 max=1
ok apps/web/lib/tripSuggestUi.test.ts deletions=0 max=1
ok apps/web/lib/domain/trips.test.ts deletions=0 max=0
ok apps/web/lib/domain/tripWindow.test.ts deletions=0 max=0
ok apps/web/lib/loyalty.test.ts deletions=0 max=0
ok apps/web/scripts/gifts-surface-check.mjs deletions=0 max=0
ok apps/web/lib/giftSurfaceRegistry.ts deletions=0 max=0
ok migrations/1793800000000_trips.sql deletions=0 max=0
ok migrations/1793900000000_trip_dismissals.sql deletions=0 max=0
exit=0
```

`git diff --numstat HEAD`: `trips.test.ts` 2/2 (S5 first line of the key list, S6 the PATCH-refused list without
`{ budget: '5' }`; the S5 second line was left byte-identical), `tripSuggest.test.ts` 1/1 (S7), `tripsUi.test.ts`
2/0 (S8 fixture line, and `'components/TripFigures.tsx',` in `TRIP_COMPONENTS` as UI4 asks), `tripSuggestUi.test.ts`
1/0 (S8), contracts test 137/4 (G1's).

### #16 id count

`0` lost ids; `62` TR1a/TR1b ids at HEAD.

### #18 H27 PASS lines

```
H27 PASS recipient: /trips/3 answers 200 with no ZQ41BGIFTROW; ZQ1BPLAIN is in the Suggested section (1 rows)
H27 PASS giver: /trips/3 shows the held row in the Suggested section
H27 PASS recipient: GET /api/v1/trips/3/suggestions by cookie and by read token answers 200 with no ZQ41BGIFTROW, total 1 equal to the page's Suggested rows; the giver's total is 2
H27 PASS recipient: PUT and DELETE /api/v1/trips/3/dismissals/<held row> answer 404 with a body byte-identical to a missing transaction's; 0 dismissal rows for the held row
H27 PASS with the reveal date yesterday the recipient's /trips/3 and /api/v1/trips/3/suggestions suggest the held row (total 2); moved back, masked again (total 1)
H27 PASS the giver's dismissal of ZQ1BPLAIN shows under Dismissed only for the recipient, whose DELETE restores it for both; GET, PUT and DELETE answer 401 with no credential; a read token's PUT answers 403 and stores nothing
```

## Migration log

`node-pg-migrate up` on the empty scratch DB (#8): every migration applied, ending with
`### MIGRATION 1794000000000_trip_budget (UP) ###` and the `pgmigrations` insert above; `exit=0`.

Down then up (#10):

```
> Migrating files:
> - 1794000000000_trip_budget
### MIGRATION 1794000000000_trip_budget (DOWN) ###
ALTER TABLE trips DROP COLUMN budget;
;
DELETE FROM "public"."pgmigrations" WHERE name='1794000000000_trip_budget';
Migrations complete!
0
5
> Migrating files:
> - 1794000000000_trip_budget
### MIGRATION 1794000000000_trip_budget (UP) ###
…
1
exit=0
```

Type, CHECK and zero-versus-null (#9): `numeric|12|2|YES|none`, `1` (a raw `-0.01` violates the check
constraint), `0.00|false` (note A), `t`, `DELETE 2`.

## HARNESS (#20)

- Harness: `/private/tmp/claude-501/s/353209721973/scratchpad/tr1c-harness.mjs` (a copy of TR1a's
  `tr1a-harness.mjs`; changed only the database name `b8_tr1c_throwaway`, the output directory, the seed and the
  pages and steps). It re-creates, migrates and seeds the scratch DB with fabricated `ZQ1C` trips (a budgeted trip
  with two lines and two charges, an over-budget trip, a budget-zero trip with nothing, an unbudgeted trip with a
  line and a charge, and a two-year budgeted trip with a long unbroken name), starts `next dev` on port 3197,
  drives headless Chrome over CDP at 1440 px and at 390 px with touch emulation (`pointer: coarse` asserted), and
  re-creates the DB clean at the end. It never writes `docs/` (`docs-dirty=0`).
- Assertions, all in the DOM: (a) Add form has the Budget field (16 px or more at 390 px); name, precision Year,
  From and Budget `1200.5` filled and submitted; lands on `/trips/<new id>` whose strip reads Budget 1200.50 (app
  format), Planned "—", Actual "—", `Left of budget` 1200.50, and the stored value is `1200.50`. (b) The budgeted
  trip's strip labels are `Budget, Planned, Actual, Left of budget` in order with the payload figures; the
  over-budget trip shows `Over budget` 25.50 in `text-red-600` with no minus sign; the zero trip shows Budget as
  formatted zero; the unbudgeted trip has no strip and no headline text. (c) Edit opens with `1200.50`; clearing
  and saving removes the strip and the headline text and stores NULL; reopening shows an empty field; saving `0`
  brings the strip back with Budget formatted zero and `Left of budget` zero. (d) Budgeted cards show Budget,
  Actual and the headline and no Estimate or Difference; the unbudgeted card's labels are exactly
  `Estimate, Actual, Difference` with no "Budget"; the zero card's Actual is "—". (e) The roll-up's Planned equals
  the harness's own BigInt sum of per-trip contributions for 2027 read from the DB (1000.00 over 5 trips on the
  desktop pass, over 6 on the phone pass, the desktop-added trip then counting at its zero budget; sign and
  separator dropped here), and the footnote equals the B5 sentence. (f) `scrollWidth <= innerWidth` on `/trips`
  with the Add form open, on a trip page with the strip, and with the Edit form open, at both widths (1440<=1440,
  390<=390); every field in both forms is 16 px or more at 390 px (6 fields each).
- Output (final pass; figures shown in the notes with sign and separator dropped): `TRIPS-BUDGET OK desktop
  (rollup 1000.00 over 5 trips; add fields n/a at 1440; add-open 1440<=1440; strip 1440<=1440; edit fields n/a at
  1440; edit-open 1440<=1440)` and `TRIPS-BUDGET OK phone (pointer:coarse; rollup 1000.00 over 6 trips; add fields 6;
  add-open 390<=390; strip 390<=390; edit fields 6; edit-open 390<=390)`, `exit=0`.
- PNGs, desktop (1440) and phone (390), under `/private/tmp/claude-501/s/353209721973/scratchpad/tr1c/shots/`:
  `trips-add-desktop.png` / `trips-add-phone.png` (/trips, Add form open with Budget, budgeted and unbudgeted cards
  below), `trip-strip-left-desktop.png` / `trip-strip-left-phone.png` (strip, Left of budget),
  `trip-strip-over-desktop.png` / `trip-strip-over-phone.png` (strip, Over budget in red),
  `trip-edit-desktop.png` / `trip-edit-phone.png` (Edit form with the stored budget). I viewed
  `trips-add-desktop` and `trip-strip-over-phone` shrunk with `sips -Z 900`; the orchestrator views per its gate.

## Sample computed output (fabricated, from the real store over the scratch DB)

Printed by a temporary integration file (copied in, run once, deleted; never in the tree). Kept at
`/private/tmp/claude-501/s/353209721973/scratchpad/tr1c-sample.out`.

Detail with a budget, charges and a negative `budgetDifference`:

```
{"id":1,"name":"ZQ1C Sample Over","note":null,"precision":"month","start":"2099-04","end":"2099-04","periodStart":"2099-04-01","periodEnd":"2099-04-30","periodLabel":"April 2099","spansTwoYears":false,"tab":"upcoming","estimate":"400.00","actual":"135.25","difference":"264.75","chargeCount":3,"budget":"100.00","budgetDifference":"-35.25","lines":[{"id":1,"kind":"hotel","label":"ZQ1C line","estimate":"300.00","actual":"60.00","difference":"240.00","chargeCount":2},{"id":2,"kind":"hotel","label":"ZQ1C line","estimate":"100.00","actual":"0.00","difference":"100.00","chargeCount":0}],"unplaced":{"actual":"75.25","chargeCount":1},"charges":[{"transactionId":3,"lineId":null,"date":"2099-04-02","amount":"75.25","merchant":"ZQ1CPLAIN Goods","mappedCategory":"Travel"},{"transactionId":2,"lineId":1,"date":"2099-04-02","amount":"-40.00","merchant":"ZQ1CPLAIN Goods","mappedCategory":"Travel"},{"transactionId":1,"lineId":1,"date":"2099-04-02","amount":"100.00","merchant":"ZQ1CPLAIN Goods","mappedCategory":"Travel"}]}
```

Detail without a budget:

```
{"id":2,"name":"ZQ1C Sample Plain","note":null,"precision":"month","start":"2099-05","end":"2099-05","periodStart":"2099-05-01","periodEnd":"2099-05-31","periodLabel":"May 2099","spansTwoYears":false,"tab":"upcoming","estimate":"20.00","actual":"12.00","difference":"8.00","chargeCount":1,"budget":null,"budgetDifference":null,"lines":[{"id":3,"kind":"hotel","label":"ZQ1C line","estimate":"20.00","actual":"0.00","difference":"20.00","chargeCount":0}],"unplaced":{"actual":"12.00","chargeCount":1},"charges":[{"transactionId":4,"lineId":null,"date":"2099-04-02","amount":"12.00","merchant":"ZQ1CPLAIN Goods","mappedCategory":"Travel"}]}
```

List items (one of each):

```
{"id":1,"name":"ZQ1C Sample Over",…,"estimate":"400.00","actual":"135.25","difference":"264.75","chargeCount":3,"budget":"100.00","budgetDifference":"-35.25","lineCount":2}
{"id":2,"name":"ZQ1C Sample Plain",…,"estimate":"20.00","actual":"12.00","difference":"8.00","chargeCount":1,"budget":null,"budgetDifference":null,"lineCount":1}
```

Roll-up for the I5 year (trips A to F of T1C-I5; G and H not seeded here) with a Travel category of 1000.00:

```
{"year":2094,"planned":"402.60","tripCount":6,"budget":"1000.00","gap":"597.40"}
{"year":2095,"planned":"0.00","tripCount":0,"budget":"1000.00","gap":"1000.00"}
```

F (2094-12 to 2095-01, budget 70.00) is counted in 2094 only.

## Mutation log

Driver: `/private/tmp/claude-501/s/353209721973/scratchpad/mut-run.py`. Each mutation edits the source, runs the
named tests with `-t`, records the result, and restores the file byte-for-byte from a copy taken before the edit.
Per-mutation logs: `/private/tmp/claude-501/s/353209721973/scratchpad/mutc/<id>.txt`. The final acceptance pass
above ran after the last restore.

| M | Applied as | Named test(s) run | Result |
|---|---|---|---|
| M1 | `tripContribution`: `return budget && Number(budget) ? budget : estimate;` (see note B) | U2, I5, UI3 | U2 KILLED, I5 KILLED; UI3 passes (note B) |
| M2 | contribution `sumMoney([budget, estimate])` | I5, U2 | KILLED, KILLED |
| M3 | contribution `budget === null ? '0.00' : budget` | I5, U2 | KILLED, KILLED |
| M4 | contribution = the larger of budget and estimate | I5 | KILLED |
| M5 | budgeted trips counted by end year in `plannedForYear` | U3, I5 | KILLED, KILLED |
| M6 | `subtractMoney(actual, budget)` | U1, I4 | KILLED, KILLED |
| M7 | store `budgetDifferenceOf(r.budget, r.estimate)` | I4 | KILLED |
| M8 | (a) store `budget: r.budget ?? '0.00'`; (b) `budgetDifferenceOf` subtracts from `'0.00'` for a null budget | (a) I1; (b) I1, U1 | KILLED; KILLED, KILLED |
| M9 | store `difference: differenceOf(r.budget ?? r.estimate, r.actual)` | I4 | KILLED |
| M10 | `(Number(budget) - Number(actual)).toFixed(2)` | U1 | KILLED (the wide refund case: a float gives `…97` for `…98`; the source scan also fires) |
| M11 | PATCH `body.budget == null ? cur.budget : …` (null cannot clear) | I3 | KILLED |
| M12 | PATCH `body.budget === undefined ? null : …` (rename nulls it) | I3 | KILLED |
| M13 | (a) `budgetForRequest` returns `t` (blank sent as `""`); (b) POST route maps `""` to null before the contract (accepts `""`) | (a) UI1; (b) I2 | KILLED; KILLED |
| M14 | POST route turns a JSON number budget into text before the contract | I2 | KILLED (`5: expected [ 201, undefined ] to deeply equal [ 400, 'INVALID_INPUT' ]`) |
| M15 | `ALTER TABLE trips DROP CONSTRAINT trips_budget_nonnegative` on the scratch DB (note C) | #9, I7 | #9 prints `0` and `DELETE 1` (expected `1` and `DELETE 2`); I7 KILLED (`promise resolved … instead of rejecting`); DB re-created after |
| M16 | `budgetDifference` from a bare `trip_charges JOIN transactions` sum (no `visibleTransactions`, no `gift_masked`) | I6 (and #24) | I6 KILLED; the added `JOIN transactions` is exactly what #24's grep matches |
| M17 | list items drop `budget` and `budgetDifference` | I1, I8 | KILLED, KILLED |
| M18 | card chooses by `Number(t.budget) && …` (note B) | UI2, UI3 | KILLED, KILLED |
| M19 | (a) Over shown with its minus sign; (b) Left/Over swapped at zero | UI2, UI4 | KILLED, KILLED (both variants) |
| M20 | strip hidden for a zero budget | UI4 | KILLED |
| M21 | unbudgeted card's `Estimate` label renamed | UI3 | KILLED |
| M22 | footnote back to "whole estimate" | UI4 | KILLED |
| M23 | `addLine` also runs `UPDATE trips SET budget = NULL` | I4 | KILLED |
| M24 | Budget field `text-sm` without `text-base` | UI1, UI5 | KILLED, KILLED |
| M25 | PATCH lets a 403 from `callerOf` through | I9 | KILLED (the trips table changed under a read token) |

Every mutation is killed by at least one named test. No mutation survived all its named tests.

**Note B (M1, M18).** Taken literally, `budget || estimate` and `if (t.budget)` are equivalent mutants in this code:
the payload's budget is TEXT, and the JS string `"0.00"` is truthy, so neither changes behaviour. They were applied
in the form the spec's failure mode describes, a zero budget falling through (`Number(budget)` truthiness). For
M1, UI3 is not a relevant killer: the card does not call `tripContribution` (the roll-up does), so UI3 passing
under a roll-up mutation is expected; M1 is killed by U2 and I5. The card-side truthiness bug is M18, killed by
UI2 and UI3.

**Note C (contract and migration surfaces).** The scope-guard hook blocks every write to `packages/contracts/**`
and `migrations/**`, including a read-copy of `packages/contracts/trips.ts` into the scratchpad (attempted once for
a contract-level mutation; the hook refused it, and it was not routed around). So: M15 was applied to the live
scratch schema instead of the migration file (same effect on the database); M13b and M14 were applied at the route
boundary (the contract's own refusals in C1/C2 were proven at G1, 96/96); M8 and M17 at the store, not as a contract
widening (C3's strictness is G1's). The contract tests themselves were not mutated by me.

## Notes for the reviewer

- `TripsList.tsx` keeps TR1a's unbudgeted `<dl>` byte-identical: the diff only adds the header paragraph, the
  `BudgetCells` function and the two lines of the conditional around the untouched block. `TripFigures.tsx` is 44 lines; no component exceeds the skill's size rule.
- `budgetForRequest` trims: a Budget of only spaces is no budget, and `" 5"` typed with a stray space is sent as
  `"5"`. The server's refusal of `" 5"` (B2) is unchanged and tested (I2, I3); trimming is a UI convenience only.
- The page text rule in B5 ("no standalone `Budget` outside the Edit form when the budget is null") holds for the
  page content; the app sidebar's own `Budget` nav link (to `/budget`) is chrome present on every page and was left
  alone. The harness's (b)/(c) text checks look for `Left of budget` and `Over budget` as the spec's HARNESS lists.
- Known, unrelated: `yearEndMoves.test.ts` fails only on the 1st of a month (today is the 15th, so it passed).
- `AGENTS.md` did not reappear dirty after `next dev` / `next build`.
