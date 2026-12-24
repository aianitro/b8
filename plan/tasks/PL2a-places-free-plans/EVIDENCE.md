# PL2a-places-free-plans — evidence (implementer, 2026-12-24)

Every acceptance command below was run by the implementer under `bash` from the repo root, on Postgres
16.14, against the scratch database `b8_pl2a_throwaway`. Outputs are verbatim (long outputs trimmed to
their result lines, the trimming named). Nothing was run through `rtk`. Nothing is committed.

## Files changed by the implementer

- `apps/web/lib/placePlansStore.ts` — selects and writes `place_name`; `planOf` omits the `name` key for a
  catalog plan; ORDER BY gains the name tie-break (`(p.place_name IS NOT NULL), p.place_name COLLATE "C"`);
  `ON CONFLICT ON CONSTRAINT place_plans_place_date_key` replaced by index inference
  `ON CONFLICT (place_kind, place_code, plan_date, plan_precision, (COALESCE(lower(place_name), '')))` (G1 A2);
  PUT always writes `place_name` (NULL without `name`). Mark-visited SQL unchanged: it already writes the
  plan's own (kind, code), which is the parent for a free-form plan.
- `apps/web/app/api/v1/places/plans/route.ts`, `.../[id]/visited/route.ts` — doc comments only.
- `apps/web/lib/places/planPins.ts` — header comment only (the (kind, code, member) key already dedupes at
  the parent; no logic change was needed, and U1–U6 pin that).
- `apps/web/components/PlacePlanPlace.tsx` (new) — the mode switch ("From the list" / "Type a place"),
  the name field, the kind select (parks only in list mode) and the place select.
- `apps/web/components/PlacePlanForm.tsx` — mode and name state, `switchMode` resets the place (and a
  park kind to Country), submit disabled on a blank name, `name` sent only in typed mode.
- `apps/web/components/PlacePlanRow.tsx` — label from `planPlaceLabel`; `data-plan-name` and
  `break-words` only on a free-form row (catalog markup byte-identical, UI6).
- `apps/web/lib/placePlansUi.test.ts` — the one permitted edit: field total 7 to 8 (see #28).
- New tests: `apps/web/lib/places/placePlansFree.test.ts` (U1–U6), `apps/web/lib/placePlansFreeUi.test.ts`
  (UI1–UI6), `apps/web/app/api/v1/places/plans/plansFree.test.ts` (I1–I14).
- Not touched: `apps/web/app/places/page.tsx` (no change was needed), contracts, migrations, schema.

Palette: /places is `gray-*`; the mode switch uses the design system's toggle tokens (`bg-gray-900` /
`bg-gray-100`), which match the file. No conflict.

## Acceptance results

| # | Result |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `✖ 1 problem (0 errors, 1 warning)` (the known PL2 N4 `pad2` warning in `packages/contracts/placePlans.ts:106`), `exit=0` |
| 4 | `Test Files  2 passed (2)`, `Tests  139 passed (139)`, `exit=0` |
| 5 | `Test Files  4 passed (4)`, `Tests  24 passed (24)`, `exit=0` |
| 6 | `Test Files  5 passed (5)`, `Tests  73 passed (73)`, `exit=0`; `git status --porcelain` lists none of the five files |
| 7 | `1`, `Migrations complete!`, `exit=0`; `> - 1794300000000_place_plan_names` in the applied list |
| 8 | `1` |
| 9 | `seed=0`, nine `exit=1`, `edge1=0`, `edge2=0`, `edge3=1`, `rows=2` |
| 10 | `catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 month=0 parent=0 date=0` (one per line) |
| 11 | `down=0`, `up=0`, `2\|0\|1,2`, `members=3`, `catalogdup=1` |
| 12 | `down=0`, `0`, `2`, `u`, `members=3`, `catalogdup=1`, `up=0`, `0` (last line split into two `$P -c` calls per G1 A1) |
| 13 | `Test Files  1 passed (1)`, `Tests  14 passed (14)`, `exit=0` |
| 14 | `Test Files  67 passed (67)`, `Tests  599 passed (599)`, `exit=0` |
| 15 | `Test Files  166 passed (166)`, `Tests  1942 passed (1942)`, `exit=0` (see deviation D1 on the count) |
| 16 | `Test Files  2 passed (2)`, `Tests  20 passed (20)`, `exit=0` |
| 17 | port 3198 listeners `0` before; `exit=0`, last line `OK H1-H27` |
| 18 | `exit=0` |
| 19 | `buildPlacesMap: both geometry files match a fresh generation (world 180 outlines, US 51; projection agreement 4.0e-13)`, `exit=0` |
| 20 | `exit=0`; route list has `ƒ /api/v1/places/plans`, `ƒ /api/v1/places/plans/[id]`, `ƒ /api/v1/places/plans/[id]/visited`, no new places route |
| 21 | `FREEPLANS OK desktop`, `FREEPLANS OK phone`, `160 ok, 0 FAIL`, `exit=0`; `git status --porcelain docs/` 0 lines; `sips -g pixelWidth` 1440 and 390 |
| 22 | prints nothing, `grep-exit=1` |
| 23 | `grep-exit=1` |
| 24 | `grep-exit=1` |
| 25 | `0`, then `grep-exit=1` |
| 26 | `exit=0` |
| 27 | `0`, `9`, `1` |
| 28 | `4` — the four lines are the field-total comment and assertion in `placePlansUi.test.ts` (shown below); the other three PL2 test files are unchanged |

#28 diff lines, verbatim:
```
-    // kind, place, precision (a select), day, month, year, one member checkbox.
-    expect(scans.flatMap((s) => s.fields)).toHaveLength(7);
+    // kind, place, precision (a select), day, month, year, one member checkbox, and PL2a's typed place name.
+    expect(scans.flatMap((s) => s.fields)).toHaveLength(8);
```

#20 route list lines, verbatim:
```
├ ƒ /api/v1/places
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/places/plans
├ ƒ /api/v1/places/plans/[id]
├ ƒ /api/v1/places/plans/[id]/visited
├ ƒ /api/v1/places/visits/[memberId]/[kind]/[code]
├ ƒ /places
```

#22 to #28 verbatim output:
```
#22
grep-exit=1
#23
grep-exit=1
#24
grep-exit=1
#25
0
grep-exit=1
#26
exit=0
#27
0
9
1
#28
       4
#28 diff lines:
-    // kind, place, precision (a select), day, month, year, one member checkbox.
-    expect(scans.flatMap((s) => s.fields)).toHaveLength(7);
+    // kind, place, precision (a select), day, month, year, one member checkbox, and PL2a's typed place name.
+    expect(scans.flatMap((s) => s.fields)).toHaveLength(8);
```

## Migration log (#7 to #12)

Script `/private/tmp/claude-501/s/588220107661/scratchpad/blocks.sh` is the spec blocks verbatim (Block D last line per A1). Result lines (node-pg-migrate SQL echo removed):
```
### #7
1
### MIGRATION 1786029579465_baseline-schema (UP) ###
### MIGRATION 1786078316923_account-valuations (UP) ###
### MIGRATION 1786082024168_properties (UP) ###
### MIGRATION 1786136794823_net-worth-snapshots (UP) ###
### MIGRATION 1786644696767_debt-service-categories (UP) ###
### MIGRATION 1786646344365_property-transaction-attribution (UP) ###
### MIGRATION 1787871600000_tenant-held-funds (UP) ###
### MIGRATION 1788271200000_category-control-mode (UP) ###
### MIGRATION 1788505200000_alert-sends (UP) ###
### MIGRATION 1789151608380_plaid-item-freshness (UP) ###
### MIGRATION 1789300800000_passkey-credentials-and-sessions (UP) ###
### MIGRATION 1789426361523_alert-sends-kind-digest (UP) ###
### MIGRATION 1789428747618_transaction-watchlist (UP) ###
### MIGRATION 1789666301798_session-kinds (UP) ###
### MIGRATION 1790015240141_agent-proposals (UP) ###
### MIGRATION 1790034784859_push-devices (UP) ###
### MIGRATION 1790046696178_device-handoff (UP) ###
### MIGRATION 1790120231666_note-decoupled-from-flag (UP) ###
### MIGRATION 1790174951530_web-push-subscriptions (UP) ###
### MIGRATION 1790298066461_merchant-rules (UP) ###
### MIGRATION 1790657124424_cash-counts (UP) ###
### MIGRATION 1790658267766_countable-accounts (UP) ###
### MIGRATION 1790829485919_sync-refresh-errors (UP) ###
### MIGRATION 1790853644977_institution-status (UP) ###
### MIGRATION 1791352847213_transaction-tombstones (UP) ###
### MIGRATION 1791360000000_plaid-enrichment (UP) ###
### MIGRATION 1791900000000_budget-unspent (UP) ###
### MIGRATION 1792000000000_overdraft-watch (UP) ###
### MIGRATION 1792100000000_overdraft-forecast (UP) ###
### MIGRATION 1792200000000_year-end-snapshots (UP) ###
### MIGRATION 1792300000000_second-user (UP) ###
### MIGRATION 1792400000000_gifts (UP) ###
### MIGRATION 1792500000000_transaction-receipts (UP) ###
### MIGRATION 1792600000000_receipt-captures (UP) ###
### MIGRATION 1792700000000_loyalty (UP) ###
### MIGRATION 1792800000000_loyalty_card_benefit (UP) ###
### MIGRATION 1792900000000_loyalty_earn_rules (UP) ###
### MIGRATION 1793000000000_loyalty_inbox (UP) ###
### MIGRATION 1793100000000_loyalty_inbox_read (UP) ###
### MIGRATION 1793200000000_loyalty_stays (UP) ###
### MIGRATION 1793300000000_loyalty_segments (UP) ###
### MIGRATION 1793400000000_loyalty_redemptions (UP) ###
### MIGRATION 1793500000000_loyalty_stay_charges (UP) ###
### MIGRATION 1793600000000_loyalty_transfers (UP) ###
### MIGRATION 1793700000000_loyalty_alerts (UP) ###
### MIGRATION 1793800000000_trips (UP) ###
### MIGRATION 1793900000000_trip_dismissals (UP) ###
### MIGRATION 1794000000000_trip_budget (UP) ###
### MIGRATION 1794100000000_places (UP) ###
### MIGRATION 1794200000000_place_plans (UP) ###
### MIGRATION 1794300000000_place_plan_names (UP) ###
Migrations complete!
exit=0
### #8
1
### #9 block A
seed=0
exit=1
exit=1
exit=1
exit=1
exit=1
exit=1
exit=1
exit=1
exit=1
edge1=0
edge2=0
edge3=1
rows=2
### #10 block B
catalog=0
catalogdup=1
free=0
freecase=1
freespace=1
other=0
month=0
parent=0
date=0
### #11 block C
down=0
up=0
2|0|1,2
members=3
catalogdup=1
### #12 block D (last line split per A1)
down=0
0
2
u
members=3
catalogdup=1
up=0
0
> - 1794300000000_place_plan_names
```

## Harness (#21)

`$PL2A_HARNESS` = `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/pl2a-harness.mjs` (derived from `apps/web/scripts/screenshots.mjs`:
CDP over Node's WebSocket, minted session in the scratch DB; `next start` over the #20 build on port 3198 with
`DATABASE_URL` = `b8_pl2a_throwaway`, `SCHEDULER_IN_PROCESS=false`, mailbox/model/Plaid variables blanked;
desktop 1440x900 browser look; phone 390x844 with touch, `display-mode: standalone` and `pointer: coarse`
emulated; seeds three `ZQPL2A` members, the JP visit and plans A to G by SQL from `current_date`; writes PNGs
to `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots`, never `docs/`; resets only place rows and its own session at the end).

PNGs (full size; shrink with `sips -Z 900` before viewing):
- 1440 px: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-places.png`
- 390 px: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-places.png`
- extra: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-form.png` (Add plan form in "Type a place" mode at 390 px)

Full harness output, verbatim:
```
ok desktop (a) /places 200 and scrollWidth <= innerWidth
ok desktop (a) /places?map=us 200 and scrollWidth <= innerWidth
ok desktop (a) /places?bucket=states 200 and scrollWidth <= innerWidth
ok desktop (a) /places?bucket=parks 200 and scrollWidth <= innerWidth
ok desktop (a) /places?who=200 200 and scrollWidth <= innerWidth
ok desktop (a) /places?who=201 200 and scrollWidth <= innerWidth
ok desktop (a) /places?map=nonsense&bucket=nonsense 200 and scrollWidth <= innerWidth
ok desktop (b) member 1 reads 1 of 195 countries
ok desktop (b) World [data-pin] is exactly JP member 1
ok desktop (b) visited outlines equal the no-plan count
ok desktop (c) World [data-plan-pin] exactly JP m2 (A+B once), JP m3, AU m3, FR m1
ok desktop (c) JP row: filled m1, hollow m2, hollow m3 in id order
ok desktop (c) JP row equally spaced, same row, no overlap
ok desktop (c) no state hollow pin on World
ok desktop (c) US [data-plan-pin] exactly CA m3, NY m1, NY m3
ok desktop (c) US planned-only regions keep data-fill-step 0
ok desktop (c) World planned-only regions keep data-fill-step 0
ok desktop (d) hollow pins hollow (browser glyphs)
ok desktop (e) Did you go? lists F then E
ok desktop (e) past rows have Yes and Remove
ok desktop (e) Upcoming lists G, A, B, D, C
ok desktop (e) data-plan-name on A, B, D, E, G only
ok desktop (e) dates formatted as PL2
ok desktop (f) who=m2 lists A and B
ok desktop (f) A shows two dots
ok desktop (f) who=m2 World hollow pin exactly JP m2
ok desktop (f) who=m3 lists C, D, E, G
ok desktop (f) who=m3 World hollow pins JP, AU
ok desktop (f) who=nonsense is Everyone
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-places.png
ok desktop (k) every [data-plan-place] scrollWidth <= clientWidth
ok desktop (k) France and Australia stay on one line
ok desktop (k) ten-word name line widths [439]
ok desktop (k) the ten-word name wraps only between words
ok desktop (h) Add plan opens the form
ok desktop (h) Type a place shows the name field
ok desktop (h) parent kind has no National park
ok desktop (h) submit disabled with a blank name
ok desktop (h) submit disabled with a whitespace name
ok desktop (h) choosing From the list resets the place
ok desktop (h) list mode hides the name field
ok desktop (h) choosing Type a place resets the place
ok desktop (h) submit enabled with Nara, Japan, a day and member 1
ok desktop (h) the row Nara, Japan appears
ok desktop (h) Nara sits at its date (after G, before A)
ok desktop (h) one Nara row stored
ok desktop (h) the duplicate sentence shows inline
ok desktop (h) the typed text is kept as typed
ok desktop (h) the duplicate stored nothing
ok desktop (h) <b>x</b> is shown as literal text
ok desktop (h) no b element in that row
ok desktop (k) the 60-character name was added
ok desktop (k) no sideways scroll with an unbroken 60-character name
ok desktop (k) every place element fits with the long name
ok desktop (i) Edit opens the form in the row
ok desktop (i) Edit opens typed with the stored name
ok desktop (i) the row becomes Japan
ok desktop (i) no data-plan-name after the switch
ok desktop (i) GET shows the plan with no name key
ok desktop (i) place_name is NULL
ok desktop (i) back to typed: data-plan-name returns
ok desktop (i) place_name is Nara again
ok desktop (i) A saved with member 2 only
ok desktop (i) the JP row pins for member 1 are unchanged
ok desktop (j) Remove shows a confirmation
ok desktop (j) nothing sent before confirming
ok desktop (j) D still stored before confirming
ok desktop (j) after confirming D is gone
ok desktop (j) the CA hollow pin is gone
ok desktop (g) after Yes, E is gone
ok desktop (g) GET /places has (state, NY) for members 1 and 3 with the SQL year
ok desktop (g) no visit for any name, nothing else
ok desktop (g) the states counts of members 1 and 3 each go up by one
ok desktop (g) NY hollow pins gone, filled NY pins for members 1 and 3
ok desktop (g) Yes on F (catalog): F is gone
ok desktop (g) F wrote the FR visit with the plan year
ok desktop (m) the empty sentence
ok desktop (m) no legend and no hollow pin
ok desktop (l) every request on the page's own origin (1346 seen)
ok desktop (l) no URL names tile, geocode or a typed name
FREEPLANS OK desktop
ok phone (a) /places 200 and scrollWidth <= innerWidth
ok phone (a) /places?map=us 200 and scrollWidth <= innerWidth
ok phone (a) /places?bucket=states 200 and scrollWidth <= innerWidth
ok phone (a) /places?bucket=parks 200 and scrollWidth <= innerWidth
ok phone (a) /places?who=203 200 and scrollWidth <= innerWidth
ok phone (a) /places?who=204 200 and scrollWidth <= innerWidth
ok phone (a) /places?map=nonsense&bucket=nonsense 200 and scrollWidth <= innerWidth
ok phone (b) member 1 reads 1 of 195 countries
ok phone (b) World [data-pin] is exactly JP member 1
ok phone (b) visited outlines equal the no-plan count
ok phone (c) World [data-plan-pin] exactly JP m2 (A+B once), JP m3, AU m3, FR m1
ok phone (c) JP row: filled m1, hollow m2, hollow m3 in id order
ok phone (c) JP row equally spaced, same row, no overlap
ok phone (c) no state hollow pin on World
ok phone (c) US [data-plan-pin] exactly CA m3, NY m1, NY m3
ok phone (c) US planned-only regions keep data-fill-step 0
ok phone (c) World planned-only regions keep data-fill-step 0
ok phone (d) hollow pins hollow (standalone dots)
ok phone (e) Did you go? lists F then E
ok phone (e) past rows have Yes and Remove
ok phone (e) Upcoming lists G, A, B, D, C
ok phone (e) data-plan-name on A, B, D, E, G only
ok phone (e) dates formatted as PL2
ok phone (f) who=m2 lists A and B
ok phone (f) A shows two dots
ok phone (f) who=m2 World hollow pin exactly JP m2
ok phone (f) who=m3 lists C, D, E, G
ok phone (f) who=m3 World hollow pins JP, AU
ok phone (f) who=nonsense is Everyone
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-places.png
ok phone (k) every [data-plan-place] scrollWidth <= clientWidth
ok phone (k) France and Australia stay on one line
ok phone (k) ten-word name line widths [195,181,56]
ok phone (k) the ten-word name wraps only between words
ok phone (h) Add plan opens the form
ok phone (h) Type a place shows the name field
ok phone (h) parent kind has no National park
ok phone (h) submit disabled with a blank name
ok phone (h) submit disabled with a whitespace name
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-form.png
ok phone (k) every field computes font-size >= 16px
ok phone (k) Yes, Remove, Edit, Add plan, mode switch and member checkboxes >= 44px tall
ok phone (h) choosing From the list resets the place
ok phone (h) list mode hides the name field
ok phone (h) choosing Type a place resets the place
ok phone (h) submit enabled with Nara, Japan, a day and member 1
ok phone (h) the row Nara, Japan appears
ok phone (h) Nara sits at its date (after G, before A)
ok phone (h) one Nara row stored
ok phone (h) the duplicate sentence shows inline
ok phone (h) the typed text is kept as typed
ok phone (h) the duplicate stored nothing
ok phone (h) <b>x</b> is shown as literal text
ok phone (h) no b element in that row
ok phone (k) the 60-character name was added
ok phone (k) no sideways scroll with an unbroken 60-character name
ok phone (k) every place element fits with the long name
ok phone (i) Edit opens the form in the row
ok phone (i) Edit opens typed with the stored name
ok phone (i) the row becomes Japan
ok phone (i) no data-plan-name after the switch
ok phone (i) GET shows the plan with no name key
ok phone (i) place_name is NULL
ok phone (i) back to typed: data-plan-name returns
ok phone (i) place_name is Nara again
ok phone (i) A saved with member 2 only
ok phone (i) the JP row pins for member 1 are unchanged
ok phone (j) Remove shows a confirmation
ok phone (j) nothing sent before confirming
ok phone (j) D still stored before confirming
ok phone (j) after confirming D is gone
ok phone (j) the CA hollow pin is gone
ok phone (g) after Yes, E is gone
ok phone (g) GET /places has (state, NY) for members 1 and 3 with the SQL year
ok phone (g) no visit for any name, nothing else
ok phone (g) the states counts of members 1 and 3 each go up by one
ok phone (g) NY hollow pins gone, filled NY pins for members 1 and 3
ok phone (g) Yes on F (catalog): F is gone
ok phone (g) F wrote the FR visit with the plan year
ok phone (m) the empty sentence
ok phone (m) no legend and no hollow pin
ok phone (l) every request on the page's own origin (611 seen)
ok phone (l) no URL names tile, geocode or a typed name
FREEPLANS OK phone
160 ok, 0 FAIL
exit=0
```

## Sample output over fabricated data (scratch DB, today 2026-12-24)

`loadPlans()` (the GET /places/plans body; I13 proves them equal) for the I6 seed, inserted in the order
catalog, Osaka, Kyoto, Éclair, Ａlpha, 😀 Fun:
```
{"today":"2026-12-24","plans":[{"id":1251,"kind":"country","code":"JP","date":"2027-08-31","memberIds":[281]},{"id":1253,"kind":"country","code":"JP","name":"Kyoto","date":"2027-08-31","memberIds":[281]},{"id":1252,"kind":"country","code":"JP","name":"Osaka","date":"2027-08-31","memberIds":[281]},{"id":1254,"kind":"country","code":"JP","name":"Éclair","date":"2027-08-31","memberIds":[281]},{"id":1255,"kind":"country","code":"JP","name":"Ａlpha","date":"2027-08-31","memberIds":[281]},{"id":1256,"kind":"country","code":"JP","name":"😀 Fun","date":"2027-08-31","memberIds":[281]}]}
```
I7 mark-visited answer (member 281 had JP with 2015, member 282 none; plan dated current_date - 400):
```
{"marked":true,"visits":[{"memberId":281,"kind":"country","code":"JP","year":2015},{"memberId":282,"kind":"country","code":"JP","year":2025}]}
```
JP pin row on the World geometry (member 1 visited JP; free-form Kyoto for 1, 2, 3 and Osaka for 2):
```
[{"memberId":1,"offset":-22},{"memberId":2,"offset":0,"planned":true},{"memberId":3,"offset":22,"planned":true}]
```

## Mutation log

Each in-tree mutation was applied to the real file, the named tests run, and the file restored from a copy
taken first (`same=True` is a byte comparison). Runner `/private/tmp/claude-501/s/588220107661/scratchpad/mut/mutate.py`:
```
M4: exit=1 failed=['PL2a-I7', 'PL2a-I8'] ['Tests  2 failed | 12 passed (14)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯']
M4: restored same=True
M7: exit=1 failed=['PL2a-U1', 'PL2a-U2', 'PL2a-U5', 'PL2a-U6'] ['Tests  4 failed | 2 passed (6)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯']
M7: restored same=True
M8: exit=1 failed=['PL2a-I5'] ['Tests  1 failed | 13 passed (14)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯']
M8: restored same=True
M10: exit=1 failed=['PL2a-I1', 'PL2a-I13', 'PL2a-I14', 'PL2a-I5', 'PL2a-I6'] ['Tests  5 failed | 9 passed (14)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯']
M10: restored same=True
M13: exit=1 failed=['PL2a-I5'] ['Tests  1 failed | 13 passed (14)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯']
M13: restored same=True
M14: exit=1 failed=['PL2a-UI1', 'PL2a-UI3', 'PL2a-UI5'] ['Tests  2 failed | 4 passed (6)', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯']
M14: restored same=True
```
(M14: the runner's name capture also listed UI1, which is noise from its regex; the summary is 2 failed, which
are UI3 and UI5.)

Contract mutations: `packages/contracts/**` is frozen and hook-protected, so each was applied to a fresh copy
of the package in `/private/tmp/claude-501/s/588220107661/scratchpad/mut/c/contracts`, run by the copied contract tests and by `plansFree.test.ts` with
`@b8/contracts` aliased to the copy. CONTROL (unmutated copy) first: contract 139 passed, integration 14 passed.
Runner `/private/tmp/claude-501/s/588220107661/scratchpad/mut/contract.py`:
```
M5a-trim: contract exit=1 failed=['counts the length after trimming and col', 'gives equal keys to case and spacing var', 'normalises "  Kyoto " to "Kyoto" 4ms', 'normalises " Big   Sur " to "Big Sur" 0m', 'normalises " Kyoto\u3000" to "Kyoto" 1ms', 'normalises "\xa0Kyoto\xa0" to "Kyoto" 0ms', 'parses to the NORMALISED name 0ms', 'refuses a typed place with blank name 0m', 'refuses ideographic space only 0ms', 'refuses no-break space only 0ms', 'refuses one space 0ms', 'refuses spaces only 0ms', 'refuses un-normalised name 0ms', 'self-check', 'throws RangeError for a name that is ref'] ['Tests  15 failed | 124 passed (139)'] | integration exit=1 failed=['PL2a-I2', 'PL2a-I3', 'PL2a-I4'] ['Tests  3 failed | 11 passed (14)']
M5b-nfc: contract exit=1 failed=['normalises "Café" to "Café" 4ms', 'parses to the NORMALISED name 0ms', 'refuses decomposed name 1ms'] ['Tests  3 failed | 136 passed (139)'] | integration exit=1 failed=['PL2a-I2'] ['Tests  1 failed | 13 passed (14)']
M5c-collapse: contract exit=1 failed=['counts the length after trimming and col', 'normalises " Big   Sur " to "Big Sur" 0m', 'normalises "Big   Sur" to "Big Sur" 4ms', 'normalises "Big\xa0\u3000Sur" to "Big Sur" 1ms', 'parses to the NORMALISED name 0ms', 'refuses doubled space 1ms', 'self-check'] ['Tests  7 failed | 132 passed (139)'] | integration exit=1 failed=['PL2a-I2'] ['Tests  1 failed | 13 passed (14)']
M6a-utf16: contract exit=1 failed=['a shuffled fixture of 8 plans yields the', 'names sort in code point order, not UTF-'] ['Tests  2 failed | 137 passed (139)'] | integration exit=1 failed=['PL2a-I6'] ['Tests  1 failed | 13 passed (14)']
M6b-locale: contract exit=1 failed=['a shuffled fixture of 8 plans yields the', 'names sort in code point order, not UTF-', 'reads no clock and uses no locale compar'] ['Tests  3 failed | 136 passed (139)'] | integration exit=1 failed=['PL2a-I6'] ['Tests  1 failed | 13 passed (14)']
M9-utf16len: contract exit=1 failed=['counts code points, not UTF-16 units', 'is idempotent on every accepted input 0m'] ['Tests  2 failed | 137 passed (139)'] | integration exit=1 failed=['PL2a-I3'] ['Tests  1 failed | 13 passed (14)']
M11-park: contract exit=1 failed=['refuses a name under a park, reporting t'] ['Tests  1 failed | 138 passed (139)'] | integration exit=1 failed=['PL2a-I3', 'PL2a-I5'] ['Tests  2 failed | 12 passed (14)']
real placePlans.ts unchanged: True
```

Migration mutations: applied to a copy of `migrations/` in `/private/tmp/claude-501/s/588220107661/scratchpad/mut/migs`, run against a separate DB
`b8_pl2a_mut` (dropped after each): block B, I4 alone, blocks C and D. Runner `/private/tmp/claude-501/s/588220107661/scratchpad/mut/migmut.sh`:
```
CONTROL up=0
CONTROL blockB: catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 
CONTROL I4:       Tests  1 passed | 13 skipped (14)
CONTROL blockC: down=0 up=0 2|0|1,2 catalogdup=1
CONTROL blockD: down=0 col=0 plans=2 contype=u catalogdup=1
M1 up=0
M1 blockB: catalog=0 catalogdup=1 free=1 freecase=1 freespace=1 other=1 
M1 I4:      × PL2a-I4: case and spacing variants are one plan; other names, dates, precisions, parents and catalog plans coexist; concurrent variants store one 13ms
M1 I4: ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
M1 I4:       Tests  1 failed | 13 skipped (14)
M1 blockC: down=0 up=0 2|0|1,2 catalogdup=1
M1 blockD: down=0 col=0 plans=2 contype=u catalogdup=1
M2 up=0
M2 blockB: catalog=0 catalogdup=1 free=0 freecase=0 freespace=0 other=0 
M2 I4:      × PL2a-I4: case and spacing variants are one plan; other names, dates, precisions, parents and catalog plans coexist; concurrent variants store one 11ms
M2 I4: ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
M2 I4:       Tests  1 failed | 13 skipped (14)
M2 blockC: down=0 up=0 2|0|1,2 catalogdup=1
M2 blockD: down=0 col=0 plans=2 contype=u catalogdup=1
M3 up=0
M3 blockB: catalog=0 catalogdup=0 free=0 freecase=1 freespace=1 other=0 
M3 I4:      × PL2a-I4: case and spacing variants are one plan; other names, dates, precisions, parents and catalog plans coexist; concurrent variants store one 13ms
M3 I4: ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
M3 I4:       Tests  1 failed | 13 skipped (14)
M3 blockC: down=0 up=0 2|0|1,2 catalogdup=0
M3 blockD: down=1 col=1 plans=4 contype= catalogdup=0
M12a up=0
M12a blockB: catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 
M12a I4:       Tests  1 passed | 13 skipped (14)
M12a blockC: down=0 up=0 2|0|1,2 catalogdup=1
M12a blockD: down=0 col=0 plans=3 contype=u catalogdup=1
M12b up=0
M12b blockB: catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 
M12b I4:       Tests  1 passed | 13 skipped (14)
M12b blockC: down=0 up=1 ERROR:  column "place_name" does not exist
LINE 1: select count(*) || '|' || count(place_name) || '|' || string...
                                        ^
HINT:  Perhaps you meant to reference the column "place_plans.place_code".
 catalogdup=0
ERROR:  column "place_name" of relation "place_plans" does not exist
LINE 1: ...s (place_kind,place_code,plan_date,plan_precision,place_name...
                                                             ^
M12b blockD: down=0 col=0 ERROR:  relation "place_plans" does not exist
LINE 1: select count(*) from place_plans
                             ^
plans= contype= catalogdup=1
```

| Mutation | Killed by |
|---|---|
| M1 key omits the name | #10 `free=1 other=1`; I4 |
| M2 key case-sensitive | #10 `freecase=0 freespace=0`; I4 |
| M3 NULL names distinct | #10 `catalogdup=0`; #11 `catalogdup=0`; #12 `down=1`; I4 |
| M4 visit kind/code from the name | I7, I8 |
| M5 normalisation omits trim / NFC / collapse | C1 and C2 cases (15 / 3 / 7 failed); I2 (all three), I3 and I4 (trim) |
| M6 comparator UTF-16 / localeCompare | C5 (and C9 for localeCompare); I6 |
| M7 hollowPins keyed by name | U1, U2, U5, U6 |
| M8 PUT to catalog keeps the name | I5 |
| M9 length counts UTF-16 units | C1 (code points, idempotence); I3 |
| M10 catalog plan gains `name: null` | I1, I5, I6, I13, I14 |
| M11 schema accepts a name under a park | C2; I3, I5 |
| M12 Down leaves free-form rows / omits the key | #12 `plans=3` (M12a); #11 `up=1` and #12 `contype=` empty (M12b) |
| M13 own case-only rename refused | I5 |
| M14 name rendered as HTML | UI3, UI5 |

Real files after the runs: `migrations/1794300000000_place_plan_names.sql` sha1 `8eaa28258d9e5b87ed7046613d83029c9cdefd81`,
`packages/contracts/placePlans.ts` sha1 `5ab45d09b4ff3792be046f178c95455118d5bf7` (contract runner prints
`real placePlans.ts unchanged: True`); in-tree runner restores print `same=True`.

## Deviations

- **D1 (#15 count).** 166 files / 1942 tests against the G1 baseline of 164 / 1930: +2 files, +12 tests, not +3
  files. The third new test file, `packages/contracts/placePlansFree.test.ts`, was written at G1 and is already
  in that baseline. The two new unit files here have 6 tests each.
- **D2 (#12).** Last line run as two `$P -c` calls per G1 A1.
- **D3.** A new component `PlacePlanPlace.tsx` holds the place fields so the form stays near the component size
  rule; it matches the `components/PlacePlan[A-Za-z]*.tsx` scope of #22 and the PL2 field scan picks it up.
- **D4.** `page.tsx`, `PlacePlans.tsx` and the logic of `planPins.ts` are unchanged: a free-form plan's (kind, code)
  is its parent, so listing, grouping, `who`, pins and dedupe already behave per Q6 and Q12.
- **D5.** Submit is disabled only on a blank name (whitespace only, Unicode White_Space); a too-long or
  invisible-character name reaches the route and shows its sentence inline, per Q11 "the route and the contract decide".
- **D6 (UI6).** The PL2 reference hash `abd000da…cb80a` was taken by rendering `PlacePlans` with the PL2-UI fixture
  on the tree before any PL2a application edit (components as at `b1e1b22`).

## G2 return F1 — harness capture fixed (evidence only, no app change)

**Finding.** The first #21 PNGs did not show the feature. `desktop-places.png` was blank below the viewport.
`phone-places.png` and `phone-form.png` stopped at the viewport.

**Cause: the capture, not the layout.**
- Chrome paints only near the viewport, so a `captureBeyondViewport` clip below it comes back blank. The
  1440 px page really is about 8.5k px tall: it holds the whole countries list.
- On the phone the app scrolls an inner container, not the document. So `document.scrollHeight` was 844 and
  only the viewport was captured.

**Fix, in `$PL2A_HARNESS` only.** Before each capture the harness grows the emulated viewport until no element
scrolls. It measures the document and every overflow container, scrolls each one to the top, and makes two
passes because growing can reflow. It then clips either the whole page or one element, and puts the viewport
back.
- New element shots: `[data-plans]` at both widths, and `[data-plan-form="new"]` on the phone. The form shot is
  taken in "Type a place" mode with name Nara, parent Country / Japan, an exact day and member 1, just before
  submit.
- The DOM assertions are unchanged: still `160 ok`.

The phone page painted at 38716 px. That is the full 390 px page, mostly the countries list, which PL2a does
not touch. I did not investigate it further.

The rerun follows. Build, code and DB are unchanged since #20.

`node "$PL2A_HARNESS"; echo "exit=$?"`, result lines verbatim:
```
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-places.png (painted height 8584)
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-planned.png (element [data-plans], painted height 8584)
FREEPLANS OK desktop
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-places.png (painted height 38716)
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-planned.png (element [data-plans], painted height 38716)
  shot /private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-form.png (element [data-plan-form="new"], painted height 39389)
FREEPLANS OK phone
160 ok, 0 FAIL
exit=0
```
`git status --porcelain docs/` 0 lines.

PNGs (full size, shrink with `sips -Z 900`):
- (a) 1440, the Planned section: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-planned.png` (976x447). It shows the two "Did you
  go?" rows (France, Springfield, New York), the typed rows (Kyoto, Japan; Osaka, Japan; Big Sur, California;
  the ten-word name, Australia) and the catalog row Japan.
- (b) 390, the Planned section: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-planned.png` (374x801). The ten-word name wraps
  between words over three lines.
- (c) 390, the open Add plan form in "Type a place" mode: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-form.png` (340x677). It
  shows the name field, the In/Country selects, When, Day and the member checkboxes.
- Whole pages, now painted: `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/desktop-places.png` (1440x8584) and
  `/private/tmp/claude-501/s/588220107661/scratchpad/pl2a-harness/shots/phone-places.png` (390x38716).
