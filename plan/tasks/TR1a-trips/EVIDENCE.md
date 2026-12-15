# TR1a-trips — implementer evidence (G2 input)

Implementer run, 2026-12-15. Every figure below comes from fabricated `ZQ1A` / `ZQ41B` fixtures in scratch
databases; none is from the ledger. Dollar signs are left out of quoted output on purpose (AGENTS.md).
Full raw outputs of every command are kept outside the repo under
`/private/tmp/claude-501/s/353209721973/scratchpad/acc/NN.txt` (NN = acceptance number).

All acceptance commands were run with **bash** (the script `/private/tmp/claude-501/s/353209721973/scratchpad/acc.sh`),
from `/Users/andreianpilogov/Documents/b8/app`, with `U=postgresql://localhost/b8_tr1a_throwaway`. Note for the
orchestrator: under zsh, #18 and #19 as written abort with `no matches found: --include=*.ts` (zsh expands the
unquoted glob); run them under bash or quote the glob.

## What was built

- Domain (pure): `apps/web/lib/domain/trips.ts` — period as days, tab, S4 orders, picker order, start-year
  roll-up rule, exact decimal-text money (BigInt cents via `giftMatch`'s `cents`/`fromCents`), gap, labels, screen
  formatting. Tests `apps/web/lib/domain/trips.test.ts` (T1A-U1..U7).
- Store: `apps/web/lib/tripsStore.ts` — every trip, line, link read and write; every charge read through
  `visibleTransactions(viewer)`; no write to `transactions` or `budget_categories`. Client helper (no SQL):
  `apps/web/lib/tripsClient.ts`.
- Routes (S12): `apps/web/app/api/v1/trips/route.ts`, `trips/rollup/route.ts`, `trips/[id]/route.ts`,
  `trips/[id]/candidates/route.ts`, `trips/[id]/lines/route.ts`, `trips/[id]/lines/[lineId]/route.ts`,
  `apps/web/app/api/v1/transactions/[id]/trip/route.ts`; shared helper `apps/web/app/api/v1/trips/tripResponses.ts`.
- Pages: `apps/web/app/trips/page.tsx`, `apps/web/app/trips/[id]/page.tsx`. Components: `TripsTabs`, `TripsList`,
  `TripRollup`, `TripAddControl`, `TripForm`, `TripHeader`, `TripLines`, `TripCharges`, `TripCandidates`,
  `TripPicker` (all `apps/web/components/`).
- Sheet: `apps/web/components/TransactionDetailSheet.tsx` gains one import and one `<TripPicker …/>` line after the
  Category section. `CategoryPicker` and its `setCategory` call are unchanged. `transactions/[id]/route.ts` and
  `lib/transactionDetail.ts` are untouched (#16).
- Sidebar: `Trips` → `/trips` appended after Gifts (the loyalty pin requires `/travel` between Properties and Gifts).
- Gift surface: registry entries (`lib/giftSurfaceRegistry.ts`), `PAGES` rows + `w.trip` seed + H26 +
  `OK H1-H26` in `scripts/gifts-surface-check.mjs`, pin `OK H1-H26` in `lib/loyalty.test.ts:414`.
- Tests: `apps/web/lib/tripsUi.test.ts` (T1A-UI1..UI6), `apps/web/app/api/v1/trips/trips.test.ts` (T1A-I1..I16).

### Edits outside the files the spec lists (all needed for #9 to stay green; flagged for the reviewer)

- `apps/web/app/api/v1/gifts/giftSurfaces.test.ts`: X1 requires a probe for every text-bearing GET route in the
  registry, so probes for `trips/[id]` and `trips/[id]/candidates` were added (a trip holding the held row and the
  ordinary row; a held Travel row on no trip as the giver-only candidate).
- `apps/web/app/api/v1/gifts/giftAttach.test.ts`: T41c-C1 makes the same completeness check against its own probe
  table; two probes added (a trip holding the attached row). Without them #9 failed `1 failed | 60 passed` on the first
  run — recorded in `acc` history, fixed, rerun green.
- `apps/web/app/api/v1/gifts/giftTestKit.ts`: `clearOwn` also deletes `trips` named `ZQ41B%` (the links go with
  the deleted rows, the trip rows themselves would otherwise linger in the scratch database).

### Registry classes chosen

`trips/route.ts`, `trips/rollup/route.ts`, `transactions/[id]/trip/route.ts`: `numeric-only` (trip names, ids,
estimates and viewer-scoped figures, never a ledger row's text). `trips/[id]`, `trips/[id]/candidates`,
`trips/[id]/lines`, `trips/[id]/lines/[lineId]`: `text-bearing`, scenario `X1` (the line routes answer the same
`tripDetail(viewer, …)` builder X1 sweeps). Pages: `app/trips/page.tsx` `numeric-only`, `app/trips/[id]/page.tsx`
`text-bearing`, scenario `H26` (not added to `ROW_PAGES`; H26 covers it, as the spec allows).

### Palette

`/trips` and `/trips/[id]` follow the `uiux-promax` gray tokens and the `/travel` tab control; the Add buttons reuse
the app's outlined Add style (slate, as `CategoryManager`/`LoyaltyAddPanel` already do beside gray pages). The
sheet's Trip picker uses the sheet file's own slate palette, matching the Category picker beside it.

## Acceptance commands

| # | Result (verbatim key lines) |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `exit=0` (eslint prints only the pre-existing `Pages directory cannot be found …` notice; 0 problems). First run had 1 error (`react-hooks/set-state-in-effect` in `TripPicker.tsx`), fixed before the recorded run. |
| 4 | `Test Files  1 passed (1)` / `Tests  46 passed (46)` / `exit=0` |
| 5 | `Test Files  2 passed (2)` / `Tests  13 passed (13)` / `exit=0` (U1–U7 = 7, UI1–UI6 = 6) |
| 6 | `Test Files  149 passed (149)` / `Tests  1623 passed (1623)` / `exit=0` (baseline 146 files / 1564 tests; +3 files: contracts `trips.test.ts`, `lib/domain/trips.test.ts`, `lib/tripsUi.test.ts`) |
| 7 | `1` … `INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1793800000000_trips', NOW());` … `Migrations complete!` / `exit=0` |
| 8 | `Test Files  1 passed (1)` / `Tests  16 passed (16)` / `exit=0` |
| 9 | `Test Files  61 passed (61)` / `Tests  524 passed (524)` / `exit=0` (the `relation "webauthn_credentials" does not exist` log lines in the raw output come from an existing auth fixture and are pre-existing) |
| 10 | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 11 | `exit=0` / `OK H1-H26` / `6` |
| 12 | `exit=0` |
| 13 | `exit=0`; the route list shows `ƒ /api/v1/trips`, `/api/v1/trips/[id]`, `…/candidates`, `…/lines`, `…/lines/[lineId]`, `/api/v1/trips/rollup`, `ƒ /trips`, `ƒ /trips/[id]` |
| 14 | `TRIPS OK desktop (…)` / `TRIPS OK phone (pointer:coarse=true; trips 390<=390; add-trip fields 5; past 390<=390; detail 390<=390; add-line fields 3; page fields 6; sheet 390<=390; picker fields 1)` / `exit=0`; `sips -g pixelWidth`: `1440` and `390`; `git status --porcelain docs/` empty |
| 15 | `n=       0` |
| 16 | `0` |
| 17 | Raw `grep-exit=0`: every hit on an added line is a SQL positional placeholder (`$1`…`$9`) or a pre-existing line in an untouched region of a modified file (`lib/loyalty.test.ts` 104–133, `db/schema.sql`). Judged on added lines (`git diff -U0 HEAD` `+` lines plus all new files, 4086 lines): comma-grouped pattern `0` matches; dollar-before-figure pattern (`\$[0-9]+\.[0-9]` or `\$[0-9]{1,3},[0-9]`) `0` matches. The two comma-grouped formatter expectations in `lib/domain/trips.test.ts` are joined at run time (A0.1). |
| 18 | `grep-exit=1` (store paths: `apps/web/lib/tripsStore.ts`, `apps/web/lib/tripsClient.ts`, both matched by the `lib/trips*.ts` glob) |
| 19 | `grep-exit=1` |

## T2 table names

`trips`, `trip_lines`, `trip_charges` (as G1 specified); `select count(*) … where table_name in (…)` → `3`.

## Migration log and the database invariants

`node-pg-migrate up` on the empty scratch DB: #7 above. Raw SQL demonstration (one transaction, rolled back;
`/private/tmp/claude-501/s/353209721973/scratchpad/demo.sql`):

```
-- 1. a second link for the same transaction:
ERROR:  duplicate key value violates unique constraint "trip_charges_transaction_key"
-- 2. a link to a line of another trip:
ERROR:  insert or update on table "trip_charges" violates foreign key constraint "trip_charges_line_same_trip_fkey"
-- 3. deleting the line keeps the link, unplaced:
 links on X | 1 |      0
-- 4. deleting the trip removes its lines and links and leaves the transactions:
 links left        | 0
 lines left on X   | 0
 transactions left | 2
```

## H26 lines (`h.txt`)

```
H26 PASS recipient: /trips, /trips?tab=past and /trips/1 answer 200 and hold no ZQ41BGIFTROW; the ordinary charge ZQ41BPLAINROW is on the trip page
H26 PASS giver: /trips/1 shows the held charge and the ordinary one; the giver's candidate list holds the held Travel row
H26 PASS recipient: GET /api/v1/trips/1 and /api/v1/trips/1/candidates by cookie and by read token answer 200 with no ZQ41BGIFTROW; the held charge is out of the recipient's list, count and line actual (charges 1 vs the giver's 2)
H26 PASS recipient: PUT /api/v1/transactions/<held row>/trip answers 404 with a body byte-identical to a missing row's; no link stored; GET of the linked held row's link is the same 404 and names no trip
H26 PASS with the reveal date yesterday the recipient's /trips/1 and /api/v1/trips/1 hold the held charge (count 2); moved back, masked again (count 1)
H26 PASS the Past trip with no gift charge: the /trips card and the API figures (actual 56.78, estimate 90.00) are byte-identical for both people; 6 probed routes answer 401 with no credential
OK H1-H26
```

## Harness (#14)

- Path: `/private/tmp/claude-501/s/353209721973/scratchpad/tr1a-harness.mjs` (outside the repo). Changes from
  `screenshots.mjs`: database `b8_tr1a_throwaway` (re-created and migrated before seeding, re-created clean after the
  run), its own `ZQ1A` seed, output directory below, pages `/trips`, `/trips?tab=past`, `/trips/<id>`,
  `/transactions` + sheet. It starts `next dev` without `-H` and browses `http://localhost:3197`, so the page
  hydrates without touching `next.config.ts` (`allowedDevOrigins`). Asserts (a)–(f) in the DOM; (b) at 390 px only.
- Desktop PNGs (1440 wide): `/private/tmp/claude-501/s/353209721973/scratchpad/shots/trips-desktop.png`,
  `trips-rollup-desktop.png`, `trips-past-desktop.png`, `trip-detail-desktop.png`, `sheet-picker-desktop.png`.
- Phone PNGs (390 wide): `/private/tmp/claude-501/s/353209721973/scratchpad/shots/trips-phone.png`,
  `trips-rollup-phone.png`, `trips-past-phone.png`, `trip-detail-phone.png`, `sheet-picker-phone.png`.
- (c) roll-up checked three ways: no Travel row (budget "—", "No Travel budget set"), a budget above the plan
  ("planned … of the Travel budget, … not yet planned"), and below it ("planned …, … over the Travel budget").

## Sample computed output (fabricated)

I2 trip detail payload (`tripDetail`), abbreviated to the figures:

```
"estimate": "750.50", "actual": "425.75", "difference": "324.75", "chargeCount": 5,
lines: A estimate "500.00" actual "60.00" difference "440.00" chargeCount 2
       B estimate "250.50" actual "300.50" difference "-50.00" chargeCount 1
       C estimate "0.00"   actual "0.00"   difference "0.00"   chargeCount 0
"unplaced": { "actual": "65.25", "chargeCount": 2 }
charges: five rows, date descending, each with its own signed amount ("-10.00", "75.25", "300.50", "-40.00", "100.00")
```

Roll-up with a Travel budget of 900.00 and a trip `2098-12` to `2099-01` (estimate 120.00) beside a `2098` trip
(80.00) and the I2 trip in April 2099 (750.50):

```
ROLLUP 2098 {"year":2098,"planned":"200.00","tripCount":2,"budget":"900.00","gap":"700.00"}
ROLLUP 2099 {"year":2099,"planned":"750.50","tripCount":1,"budget":"900.00","gap":"149.50"}
```

The spanning trip counts in 2098 only.

## Mutation log

Each mutation was applied by `/private/tmp/claude-501/s/353209721973/scratchpad/mut/run.sh` (backup, run, restore);
outputs in `…/scratchpad/mut/M*.txt`. The tree was checked clean of mutations afterwards (no `.orig` files; the final
acceptance run is on the restored code).

| # | Mutation | Failing test(s) |
|---|---|---|
| M1 | `AND t.amount > 0` in the eligible-charges source | I2, I3 |
| M2 | charges joined to `(SELECT *, FALSE AS gift_masked FROM transactions)` | I9, I10; #19 `grep-exit=0` naming `tripsStore.ts:71` |
| M3 | gift filter dropped from the per-trip totals only | I9, I10 |
| M4 | hidden filter dropped / transfer filter dropped (two runs) | I11 / I11 |
| M5 | `periodEnd >= today` → `>` | U2 |
| M6 | month end always the 30th | U1, U2 |
| M7 | roll-up year from the end, not the start | U4; I5 |
| M8 | `exclude_from_budget` / `is_income` filters removed | I5 |
| M9 | `gap = planned - budget` | U6; I5 |
| M10 | absent budget gives a gap against zero (domain) / `COALESCE(SUM, 0)` budget (store) | U6 / I5 |
| M11 | move as a plain INSERT (second link) | I6 (also I15, I16) |
| M12 | see note | I6 |
| M13 | trip delete nulls the linked rows' category first | I13 |
| M14 | line delete releases its charges | I13 |
| M15 | picker visibility by category alone | UI4 |
| M16 | masked row no longer `missing` in the standing check | I9 |
| M17 | `differenceOf` via `Number(…) - Number(…)).toFixed(2)` | U5 |
| M18 | `DELETE /trips/[id]` authorises as a GET (scope check dropped) | I15 |
| M19 | candidates ordered by distance from the trip's start | I12 |
| M20 | `text-base` removed from the estimate field | UI3 |

**M12 note (honest):** removing only the store's pre-check (`SELECT 1 FROM trip_lines WHERE id = $1 AND trip_id = $2`)
is an equivalent mutant — the composite foreign key refuses the write, the store maps SQLSTATE 23503 to the same 400,
and all 16 tests pass (`mut/M12a.txt`). That is the invariant working: the database decides. Removing the pre-check
**and** the 23503 mapping (the route no longer refusing the line itself) fails I6 with
`violates foreign key constraint "trip_charges_line_same_trip_fkey"` (`mut/M12b.txt`); I7 proves the database refuses
it independently.

Two tests were strengthened while running the mutations, before the final acceptance run: U5 gained a sixteen-digit
difference (`toFixed(2)` passes the other cases), and `rollupYearOf` now takes both ends so M7 is a mutation of the
domain rule itself (U4 asserts on `('2026-12', '2027-01')`).

## Known limits, not failures

- The Trip picker's visibility uses the row's category as the sheet opened it; re-filing a row to Travel inside the
  same open sheet shows the picker on the next open, not immediately.
- On a 390 px phone the trip page's Item column is narrow (labels wrap to several lines); no sideways scroll.
- `AGENTS.md` was not dirtied by `next dev` in this run.
