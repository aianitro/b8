# TR1b-trips-suggest — implementer evidence (G2 input)

Implementer run, 2026-12-15. Every figure below comes from fabricated `ZQ1B` / `ZQ41B` fixtures in scratch
databases; none is from the ledger. Dollar signs are left out of quoted output on purpose (AGENTS.md).
Full raw outputs of every acceptance command are kept outside the repo under
`/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/acc/NN.txt` (NN = acceptance number), written by
`/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/acc.sh`, which holds each command verbatim from SPEC.md and
was run with **bash** from `/Users/andreianpilogov/Documents/b8/app`. The recorded run is one uninterrupted pass of
#1 to #23 in order, on the final tree (after every mutation had been reverted).

## What was built

- Pure window code: `apps/web/lib/domain/tripWindow.ts`. Exported names (SPEC.md asks for them):
  `monthsBefore(day, months)` (calendar-month subtraction with the end-of-month clamp), `nextDay(day)`,
  `daysAfter(day, days)`, `suggestionWindowFrom(periodStart)` (the S1 end), `suggestionWindowTo(periodEnd)` (the S2
  end), `suggestionWindow(periodStart, periodEnd)`, and `tripSuggestionWindow(precision, start, end)` (the S3 window of
  a stored trip, through TR1a's `periodStartOf` / `periodEndOf`; this is what the store calls). Integer and text
  arithmetic only, month lengths from the contract's `tripDaysInMonth`.
- Store: `apps/web/lib/tripsStore.ts` gains `suggestions(viewer, tripId)`, `putDismissal`, `deleteDismissal` and a
  private `dismissalStanding`. `suggestions` is ONE query through `visibleTransactions(viewer)` with
  `gift_masked = FALSE`; both lists and `total` are window functions (`ROW_NUMBER` / `COUNT` partitioned by the
  `EXISTS` dismissal flag) over that one set, so the count cannot include a row the lists leave out, and the cap of
  25 applies per list after the split (dismissed rows never take suggestion slots). Membership (on any trip,
  dismissed for this trip) is `EXISTS`, never a join. The PUT is `INSERT … ON CONFLICT (trip_id, transaction_id)
  DO NOTHING` (the key decides). The refusal order reuses TR1a's `rowStanding`: unknown trip, unknown row and masked
  row are all `missing` → the one TR1a 404 body; only then is a visible hidden/transfer/untracked row 400.
  The eligibility predicate in the suggestion query repeats `candidates`' four conditions word for word (TR1a nit
  N5, deliberately not fixed, as the spec's non-goals say).
- Routes: `apps/web/app/api/v1/trips/[id]/suggestions/route.ts` (GET) and
  `apps/web/app/api/v1/trips/[id]/dismissals/[transactionId]/route.ts` (PUT, DELETE), on TR1a's
  `tripResponses.ts` helpers; `callerOf` runs first in every handler.
- Page and component: `apps/web/app/trips/[id]/page.tsx` loads `suggestions(viewer, id)` for `pageViewer(...)`
  (the same store function as the route) and renders the new `apps/web/components/TripSuggestions.tsx` between
  `TripCharges` and `TripCandidates`. The literal texts of S10 are used as written; rows carry
  `data-suggestion-id`, dismissed rows `data-dismissed-id`; the Dismissed list is a native `<details>` (collapsed by
  default); every action ends in `router.refresh()`; the one field is `text-base sm:text-sm`.
- Gift surface: registry entries in `apps/web/lib/giftSurfaceRegistry.ts`
  (`app/api/v1/trips/[id]/suggestions/route.ts` → `text-bearing`, scenario `X1`;
  `app/api/v1/trips/[id]/dismissals/[transactionId]/route.ts` → `numeric-only`, no exemption); probes in
  `giftSurfaces.test.ts` (X1: a `ZQ41B Wide Trip`, year 2000 to 2100, added to the existing trip world; the giver
  sees the held Travel row `ZQ41BXGIFT trip` in its suggestions) and `giftAttach.test.ts` (C1: a
  `ZQ41B Attach Wide Trip`, same span); H27 in `apps/web/scripts/gifts-surface-check.mjs`, final line `OK H1-H27`;
  pin `OK H1-H27` in `apps/web/lib/loyalty.test.ts:414`; `TRIP_COMPONENTS` in `apps/web/lib/tripsUi.test.ts`
  gains `components/TripSuggestions.tsx`.
- Tests: `apps/web/lib/domain/tripWindow.test.ts` (T1B-U1..U5), `apps/web/lib/tripSuggestUi.test.ts`
  (T1B-UI1..UI5), `apps/web/app/api/v1/trips/tripSuggest.test.ts` (T1B-I1..I14). T1B-C1..C4 were written at G1.

Nothing under `packages/contracts/**`, `migrations/**` or `db/schema.sql` was edited in this step. No contract flaw
was found.

### Real table name and registry classes

Table `trip_dismissals` (columns `trip_id`, `transaction_id`, `created_at`; primary key on the pair). Registry:
suggestions route `text-bearing` / `X1`; dismissals route `numeric-only`.

### Palette

`/trips/[id]` follows the `uiux-promax` gray tokens, as TR1a's `TripCandidates.tsx` beside it does; the buttons are
TR1a's candidate-row outlined style (`border-gray-200`), and a refund is `text-green-600` as in TR1a. No slate here.

## Acceptance commands

| # | Result (verbatim key lines) |
|---|---|
| 1 | `exit=0` |
| 2 | `0` (printed padded by `wc`: `       0`) |
| 3 | `exit=0` (eslint prints only the pre-existing `Pages directory cannot be found …` notice; 0 problems) |
| 4 | `28` |
| 5 | `Test Files  1 passed (1)` / `Tests  58 passed (58)` / `exit=0` |
| 6 | `Test Files  4 passed (4)` / `Tests  23 passed (23)` / `exit=0` |
| 7 | `Test Files  151 passed (151)` / `Tests  1645 passed (1645)` / `exit=0` (baseline 149 / 1623; +2 files) |
| 8 | `… INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1793900000000_trip_dismissals', NOW());` / `Migrations complete!` / `exit=0` |
| 9 | `1793900000000_trip_dismissals.sql` / `4` / `2` / `0` |
| 10 | printed counts `3` then `4`, `exit=0` |
| 11 | `Test Files  1 passed (1)` / `Tests  14 passed (14)` / `exit=0` |
| 12 | `Tests  16 passed (16)` / `exit=0` / `0` |
| 13 | `Test Files  62 passed (62)` / `Tests  538 passed (538)` / `exit=0` (baseline 61 / 524) |
| 14 | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 15 | `3` / `1` / `1` / `0` |
| 16 | `exit=0` |
| 17 | `exit=0` / `OK H1-H27` / `6` |
| 18 | `exit=0`; the route list shows `ƒ /api/v1/trips/[id]/dismissals/[transactionId]` and `ƒ /api/v1/trips/[id]/suggestions` |
| 19 | `TRIPS-SUGGEST OK desktop (…)` / `TRIPS-SUGGEST OK phone (pointer:coarse=true; detail 390<=390; suggestion fields 25; after add 390<=390; empty 390<=390; no suggest on /trips)` / `exit=0`; `sips -g pixelWidth`: 1440 for the three desktop PNGs, 390 for the three phone PNGs; `docs-dirty=0` |
| 20 | `0` / `0` |
| 21 | Per A0.1: diff gate `0`; the same grep over the new route and store files: no match, `new-files-grep-exit=1`. The first command's TR1a matches, recorded not judged (`grep-exit=0`): `tripsStore.ts:277` INSERT INTO trip_lines, `:291` UPDATE trip_lines, `:307` DELETE FROM trip_lines, `:541` INSERT INTO trip_charges, `:556` DELETE FROM trip_charges — all TR1a statements (addLine, patchLine, deleteLine, putLink, deleteLink), unchanged; the line numbers moved only because the TR1b block sits above them. |
| 22 | `grep-exit=1` |
| 23 | `grep-exit=1` |

One earlier full integration run (before the recorded pass, same code) had `T41c-C1` time out at 5138 ms
(`Tests  1 failed | 537 passed (538)`); alone it passed in 463 ms, and the recorded #13 run is green. Recorded as a
load-related timeout of that one long case, not a failure of the change; the reviewer may want to watch it.

## Migration log and the database invariants

`node-pg-migrate up` on the empty scratch DB: #8 above. Down then up: #10 above (3, then 4). Raw SQL demonstration
(one transaction, rolled back; `/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/demo.sql`, output `demo.out`):

```
 dismissals before |     4        (trips A and B, each dismissing rows x and y)
ERROR:  duplicate key value violates unique constraint "trip_dismissals_pkey"
DETAIL:  Key (trip_id, transaction_id)=(1, 1) already exists.
 after trip delete: rows left (B only)     |     2
 after transaction delete: rows left (B,y) |     1
 transactions left |     1        (only x was deleted; y kept)
 trips left        |     1
```

The unknown-trip and unknown-transaction `23503` cases are asserted by T1B-I9.

## H27 lines (`acc/17-h.txt`)

```
H27 PASS recipient: /trips/3 answers 200 with no ZQ41BGIFTROW; ZQ1BPLAIN is in the Suggested section (1 rows)
H27 PASS giver: /trips/3 shows the held row in the Suggested section
H27 PASS recipient: GET /api/v1/trips/3/suggestions by cookie and by read token answers 200 with no ZQ41BGIFTROW, total 1 equal to the page's Suggested rows; the giver's total is 2
H27 PASS recipient: PUT and DELETE /api/v1/trips/3/dismissals/<held row> answer 404 with a body byte-identical to a missing transaction's; 0 dismissal rows for the held row
H27 PASS with the reveal date yesterday the recipient's /trips/3 and /api/v1/trips/3/suggestions suggest the held row (total 2); moved back, masked again (total 1)
H27 PASS the giver's dismissal of ZQ1BPLAIN shows under Dismissed only for the recipient, whose DELETE restores it for both; GET, PUT and DELETE answer 401 with no credential; a read token's PUT answers 403 and stores nothing
OK H1-H27
```

H27 reuses H26's held Travel row on no trip (`zq1a-check-gift-candidate`, carrying the canary) as the gift row,
and adds `ZQ1B Surface Trip` (year, 2000 to 2100) and one ordinary Travel row `ZQ1BPLAIN`.

## Harness (#19)

- Path: `/private/tmp/claude-501/s/353209721973/scratchpad/tr1b-harness.mjs` (outside the repo; a copy of TR1a's
  harness with the database `b8_tr1b_throwaway`, its own `ZQ1B` seed — a May 2027 trip with 27 Travel charges in its
  window, one pre-dismissed, every fifth with a long unbroken name, one refund; a 2030 day trip with none — the
  output directory below, and the pages `/trips/<id>`, `/trips/<empty id>`, `/trips`, `/trips?tab=past`). It ends by
  re-creating and migrating the database empty.
- Asserts (a) 25 `[data-suggestion-id]`, `Showing the newest 25 of 26.`, `Dismissed (1)` collapsed by default then
  opened, no sideways scroll, the refund as `+` and green; (b) at 390 px all 25 selects at 16 px or more; (c)
  Suggested before Add charges, and Add charges equal to TR1a's candidate set read from Postgres, suggested and
  dismissed rows included; (d) Suggest again, Not this trip (row to `Dismissed (1)`, still in Add charges), Suggest
  again, Add to trip (row on the trip's charges, gone from Suggested and Add charges, link stored); (e) the empty
  sentence and no list; (f) no `/suggest/i` in `/trips` and `/trips?tab=past`.
- Desktop PNGs (1440 wide): `/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/shots/trip-suggest-desktop.png`,
  `trip-suggest-dismissed-desktop.png`, `trip-suggest-empty-desktop.png`.
- Phone PNGs (390 wide): `/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/shots/trip-suggest-phone.png`,
  `trip-suggest-dismissed-phone.png`, `trip-suggest-empty-phone.png`.
- Known shot limit: the shots are viewport captures scrolled to the section; on the phone the fixed app header
  covers the top of the scrolled-to element, so `trip-suggest-dismissed-phone.png` shows the last dismissed row's
  "Suggest again" and the Add charges list below it rather than the `Dismissed (1)` summary line. The DOM assertions,
  not the pictures, are the gate.

## Sample computed output (fabricated)

A month trip `2094-04` with 28 Travel charges in its window, one refund and one dismissed (scratch test copied into
the tree for one run and deleted after):

```
PUT 200 {"success":true,"data":{"tripId":3,"transactionId":5,"dismissed":true}}
GET 200 windowFrom=2093-04-01 windowTo=2094-05-07 total=27 suggestions=25 dismissed=1
first three suggestions: [{"transactionId":30,"date":"2094-03-08","amount":"38.00","merchant":"ZQ1BPLAIN Shop 28","mappedCategory":"Travel"},{"transactionId":29,"date":"2094-02-26","amount":"-40.00","merchant":"ZQ1BPLAIN Shop 27","mappedCategory":"Travel"},{"transactionId":28,"date":"2094-02-16","amount":"36.00","merchant":"ZQ1BPLAIN Shop 26","mappedCategory":"Travel"}]
dismissed: [{"transactionId":5,"date":"2093-07-01","amount":"13.00","merchant":"ZQ1BPLAIN Shop 3","mappedCategory":"Travel"}]
DELETE 200 {"success":true,"data":{"tripId":3,"transactionId":5,"dismissed":false}}
```

## Mutation log

Runner: `/private/tmp/claude-501/s/353209721973/scratchpad/tr1b/mut/run.py` (applies one textual mutation, runs
the named suite, restores the file byte for byte); raw outputs `…/tr1b/mut/M*.txt`. M24 and M25 were applied as
database changes on the scratch DB (`…/mut/db_and_grep.sh`, output `M24-M25.txt`) because `migrations/**` is
write-protected; each was undone by `node-pg-migrate down 1` then `up`. M15 and M26 were also run against the
#22 / #21 greps (`…/mut/grep_muts.py`, output `M15-M26-greps.txt`). The tree was checked restored afterwards
(the recorded acceptance pass ran on it).

| # | Mutation | Failing test(s) |
|---|---|---|
| M1 | "from" end as 365 days back | U1, U3, U5; I1, I2 |
| M2 | no leap-day clamp: (a) emits `02-29` in a common year; (b) rolls to `03-01` | (a) U1, U3, U5; I2 — (b) U1, U3, U5; I2 |
| M3 | "to" end of (a) 6 days; (b) 8 days | U2, U3, U5; I1, I2, I3 (both) |
| M4 | "to" end exclusive | I2, I3 |
| M5 | "from" end exclusive | I2, I3 |
| M6 | window from the unit texts (`start_text` / `end_text` padded) instead of `periodStart` / `periodEnd` | U3; I1, I3 |
| M7 | "from" end measured from `periodEnd` | U3; I1, I2, I3 |
| M8 | category match `LOWER(TRIM(…))` | I1 |
| M9 | a charge linked to this trip still suggested | I1, I6 |
| M10 | a charge linked to another trip still suggested | I1, I6 |
| M11 | drop (a) hidden; (b) transfer; (c) untracked filter | (a) I1, I4, I11 — (b) I1, I11 — (c) I1, I11 |
| M12 | (a) ascending; (b) ranked by distance to the trip's end | (a) I1, I2, I3, I4, I5, I7, I10, I11 — (b) I4 |
| M13 | cap (a) 24; (b) 26; (c) `total` capped | I4 (each) |
| M14 | `gift_masked = FALSE` dropped (masked rows listed and counted) | I10 |
| M15 | list read from `(SELECT *, FALSE AS gift_masked FROM transactions)` | I10; #22 `grep-exit=0` naming `tripsStore.ts:386` |
| M16 | dismissal filter ignores the trip (global) | I6, I7 |
| M17 | dismissed rows still suggested | I5, I6, I9, I10, I11, I13 |
| M18 | dismissed rows removed from the candidates list | I5 |
| M19 | PUT without `ON CONFLICT DO NOTHING` (repeat raises `trip_dismissals_pkey`) | I5, I14 |
| M20 | masked or unknown id on PUT answers 400 | I10, I11, I12 |
| M21 | DELETE checks the trip only, so a masked row's dismissal is removable | I10, I12 |
| M22 | eligibility checked before the 404s | I11 |
| M23 | `putLink` deletes the row's dismissals | I5, I6 |
| M24 | FK without `ON DELETE CASCADE`: (a) on `trip_id`; (b) on `transaction_id` (database change) | I8 (both) |
| M25 | a `user_id` column on the table (database change) | I9; #9 last line `1` |
| M26 | PUT writes `transactions.note` | I14; #21 diff gate `1` |
| M27 | PUT authorises as a GET (scope check bypassed) | I13 |
| M28 | (a) the word "suggest" in `TripsList.tsx`; (b) `suggestionCount` on list items | (a) UI5 — (b) I14 |
| M29 | `text-base sm:text-sm` removed from the select | UI2 |
| M30 | the suggestions probe removed from (a) X1; (b) C1 | (a) T41b-X1 — (b) T41c-C1 |

Every mutation in the spec's list was killed. Two notes, stated plainly:

- M13's contract half (C1 refusing 26 items) and M28's contract half (`TripSummarySchema` accepting a
  `suggestionCount`) could not be applied: `packages/contracts/**` is write-protected for this role. Both are
  covered by T1B-C1 and C4 as written at G1, and the store halves were applied and killed above.
- M14, M20 and M21 were shown killed by I10 (and I11 / I12); the H27 HTTP script was not re-run under each
  mutation (one script run takes several minutes). H27 probes 3 and 4 assert the same properties over HTTP on the
  correct code.
- M12(b) was first written as "distance from `windowFrom`", which is the same order as date-descending (an
  equivalent mutant, it survived); it was rewritten as distance to the trip's end and killed by I4.

## Choices the reviewer should look at

- The page calls `notFound()` when the suggestions read refuses; that happens only for an unknown trip, which
  `tripDetail` already sends to 404.
- `GET /trips/[id]/suggestions` reads the trip row then runs one query; no per-row or per-section second query.
- `dismissalStanding` runs the trip lookup and TR1a's `rowStanding` together and folds them into one `missing`, so
  their order cannot distinguish a masked row from an unknown trip. A trip or row deleted between the check and the
  insert is the foreign key's `23503`, mapped to the same 404.
- The X1 probe adds a second trip to the shared `tripWorldOf` world rather than a separate world, so the
  existing TR1a probes keep their trip id.
- `AGENTS.md` was not dirtied by `next dev` in this run.
