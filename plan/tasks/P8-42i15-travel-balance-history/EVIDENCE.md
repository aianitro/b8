# P8-42i15 — evidence bundle (implementer, 2026-12-15)

All commands run from `/Users/andreianpilogov/Documents/b8/app` on the final tree, `U=postgresql://localhost/b8_p42i15_throwaway`.
Raw outputs kept outside the repo in `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/a<N>.txt`
(and `/private/tmp/claude-501/s/553977287747/scratchpad/h.txt` for #10).

## Files

New:
- `apps/web/lib/domain/loyaltyHistory.ts` — pure rules: source words, exact BigInt change, charted set and note, table order, domains.
- `apps/web/components/LoyaltyHistoryPopup.tsx` — icon + native `<dialog>`, fetch inside the open handler only.
- `apps/web/components/charts/LoyaltyHistoryChart.tsx` — recharts step-after line on a time-scaled x axis.
- `apps/web/lib/domain/loyaltyHistory.test.ts` (U1–U5), `apps/web/lib/loyaltyHistoryUi.test.ts` (UI1–UI4),
  `apps/web/app/api/v1/loyalty/loyaltyHistory.test.ts` (I1–I9).

Changed:
- `apps/web/app/api/v1/loyalty/memberships/[id]/observations/route.ts` — `GET` added (POST untouched; a missing newline between the POST doc comment and `export` was restored).
- `apps/web/lib/loyaltyStore.ts` — `observationHistoryOf`.
- `apps/web/components/LoyaltyMembershipLine.tsx` — `data-cell="history"` on every row, first action column; grids gain one `2rem` track.
- `apps/web/scripts/gifts-surface-check.mjs` — H25, final line `OK H1-H25`.
- Pins (one line each, consumer updates the spec anticipated): `apps/web/lib/loyalty.test.ts` (`OK H1-H25`),
  `apps/web/lib/loyaltyBalancesUi.test.ts` (grid template, phone columns, dialog count 15 to 21),
  `apps/web/lib/loyaltyDeleteUi.test.ts` (delete column `sm:col-start-10` to `11`),
  `apps/web/lib/loyaltyFlightContract.test.ts` (response-schema list gains `LoyaltyObservationHistoryResponseSchema`),
  `apps/web/app/api/v1/loyalty/loyalty.test.ts` T42a-C7 (observations route exports `['GET', 'POST']`, was `['POST']`).
- `packages/contracts/**` untouched by me (G1 changes only).

## Deviation to adjudicate: ordering in JS with the shared comparator, not in SQL

My first store version ordered in SQL (`ORDER BY as_of, recorded_at, id` with an inner `DESC … LIMIT 400`).
The existing guard T42a-U4 (`apps/web/lib/loyalty.test.ts`, `secondReducerProblems`) fails on any loyalty
source whose SQL contains `ORDER BY … as_of` ("SQL picks newest"): the codebase forbids a second
definition of "newest". Rather than weaken the guard, `observationHistoryOf` reads the membership's rows
unordered through the existing `observationsOf` and sorts them with `compareDatedObservations`, the very
comparator `currentObservationByMembership` uses, then keeps the last 400. Consequences:
- The last reading is the current one by construction (I1 compares to `loadOverview`).
- The database read is the membership's whole series (only the answer is capped). Readings are typed,
  mailed or screenshotted, so a series is small; the spec's "unbounded read" failure mode is answered for
  the response, not for the read.
- M1–M3 are therefore applied to the store's `.sort(...)` call rather than to an SQL `ORDER BY` (see log).
Both statements run in one `REPEATABLE READ, READ ONLY` transaction.

## Palette and colour

The /travel row and dialogs use `gray-*` (the file's own palette; followed). The chart's line and points use
`NEUTRAL_HEX` from `@/lib/chartColors` (the file's "no judgment" colour); every other hex there is semantic
(operational blue, money in green, over budget red) and a loyalty balance is none of those. Grid stroke
`#f0f0f0` and cursor `#e5e7eb` are the `uiux-promax` values.

## Acceptance commands

| # | Command | Exit | Key output |
|---|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false); echo "exit=$?"` | `exit=0` | no output |
| 2 | A1.1: `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| wc -l)` | — | **`5`, not `0`** — see note below |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` | 0 problems, 0 warnings (baseline 5); one informational line `Pages directory cannot be found …` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts); echo "exit=$?"` | `exit=0` | `Tests  13 passed (13)`; T42i15-C1..C4 and T42a-U7 pass |
| 5 | `(cd apps/web && npx vitest run lib/domain/loyaltyHistory.test.ts lib/loyaltyHistoryUi.test.ts); echo "exit=$?"` | `exit=0` | `Test Files  2 passed (2)`, `Tests  9 passed (9)` |
| 6 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0` | `Test Files  146 passed (146)`, `Tests  1564 passed (1564)` (144 at G0 + 2 new) |
| 7 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyHistory.test.ts); echo "exit=$?"` | `exit=0` | `Tests  9 passed (9)` (I1–I9) |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0` | `Test Files  60 passed (60)`, `Tests  508 passed (508)`. First run failed T42a-C7 (pinned `['POST']`); pin updated to `['GET', 'POST']`, rerun green |
| 9 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts lib/loyalty.test.ts); echo "exit=$?"` | `exit=0` | `Tests  20 passed (20)`; registry unchanged, `OK H1-H25` pin |
| 10 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > …/h.txt; …` | `exit=0` | last line `OK H1-H25`; `grep -c '^H25 PASS'` = `5` |
| 11 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0` | — |
| 12 | `npm run build; echo "exit=$?"` | `exit=0` | `✓ Compiled successfully`; route `ƒ /api/v1/loyalty/memberships/[id]/observations` |
| 13 | `node /private/tmp/claude-501/s/553977287747/scratchpad/42i15/history-shots.mjs; echo "exit=$?"` | `exit=0` | `DIALOG OK desktop (dialog 638/638, page 1440/1440, 4 dots, 6 rows, tooltip "2001-04-1545 pointsScreenshot")`, `DIALOG OK phone (dialog 356/356, page 390/390, 4 dots, 6 rows, …)`; `sips -g pixelWidth`: 1440 and 390 |
| 14 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]'` | **`grep-exit=0`** | see note below |
| 15 | `git status --porcelain -- migrations db docs; echo "n=…"` | — | `n=0` |
| 16 | `grep -rn "member_number\|memberNumber\|display_name\|memberDisplayName\|raw_mail\|\"id\"" …/observations/route.ts; echo "grep-exit=$?"` | `grep-exit=1` | no match |

**#2 note.** The 5 non-`.test.ts` errors are all in `packages/contracts/loyalty.test 2.ts`, a gitignored iCloud
conflict copy dated 2026-12-10 (beside `packages/contracts/loyalty 2.ts`). Its name ends `.test 2.ts`, so the A1.1
filter does not drop it. The errors are the same missing-Node-types class A1.1 excuses (`Cannot find name 'node:fs'`,
`'URL'`, `import.meta.url`). With that file excluded the count is `0`. I did not delete the copies: they are outside
my surface and under the contracts hook. Orchestrator: delete both or amend the filter.

**#14 note.** Literal `grep-exit=1` is unreachable: changed files already held matches in untouched lines (SQL
positional placeholders throughout `loyaltyStore.ts`; comma-grouped fixtures in `lib/loyalty.test.ts` and
`loyaltyBalancesUi.test.ts`). Added lines only (`git diff -U0` plus all new files, 1293 lines): **0** comma-grouped
numbers. 11 lines contain a dollar sign followed by a digit, and every one is an SQL positional placeholder.
One is `observationHistoryOf`'s `WHERE id =` check. Ten are in the integration test's raw seed statements. None is
money. Cash in the new tests is built from a `CASH` constant, so no dollar-and-digit literal appears in them.

### H25 lines (`h.txt`)
```
H25 PASS owner: 200, envelope {success, data}, data {membershipId, readings, truncated:false}, 3 readings of exactly asOf/balance/unit/source ordered by as-of though the oldest arrived last: 2001-01-01 4 points import | 2001-01-05 44 points email | 2001-01-09 40 points typed; a membership with none is readings [] truncated false
H25 PASS second user: 200 with a body byte-identical to the owner's (284 bytes); neither holds ZQ41BGIFTROW
H25 PASS read-scope bearer token: 200 with the same body
H25 PASS no credential: 401; malformed id: 400 INVALID_INPUT; unknown id: 404 NOT_FOUND
H25 PASS /travel for both users: 200, the "Balance history:" icon on both seeded rows, no chart rendered on page load; 9 responses hold no member number
OK H1-H25
```

## Screenshot harness (#13)

- Path: `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/history-shots.mjs` (outside the repo). Adapted from
  `apps/web/scripts/screenshots.mjs`. It uses the already-migrated `b8_p42i15_throwaway` and does not drop or create it;
  it adds its own `ZQ42I15 Shot …` rows and a user/credential/session, and removes them at the end. Output goes to
  `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out/`. It opens /travel via `localhost`, so the client
  hydrates with no `next.config.ts` change. The phone run uses deviceScaleFactor 1, so the PNG is 390 px wide.
- Fixture: one membership with six readings: two in miles (`import`, `email`), then four in points (`typed`,
  `screenshot`, `email`, `import`). Two of the points readings share 2001-04-15. A second membership has no readings.
  A third has a reading and an unused certificate, to check the five-action phone row.
- DOM assertions at 1440 and 390: (a) dialog and document `scrollWidth <= clientWidth/innerWidth` and the dialog inside the
  viewport; (b) 4 point markers for 4 points readings, note "Earlier readings in miles are listed below, not charted.";
  (c) 6 table rows newest first with exact cells (`+12 points`, `-5 points`, `+15 points`, `—`, `+8 miles`, `—`);
  (d) hover tooltip `2001-04-15 / 45 points / Screenshot`; Escape closes and focus returns to the icon;
  (e) empty membership: "No balance readings yet.", no `svg.recharts-surface`; a backdrop click closes it;
  (f) every label starts `Balance history:`; the certificate row does not overflow at either width.
- PNGs: `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out/desktop.png` (1440),
  `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out/phone.png` (390),
  `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out/desktop-empty.png` (1440),
  `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out/phone-empty.png` (390).
  Shrunk copies `desktop-s.png` and `phone-s.png` are in the same folder. I viewed the desktop shot and an earlier phone shot.
  That phone shot showed the Change column wrapping (`+12` / `points`). I fixed it with an auto-layout table and `text-xs`
  below `sm`. The final phone PNG was not re-viewed; its DOM assertions passed.

## Mutation log

Script: `/private/tmp/claude-501/s/553977287747/scratchpad/42i15/mutate.py`. Each mutation is applied, the named test is
run with `-t`, and the file is restored. Raw output: `…/42i15/mutations.txt`. `git status` was clean of `.mutbak` files afterwards.

| # | Mutation (as applied) | Test | Result |
|---|---|---|---|
| M1 | store sort reversed: `compareDatedObservations(b, a)` | I1 | KILLED |
| M2 | store sort by as-of then id (recorded time dropped) | I1 | KILLED |
| M3 | store sort by id only | I1 | KILLED |
| M4a | keep 401 (cap + 1) | I3 | KILLED |
| M4b | keep the 400 OLDEST (`slice(0, cap)`) | I3 | KILLED |
| M5 | emit `id` in each reading | I2 | KILLED (C1 independently proves the schema refuses an `id` key) |
| M6 | change through `Number`, rounded to the unit's scale, then BigInt | U2 | **SURVIVED** (rounding hides the float error at fixture sizes) |
| M6 | same | U5 | KILLED (twenty-digit balance loses digits) |
| M6b | change through `Number`, unrounded text | U2 / U5 | KILLED / KILLED |
| M7 | no unit check on the predecessor | U2 | KILLED |
| M8 | Email and Manual swapped | U1 | KILLED |
| M9 | unit filter removed from the chart set | U3 | KILLED |
| M10 | history read with `LEFT JOIN loyalty_stays` | I7 | KILLED |
| M11 | unknown id answers an empty 200 | I5 | KILLED |
| M12 | history cell only when `m.balance !== null` | UI1 | KILLED |
| M13a | `useEffect` fetching the history in the popup | UI3 | KILLED |
| M13b | `app/travel/page.tsx` imports and references `observationHistoryOf` | UI4 | KILLED |

Every mutation is killed by at least one named test. U2 alone does not kill the rounded-number variant of M6. The
usd fixture rule (N.00 or N.50, N below ten) is too small for a rounded float to go wrong. U5 kills it.

## Not done / open

- #2 and #14 do not meet their literal expected values, for the reasons above. Neither is caused by this task's added code.
- The phone row at 390 px now has four to five 32 px action columns. The certificate row was measured not to overflow
  with a two-digit balance. A seven-digit balance on a row with a certificate was not measured at 390 px.
- Not tried on a real phone.

## G3 follow-up (REVIEW-1: N1, N2, INC-1, INC-2, INC-3), 2026-12-15

`git status` before starting: the same 12 modified and 7 untracked paths as at G2. No other changes.

### N1, the harness assertion (scratch, outside the repo)
`/private/tmp/claude-501/s/553977287747/scratchpad/42i15/history-shots.mjs` no longer asserts on
`documentElement`. It now asserts on the page scroller `body > div.flex-1` (scrollWidth <= clientWidth). It also asserts on
every `[data-membership-id] > div` row, before the dialog opens and while it is open.

### INC harness
`/private/tmp/claude-501/s/553977287747/scratchpad/42i15/inc.mjs` is an extension of the same harness (port 3196, the same scratch
DB, which it cleans after itself). `MODE=head` runs with `git show HEAD:apps/web/components/LoyaltyMembershipLine.tsx`
swapped in for the one file. That file alone decides the row layout: `TravelBalancesTable.tsx` is unchanged, and the
popup/chart files are only imported by it. The tree's copy was saved before the swap and restored afterwards; `cmp`
reported it identical, and `git status` showed the same 19 entries. In head mode the dialog steps (INC-3) are skipped.
Fixture (fabricated):
- INC-1: two card-currency memberships, each with a seven-digit points balance dated CURRENT_DATE - 400, a 17-character
  member number, no tier, and one with an unused certificate.
- INC-2: a program named `ZQ Atmos Rewards` (longer than "Atmos Rewards") with a 12-month inactivity rule and one
  reading dated so that the finding reads "membership lapses in 30 days without activity".
- INC-3: four points readings, two of them on 2001-04-15.

Raw outputs: `…/42i15/inc-tree.txt` (this tree before the fix), `…/42i15/inc-head.txt` (HEAD), `…/42i15/inc-tree2.txt` (after the fix).

| Check | HEAD | Tree before fix | Tree after fix |
|---|---|---|---|
| INC-1 cert row scrollWidth/clientWidth (390x844) | 358/358 | **366/358 FAIL** | 358/358 |
| INC-1 cert delete right vs innerWidth-16 | 374/374 | **382/374 FAIL** | 374/374 |
| INC-1 cert line two scroll/client | 182/182 | 146/146 | 178/178 |
| INC-1 cert page scroller | 390/390 | 390/390 | 390/390 |
| INC-1 cert phone program name width | 36 px | **0 px** | 40 px |
| INC-1 plain row / delete / line two / scroller | 358/358, 374/374, 226/226, 390/390 | 358/358, 374/374, 182/182, 390/390 | 358/358, 374/374, 214/214, 390/390 |
| INC-1 plain phone program name width | 80 px | 36 px | 76 px |
| INC-2 (1470x900, sidebar 220 px) expiry phrase scroll/client | 273/273 | **254/252 FAIL (truncated)** | 263/263 |
| INC-2 program name scroll/client | 124/124 (cell 174) | 124/124 (cell 161) | 124/124 (cell 153) |
| INC-2 row height (one icon line = 44 px) | 44 | 44 | 44 |
| INC-3 hover each 2001-04-15 dot | n/a | **one tooltip for both (45 points / Screenshot)** | two: "45 points / Screenshot" and "40 points / Email" |

In both HEAD and this tree, the cert row's member name is squeezed to 0 px at 390 px. This predates this task: the masked number,
copy control and age keep their width.

### What changed
- `apps/web/components/LoyaltyMembershipLine.tsx`: the column gap is `gap-x-1` (4 px) below `sm` and `gap-x-3` from `sm` up,
  which fixes INC-1. Expires is `2.4fr`, was `2.2fr`, which fixes INC-2. A comment records both measurements. The history icon
  is still on every row.
- `apps/web/lib/domain/loyaltyHistory.ts`: a second, third… reading of the same date is plotted a small step to the right
  (1.5% of the charted span, at least a quarter of a day), which fixes INC-3. This changes the plotted position only;
  the tooltip and table keep the reading's own date.
- `apps/web/lib/domain/loyaltyHistory.test.ts` U3: the same-day points have distinct, ordered x positions, keep their own
  `asOf`, and are spaced evenly within a few days.
- `apps/web/lib/loyaltyBalancesUi.test.ts`: the template pin now has `2.4fr` and `gap-x-1 sm:gap-x-3`, and the
  stale P8-42i7 measurement comment is rewritten (N2).
- N3 (oldest row of a truncated window shows "—") and N4: N3 is unchanged, as D7 allows. N4 is resolved by the INC-3 fix.

Phone row PNGs (390 px crops, shrunk copies `*-s.png` beside each):
`/private/tmp/claude-501/s/553977287747/scratchpad/42i15/out-inc/tree-phone-cert.png`, `…/tree-phone-plain.png`,
`…/head-phone-cert.png`, `…/head-phone-plain.png`. The INC-3 dialog is in `…/out-inc/tree-inc3.png`.

### Re-runs after the change
| # | Result |
|---|---|
| 1 | `exit=0` |
| 3 | `exit=0`, 0 problems |
| 5 | `exit=0`, `Test Files  2 passed (2)`, `Tests  9 passed (9)` |
| 6 | `exit=0`, `Test Files  146 passed (146)`, `Tests  1564 passed (1564)` |
| 13 | `exit=0`: `DIALOG OK desktop (dialog 638/638, scroller 1220/1220, 3 rows fit, 4 dots, 6 rows, …)`, `DIALOG OK phone (dialog 356/356, scroller 390/390, 3 rows fit, 4 dots, 6 rows, …)`; PNG widths 1440 and 390 |

Mutations re-run on the changed files (`…/42i15/mutations-2.txt`):
- M6: killed by U5; survives U2, as before.
- M6b, M7, M8, M9 and M12: killed.
- M14 (new; the same-day step removed): killed by U3.
- The added lines contain no comma-grouped number and no dollar-and-digit other than SQL placeholders.
