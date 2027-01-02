# TR1av-place-visit-range — implementer evidence

## T6 — baseline of the item page markup, measured BEFORE any application edit

Measured on 2027-01-01 with the contract surface of G1 in place (frozen, `shasum -a 256 -c G1.sha256` all OK) and every
application file unchanged from HEAD.

```
$ git rev-parse HEAD
03adb598e461154247397034621f9d3553d6ab7d
```

Method: a throwaway vitest file (deleted right after, never committed) copied the `NO_DATES` and `DATED` fixtures of
`apps/web/lib/travel/placeDateUi.test.ts` (TR1U-U1 / TR1U-U2) verbatim, rendered each with
`renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: '2030-06-15' }))`, and wrote the
SHA-256 of the raw markup and of its `<ul data-item-places>` region:

```
T6_FULL          851aa50091140d2c1c7aad6b6c895c628060c13206f14215e6674fa998a037a3 len=22492   (NO_DATES, whole header)
T6_PLACES        4c192bc2c4fd558d737b957ee8c74dae95afe5524f2a2f50c7da98ace09bd1ff len=16715   (NO_DATES, Places list)
T6_DATED_FULL    8e22535fc1eb94558a3f67d163116d466411142c324b0a883b53ae0688f8a2bf len=19414   (DATED single days, whole header)
T6_DATED_PLACES  49c7536ac2b9fc11a7e737d5a027041f5e3c85752b78bcb7c00c4ad141076ae1 len=13637   (DATED single days, Places list)
```

The existing TR1U-U1 hash test (which normalises the cover, eye and town-label changes of later tasks before hashing) was
green on the same tree. TR1AV-U1 pins all four raw hashes above.

After the change: TR1AV-U1 (`apps/web/lib/travel/placeRangeUi.test.ts`) asserts all four raw hashes and passes (acceptance
#7), so the item page for an item with no end is byte-identical to the T6 baseline, whole header and Places list, for both
the no-date and the single-day fixture. The same fixtures with `visitedUntil: null` on every entry also hash to the same
values.

## Contract surface

`shasum -a 256 -c plan/tasks/TR1av-place-visit-range/G1.sha256` was OK for all five frozen files before and after the work.
No frozen file was edited. No contract flaw was found.

## Acceptance commands (run 2027-01-01, repo root, `U=postgresql://localhost/b8_tr1av_throwaway`)

Outputs are verbatim. For the vitest commands the per-test lines are omitted and the summary lines are quoted as printed.

### #1 `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` — PASS
```
exit=0
```

### #2 contracts tsc, non-test errors — PASS
```
       0
```

### #3 `npm run lint; echo "exit=$?"` — PASS
```
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```
The five warnings are all pre-existing, in files this task does not touch (`app/login/page.tsx`, `lib/domain/digest.ts` x2,
`public/sw.js`, `scripts/seed-demo.mjs`).

### #4 `(cd apps/web && npx vitest run ../../packages/contracts/tripPlaceRanges.test.ts); echo "exit=$?"` — PASS
```
 Test Files  1 passed (1)
      Tests  148 passed (148)
exit=0
```
Truth table 1 has all 29 rows as separate `it.each` cases, truth table 2 all 12 rows; every spec property is its own case.

### #5 `grep -c "TR1AV-C" packages/contracts/tripPlaceRanges.test.ts` — PASS (at least 9)
```
10
```

### #6 existing contract tests — PASS
```
 Test Files  6 passed (6)
      Tests  671 passed (671)
exit=0
```
No existing contract test needed an edit.

### #7 `(cd apps/web && npx vitest run lib/travel/placeRangeUi.test.ts); echo "exit=$?"` — PASS
```
 Test Files  1 passed (1)
      Tests  53 passed (53)
exit=0
```

### #8 existing UI and domain tests — PASS
```
 Test Files  16 passed (16)
      Tests  432 passed (432)
exit=0
```
Edits are listed under "Existing tests edited" below.

### #9 Block A (commands verbatim from the spec) — PASS
```
0
2|1|0
date|YES|none
0 1 1 1 1 0 0 
3
0
5|4
1
3
```
Exactly the nine expected lines.

### #10 recreate the throwaway DB, migrate, run `placeRanges.test.ts` — PASS
```
 Test Files  1 passed (1)
      Tests  47 passed (47)
exit=0
```

### #11 TR1AV-I17 under `TZ=Pacific/Kiritimati` and `TZ=America/Adak` — PASS
```
 Test Files  1 passed (1)
      Tests  1 passed | 46 skipped (47)
exit=0
 Test Files  1 passed (1)
      Tests  1 passed | 46 skipped (47)
exit=0
```

### #12 `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips app/api/v1/travel); echo "exit=$?"` — exit=1, only the recorded pre-existing group fails
```
 Test Files  2 failed | 20 passed (22)
      Tests  54 failed | 508 passed (562)
exit=1
```
The 54 failures are all in `app/api/v1/travel/travelPage.test.ts` (32) and `app/api/v1/travel/travelYear.test.ts` (22),
and every one of them fails with the same error, `` `cookies` was called outside a request scope `` (51 thrown as
`Error: ...`, the rest as an assertion on that message). That is hold H-TR1ae-a (the page suites have no `next/headers`
stub since TR1x/TR1ab), which CONTINUITY records as exactly 54 failing tests on HEAD; it also covers the TB-P3, TB-P7 and
TB-P10 holds named in the spec. I did not re-measure HEAD myself in a second tree. No other file fails:
`trips/placeDates.test.ts` (TR1u) and the other 19 files pass. The full list of failing test names, verbatim from the run:
```
app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > lists only the upcoming rows on the default tab, in the API order
app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > lists the past rows by start, then the undated rows last, newest id first
app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > draws exactly one Date unknown heading, after every dated row
app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > says Date unknown nowhere on Upcoming
app/api/v1/travel/travelPage.test.ts > TB-P2: the links > links every row to /travel/<id> and nothing to /trips or /places
app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a pending past-dated item on Upcoming with its answers, not on Past
app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a went item with a future period on Past, with no flag
app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > moves the item to Past and its pin from hollow to filled after the Yes body
app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > removes a pending item and its pins with Remove
app/api/v1/travel/travelPage.test.ts > TB-P4: who > lists every item for Everyone, the memberless one included
app/api/v1/travel/travelPage.test.ts > TB-P4: who > lists only Cy's item under who=Cy, focuses the map and marks the chip
app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=999999 as Everyone
app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=CYx as Everyone
app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=1 as Everyone
app/api/v1/travel/travelPage.test.ts > TB-P5: the roll-up > counts the dated items starting in the year, never the undated one, whatever the who
app/api/v1/travel/travelPage.test.ts > TB-P5: the roll-up > changes the figure with the year
app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws Budget, Actual and the headline from the store's strings, and a gift-held charge changes neither for the recipient
app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws no money block for an item with only places (no zero, no dash)
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws one filled pin per visited fact on the world map, the typed place at its parent
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws a hollow pin only for a planned fact with no visited fact of the same member and place
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > fills Japan for the two members who visited it and draws Texas on the US map
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > shows the answer's counts on the chips as literal text
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > lists the three-place, three-member item once
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > adds a place and a member, then removes the member, then clears and restores the date
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > ticks We already went on a future item: Past, and the pin from hollow to filled
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > creates an undated item with a place from the Add body, listed under Date unknown
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > deletes an item: its row, its pins and its chip counts go
app/api/v1/travel/travelPage.test.ts > TB-P11: the pin colour > offers a colour another member holds as a disabled option, and the colour PATCH shows after a re-render
app/api/v1/travel/travelPage.test.ts > TB-P12: scale and no cap > renders 130 past items, none dropped
app/api/v1/travel/travelPage.test.ts > TB-P13: the fare line (TV1c: the fare block of an upcoming item, keyed by the item) > draws the home airports control on /travel when the settings load, and omits it when they throw
app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > says one red sentence for a failed map and still lists the items
app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > redirects the four legacy tab values to /travel/miles and keeps the others
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > has no roll-up and no rollup() call with no year
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > draws and loads the roll-up of a chosen year, once
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and B in 2087, in the unfiltered order, and never C, D or E
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and C in 2086, and D alone in 2088
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > never lists the undated E on Upcoming (A0: an undated item is Past)
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > lists a pending past-dated item on Upcoming in its own year only
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > lists every dated row, then one Date unknown heading over the undated, under All years
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > shows no Date unknown heading and no undated row under a year
app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
app/api/v1/travel/travelYear.test.ts > TY-P5: the map ignores the year > draws byte-identical outlines and pins whatever the year
app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > ANDs the two filters
app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > shows the memberless E only for Everyone with All years (on Past)
app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the red sentence, no empty sentence and no select when the list fails
app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > draws no roll-up and no error when the roll-up fails, and still lists
```

### #13 `(cd apps/web && npx vitest run); echo "exit=$?"` — PASS
```
 Test Files  232 passed (232)
      Tests  4939 passed (4939)
exit=0
```
Against the baseline: the TR1at commit recorded a hook suite of 4738 tests; the two new unit files add 148 + 53 = 201, and
4738 + 201 = 4939. Both new unit files are among the 232. `yearEndMoves.test.ts` passed on this run (it is known to fail on
the 1st of a month; it did not here). No flake or source-scan timeout occurred.

### #14 exactly one new migration, no committed migration edited — PASS
```
1
       1
exit=0
```

### #15 schema and migration greps — PASS
```
7
db/schema.sql:1
migrations/1796000000000_trip_place_visited_until.sql:3
db/schema.sql:1
migrations/1796000000000_trip_place_visited_until.sql:4
```

### #16 no other surface names the field — PASS
```
       0
       0
```

### #17 untouched files and no route file — PASS
```
exit=0
       0
```

### #18 no package or lockfile change — PASS
```
       0
```

### #19 `git status --porcelain | grep -v "^??" | awk '{print $2}' | grep -E "\.(ts|tsx|sql|md|mjs)$" | xargs grep -nE "[$][0-9]" | wc -l` — FAILS AS WRITTEN (208, expected 0); acceptance conflict, not a money figure
```
     208
```
The command greps every line of every MODIFIED tracked file for `$` followed by a digit, so it counts SQL positional
parameters (`$1`, `$2`, ...) in `tripsStore.ts`, the integration tests and `db/schema.sql`, all of which were there before
this task. The same grep over the HEAD versions of the same files gives the same total:
```
HEAD total for the same files: 208
```
The added lines of the whole diff that match `[$][0-9]` are five SQL placeholders, each a rewrite of an existing INSERT or
SELECT line that gained the `visited_until` column:
```
+       FROM trip_places WHERE trip_id = $1 AND visited_on IS NOT NULL`, [tripId])).rows;
+     SELECT $1, x.kind, x.code, x.name, x.visited_on::date, x.visited_until::date
+       FROM jsonb_to_recordset($2::jsonb) AS x(kind text, code text, name text, visited_on text, visited_until text)`,
+     SELECT $1, 'city', x.code, x.name, x.parent_kind, x.lat, x.lon, x.source, x.key, x.visited_on::date, x.visited_until::date, x.on_list
+       FROM jsonb_to_recordset($2::jsonb) AS x(code text, name text, parent_kind text, lat double precision, lon double precision, source text, key text, visited_on text, visited_until text, on_list boolean)`,
```
The three new test files and the new migration contain no money-looking figure (`tripPlaceRanges.test.ts` 0,
`placeRangeUi.test.ts` 0, the migration 0; `placeRanges.test.ts` has 16 matches, all SQL placeholders). Proposed amendment
in the report to the orchestrator.

### #20 no wall clock in the new tests — PASS
```
       0
```

### #21 EN DASH in the contract test — PASS (at least 8)
```
27
```

### #22 `npm run build; echo "exit=$?"` — PASS
```
▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
...
ƒ Proxy (Middleware)
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```
(Rerun after the last component edit; the only other output is Node's `ExperimentalWarning` lines about the Web Crypto API.)

## Existing tests edited (each with its reason)

Named in the spec's "Existing tests that change":
- `apps/web/lib/domain/travelItems.test.ts`: the `itemPlacesOf` expectation gains `visitedUntil: null` on its five
  entries, and the catalog place key list gains `'visitedUntil'`. Order assertions unchanged.
- `apps/web/lib/travel/inlineEdit.test.ts`: eight tests (sections 8 to 11) whose expected whole-list bodies gain
  `visitedUntil: null` on every entry (R8). Inputs unchanged.
- `apps/web/lib/travel/placeDateUi.test.ts`: TR1U-U5 (two tests) and TR1U-U6 (d): expected whole-list bodies gain
  `visitedUntil: null` (R9). Inputs unchanged. The TR1U-U1 hash test is unedited and green.
- `apps/web/lib/travel/travelPage.test.ts`: TB-U7 "places go as a whole list only when changed": the expected body gains
  `visitedUntil: null` on both entries (R9).
- `apps/web/lib/travel/tripItemFormMarkup.test.ts`: NO hash was re-pinned. A helper `withoutRangeControls(html, n)`
  cuts the new "+ to" buttons out of the three Edit renders (exactly two per render, asserted: France and Zqtown are the
  dated chips) before hashing, so the same pinned constants prove the rest of the form is byte-identical. The region
  hashed contains the form's place-date chips, which is the spec's condition for touching it.
- `apps/web/lib/travel/routeMapUi.test.ts`: RU-6 pins the exact key sets of `TripCitySchema` and `TripItemPlaceSchema`;
  both gain `'visitedUntil'` (the G1 contract change). Its no-coordinate check is unchanged. Route stop expectations were
  NOT edited: a stop carries `visitedUntil` only when it has a range, so every existing stop object and the TRF-S14 hash
  are unchanged.
- `apps/web/app/api/v1/trips/placeDates.test.ts` (TR1u, integration): five assertions that pin a whole place or city
  object gain `visitedUntil: null` (TR1U-I1 x2, TR1U-I2, TR1U-I7, TR1U-I9). Reason: R3 requires every server body to carry
  the key. TR1U-I19's source scan is unedited and green (the store keeps calling `tripPlaceDateProblem(` for a single day,
  which the contract pins as identical to `tripPlaceRangeProblem` with no end).

NOT named in the spec (proposed amendment A1; the edits are the same one-key addition, forced by R3):
- `apps/web/app/api/v1/trips/antarctica.test.ts` (8 lines), `cityList.test.ts` (1), `territories.test.ts` (10),
  `travelCities.test.ts` (4), `travelItems.test.ts` (4), `apps/web/app/api/v1/travel/travelRetire.test.ts` (2),
  `apps/web/app/api/v1/travel/travelPage.test.ts` (1, TB-P10's expected Edit body). Each edit adds `visitedUntil: null`
  after `visitedOn` in a `toEqual` expectation of a whole place, city or Edit body; nothing else changed. Without them 29
  tests in acceptance #12's directories fail on the new key alone. TR1u edited the same files for `visitedOn`
  (`bd8d36c`).

Hashes re-pinned: none.

## Sample bodies over fabricated data (from `placeRanges.test.ts` with `TR1AV_EVIDENCE` set)

The bundled-list city the fixtures use is picked by its parent (France) and is shown here as `<listed FR city>`.

`GET /api/v1/trips/<id>` (TR1AV-I18 sample; validated by `TripDetailSchema` in the test), places and cities:
```
{"id": 1046, "name": "ZQTR1AV I18 sample", "precision": "year", "start": "2026", "end": "2027", "periodLabel": "2026 – 2027",
 "places": [{"kind": "country", "code": "DE", "visitedOn": "2026-05-05", "visitedUntil": null},
            {"kind": "country", "code": "FR", "visitedOn": "2026-03-14", "visitedUntil": "2026-03-18"},
            {"kind": "country", "code": "IT", "visitedOn": null, "visitedUntil": null},
            {"kind": "country", "code": "JP", "visitedOn": "2026-03-28", "visitedUntil": "2026-04-02"},
            {"kind": "state", "code": "CA", "visitedOn": "2026-12-30", "visitedUntil": "2027-01-03"}],
 "cities": [{"name": "<listed FR city>", "parentKind": "country", "code": "FR", "source": "list", "visitedOn": "2026-03-15", "visitedUntil": "2026-03-16", "onList": true}]}
```
`GET /api/v1/travel/map` facts of that item (validated by `TravelMapResponseSchema`; "planned" because the 2026–2027
period has not ended on the database day):
```
country:DE 5 May 2026 | country:FR 14–18 Mar 2026 | country:IT 2026 – 2027 | country:JP 28 Mar – 2 Apr 2026 |
state:CA 30 Dec 2026 – 3 Jan 2027 | city <listed FR city> 15–16 Mar 2026
```

R5 before/after, month period 2026-02..2026-05 moved to 2026-03..2026-04 (TR1AV-I11), rows as `start|end`:
```
before:  FR 2026-03-10|2026-03-20   DE 2026-04-25|2026-05-05   IT 2026-02-25|2026-03-05   ES 2026-03-01|2026-04-30
         PT 2026-05-10|             city <listed FR city> 2026-03-15|2026-03-16   city Zqtown (CA) 2026-04-29|2026-05-02
PATCH:   {"precision": "month", "start": "2026-03", "end": "2026-04"}
after:   FR 2026-03-10|2026-03-20 (kept)      DE null|null (end outside: cleared whole)   IT null|null (start outside)
         ES 2026-03-01|2026-04-30 (first and last day: kept)   PT null|null (single day outside)
         city <listed FR city> 2026-03-15|2026-03-16 (kept)    city Zqtown null|null (cleared whole)
```
The test also asserts every other column of every row, the members, and another item's range are unchanged.

Made undated (TR1AV-I12; database day 2027-01-01):
```
before:  FR 2026-12-22|2026-12-30   DE 2026-12-30|2027-01-01   IT 2026-12-30|2027-01-04   city <listed FR city> 2027-01-01|2027-01-04
PATCH:   {"precision": null, "start": null, "end": null}
after:   FR kept   DE kept (ends today)   IT null|null (ends after today)   city null|null (ends after today)
```

Refusal messages of R4, verbatim (none names a place or a date):
```
places.0.visitedOn: must be inside the trip period
places.0.visitedUntil: must be inside the trip period
cities.0.visitedUntil: must be inside the trip period
places: a visit range must be inside the trip period.
cities: a visit range must be inside the trip period.
places: a visit range must not be after today.
places.0.visitedUntil: the end may not be before the start
places: a visit range is refused: the end may not be before the start.
cities: a visit range is refused: the end may not be before the start.
places.0.visitedUntil: an end day needs a start day
places: a visit range is refused: an end day needs a start day.
places.1.visitedUntil: must be inside the trip period
```
(The `places.N.…` lines come from the contract's same-body check; the `places: …` lines from the store.)

Route stop list with a range and a flight dated inside it (TR1AV-U7): the city `Zqlyon` 2087-06-02 to 2087-06-09 and a
flight CDG to FCO on 2087-06-05 give the stops `Iceland, Zqlyon, CDG, FCO`: one `Zqlyon` stop, at its start, with
`visitedOn: '2087-06-02'`, `visitedUntil: '2087-06-09'`, `dateLabel: '2–9 Jun 2087'`.

## Headless probe (desktop 1440 and phone 390)

Fabricated database `b8_tr1av_probe` (created, migrated, dropped after), `next start` on the built tree, Chrome headless
over CDP, phone with touch and `pointer: coarse`. The item: year 2026–2027, France 14–18 Mar 2026, Japan 28 Mar – 2 Apr
2026, California 30 Dec 2026 – 3 Jan 2027, Germany 5 May 2026, Italy undated, and a typed place
`Zqville-upon-the-Exceedingly-Long-Riverside-Meadows` in the United Kingdom 29 Dec 2026 – 3 Jan 2027. Verbatim log lines:
    trip id: 1
    desktop item page places: ["🇫🇷 France New 14–18 Mar 2026","🇯🇵 Japan New 28 Mar – 2 Apr 2026","🇩🇪 Germany New 5 May 2026","🇬🇧 Zqville-upon-the-Exceedingly-Long-Riverside-Meadows, United Kingdom New country 29 Dec 2026 – 3 Jan 2027","California New 30 Dec 2026 – 3 Jan 2027","🇮🇹 Italy New"]
    desktop item page scrollWidth: 1440
    desktop open France: clicked
    desktop inline fields: [{"label":"Visit date, France","value":"2026-03-14","min":"2026-01-01","max":"2027-12-31","fontSize":"14px","height":26},{"label":"Visit end date, France","value":"2026-03-18","min":"2026-03-14","max":"2027-12-31","fontSize":"14px","height":26}]
    desktop inline scrollWidth (France editor open): 1440
    desktop open Germany (single day): clicked
    desktop + to offered: {"label":"Add end date, Germany"}
    desktop after + to: [{"label":"Visit date, Germany","value":"2026-05-05","min":"2026-01-01","max":"2027-12-31","focused":false,"fontSize":"14px"},{"label":"Visit end date, Germany","value":"","min":"2026-05-05","max":"2027-12-31","focused":true,"fontSize":"14px"}]
    desktop /travel scrollWidth: 1440
    desktop pin tip country-FR: country-FR | 🇫🇷France ZQTR Ann · Visited 14–18 Mar 2026 ZQTR Bob · Visited 14–18 Mar 2026
    desktop pin tip country-JP: country-JP | 🇯🇵Japan ZQTR Ann · Visited 28 Mar – 2 Apr 2026 ZQTR Bob · Visited 28 Mar – 2 Apr 2026
    desktop outline tip DE: outline-DE | 🇩🇪Germany ZQTR Ann · Visited 5 May 2026 ZQTR Bob · Visited 5 May 2026
    desktop + to before start: 0
    desktop date field: {"min":"","max":""}
    desktop date field after period: {"min":"2026-03-01","max":"2026-03-31"}
    desktop + to after start: ["Add end date, France"]
    desktop form range fields: [{"label":"Visit date, France (optional)","value":"2026-03-28","min":"2026-03-01","max":"2026-03-31","fontSize":"14px","height":26},{"label":"Visit end date, France","value":"2026-03-31","min":"2026-03-28","max":"2026-03-31","fontSize":"14px","height":26}]
    desktop form scrollWidth: 1440
    desktop after period moved to Feb: [{"label":"Visit date, France (optional)","value":""}]
    desktop after period back to Mar: [{"label":"Visit date, France (optional)","value":"2026-03-28"},{"label":"Visit end date, France","value":"2026-03-31"}]
    phone item page places: ["🇫🇷 France New 14–18 Mar 2026","🇯🇵 Japan New 28 Mar – 2 Apr 2026","🇩🇪 Germany New 5 May 2026","🇬🇧 Zqville-upon-the-Exceedingly-Long-Riverside-Meadows, United Kingdom New country 29 Dec 2026 – 3 Jan 2027","California New 30 Dec 2026 – 3 Jan 2027","🇮🇹 Italy New"]
    phone item page scrollWidth: 390
    phone open France: clicked
    phone inline fields: [{"label":"Visit date, France","value":"2026-03-14","min":"2026-01-01","max":"2027-12-31","fontSize":"16px","height":44},{"label":"Visit end date, France","value":"2026-03-18","min":"2026-03-14","max":"2027-12-31","fontSize":"16px","height":44}]
    phone inline scrollWidth (France editor open): 390
    phone open Germany (single day): clicked
    phone + to offered: {"label":"Add end date, Germany"}
    phone after + to: [{"label":"Visit date, Germany","value":"2026-05-05","min":"2026-01-01","max":"2027-12-31","focused":false,"fontSize":"16px"},{"label":"Visit end date, Germany","value":"","min":"2026-05-05","max":"2027-12-31","focused":true,"fontSize":"16px"}]
    phone /travel scrollWidth: 390
    phone + to before start: 0
    phone date field: {"min":"","max":""}
    phone date field after period: {"min":"2026-03-01","max":"2026-03-31"}
    phone + to after start: ["Add end date, France"]
    phone form range fields: [{"label":"Visit date, France (optional)","value":"2026-03-28","min":"2026-03-01","max":"2026-03-31","fontSize":"16px","height":44},{"label":"Visit end date, France","value":"2026-03-31","min":"2026-03-28","max":"2026-03-31","fontSize":"16px","height":44}]
    phone form scrollWidth: 390
    phone after period moved to Feb: [{"label":"Visit date, France (optional)","value":""}]
    phone after period back to Mar: [{"label":"Visit date, France (optional)","value":"2026-03-28"},{"label":"Visit end date, France","value":"2026-03-31"}]

What the probe shows:
- The Places list reads the three D3 shapes and the single day as specified, ordered by start; Italy has no date span.
- `document.documentElement.scrollWidth` is 390 at 390 px on `/travel/[id]` (closed, and with France's range editor open),
  on `/travel`, and with the Add form open holding a range; 1440 at desktop.
- Inline editor on France (a stored range): start `min 2026-01-01 max 2027-12-31`, end `min 2026-03-14` (the start) and
  `max 2027-12-31`; 16px and 44 px tall at 390, 14px from `sm` up. On Germany (single day) "+ to" is offered as
  `Add end date, Germany`; pressing it shows `Visit end date, Germany` with `min 2026-05-05`, focused.
- Add form: no "+ to" while the start is blank (0 controls); after a month period (March 2026) and a start, "+ to" appears;
  the end field has `min` = the start and `max 2026-03-31`; 16px / 44 px at 390. Moving the month to February blanks the
  range whole (start empty, so the end field and "+ to" are gone); back to March both values return.
- Pin tips for ranged places print `Visited 14–18 Mar 2026` and `Visited 28 Mar – 2 Apr 2026`. The outline tip the probe
  managed to hover is Germany's (a single day, `Visited 5 May 2026`); the range form of outline tips is covered by
  TR1AV-U8 (`outline-FR` reads `Visited 14–18 Mar 2026`, `outline-IT` reads `Visited 30 Dec 2001 – 3 Jan 2002`).
- Screenshot (phone, France's editor open): `/private/tmp/claude-501/s/589928503006/scratchpad/probe/phone-item-inline.png`
  (shrunk copy `phone-item-inline-s2.png`); Add form: `phone-add-form.png` in the same folder.

Found and fixed by the probe: the first build put the open editor's start and end fields side by side inside the line's
non-shrinking controls column, so at 390 px the label was squeezed to one letter per line and the end field ran past the
card's edge (scrollWidth still reported 390 because the card clipped it). The editor group now stacks on a phone
(`flex-col`) and sits side by side from `sm` up; the second probe run above is after that fix.

Seen but not changed (outside this task's surface): on the long typed place the TR1ae "New country" chip wraps one letter
per line at 390 px beside the nowrap range label. The range label itself stays on one line and nothing overflows. This is
the same wrapping as TR1ae nit N1, made more visible by the longer label.

## Interpretations worth a reviewer's eye

- R9 "An Edit that only moves the period sends no list": true when the period cuts no range. When the form has already
  blanked a range on screen for the new period, the Edit sends the list with that entry as `visitedOn: null,
  visitedUntil: null`. That is TR1u's form behaviour (placeDateUi TR1U-U6 (d) pins it for single days) and gives the same
  stored result as the server's R5 step. TR1AV-U4 asserts both halves.
- The store judges a stated end against the RESULTING start (stated, or the stored one when `visitedOn` is absent) with
  `tripPlaceRangeProblem`; a stated start with no stated end is judged alone exactly as TR1u, so a kept end that a new
  period no longer admits is cleared by R5 rather than refused (control 13).
- The store keeps `tripPlaceDateProblem(` for the single-day branch of both the refusal and the clear, so TR1u's unedited
  source scan (TR1U-I19) stays green; the ranged branch calls `tripPlaceRangeProblem(` (TR1AV-I20). The contract pins the
  two as identical when there is no end.
- Route stops carry `visitedUntil` only when they have a range (absent otherwise), so no existing route expectation or
  hash changed.
- The inline editor's pure rules (`rangeDraftOf`, `withDraftStart`, `offersRangeEnd`, `rangeCommit`, `blurLeavesEditor`,
  `onceOnly`) live in `inlineEdit.ts` so TR1AV-U9 can test them without a DOM; the component's wiring is pinned by a
  source scan.

## Cycle 2 (G3 BLOCK B1, B2; nits N1, N2; N3 accepted unchanged)

### Fixes
- **B1** (`TripPlacesEdit.tsx` DateField): "+ to" now cancels its `pointerdown` and `mousedown` (`keepFocus`), so clicking it
  never moves focus off the start field, in any browser. The end field it reveals takes focus with `autoFocus`. The
  group's blur no longer reads `e.relatedTarget`, which Safari, iOS Safari and Firefox on macOS leave null for a click on
  a button. It now waits one tick and checks `document.activeElement` against the group (`onEditorBlur` in
  `inlineEdit.ts`). The commit reads the latest draft from a ref kept in step by `useLayoutEffect`, so a deferred commit
  never uses a stale render.
- **B2** (`TripItemForm.tsx`): each chip's date-and-remove span is now `flex min-w-0 max-w-full flex-wrap items-center
  gap-1`, and the chip date fields (start and RangeEnd's end) carry `max-w-full`. The re-probe also found the inline
  editor on a narrow desktop column: with two fields side by side the line's × ended about 19 px past the list's edge.
  The editor group now stacks at every width (`flex min-w-0 flex-col items-end gap-1`). This supersedes cycle 1's
  "side by side from `sm` up".
- **N1** (`withDraftStart`): a start moved onto or past the draft end drops the end, and "+ to" is offered again, as the
  Add form's `setPlaceDate` does.
- **N2**: "+ to" has its own key handler, and only Escape passes through it (`rangeToKey`). Enter and Space are the
  button's own activation and reveal the end field; they never commit.

### Tests added or changed in cycle 2
- `placeRangeUi.test.ts`: TR1AV-U9's wiring scan now pins the deferred `onEditorBlur` and the `latest.current` commit. A
  new block, TR1AV-U9b, has 7 tests:
  - A simulated Safari blur (null at blur time, focus inside a tick later) does not commit.
  - The same blur commits once focus really left.
  - A control test shows the old `relatedTarget` check would have committed, and that the component no longer reads
    `e.relatedTarget`.
  - "+ to" cancels `pointerdown` and `mousedown`.
  - Enter on "+ to" is not the editor's; only Escape is.
  - N1: a start on or past the end drops it.
  - B2: every Add-form chip has the wrapping span and `max-w-full` date fields.
  The old wiring fails the scans for `e.relatedTarget`, `keepFocus` and `rangeToKey`.
- `tripItemFormMarkup.test.ts`: `withoutRangeControls` also puts back the two B2 class strings (one span and one date
  field per chip, counted against the chips) before hashing, and now also covers `addWithPlaces`. No hash was re-pinned.

### Re-probe at 390 (touch, `pointer: coarse`) and 1440, with a bounding-box check (verbatim)
Add form with two open range chips, France and Bosnia & Herzegovina, plus the inline editor on France (a stored range)
and on Germany after "+ to":
    desktop item page scrollWidth: 1440
    desktop inline scrollWidth (France editor open): 1440
    desktop inline bbox (France editor open): [{"line":"🇫🇷\nFrance\nNew","listRight":824,"untilRight":750.7,"removeRight":774.7,"inside":true}]
    desktop inline bbox (Germany after + to): [{"line":"🇩🇪\nGermany\nNew","listRight":824,"untilRight":765.5,"removeRight":789.5,"inside":true}]
    desktop inline scrollWidth (Germany after + to): 1440
    desktop after + to: [{"label":"Visit date, Germany","value":"2026-05-05","min":"2026-01-01","max":"2027-12-31","focused":false,"fontSize":"14px"},{"label":"Visit end date, Germany","value":"","min":"2026-05-05","max":"2027-12-31","focused":true,"fontSize":"14px"}]
    desktop /travel scrollWidth: 1440
    desktop form bbox: [{"chip":"🇫🇷France\n×","chipRight":750.6,"untilRight":717.6,"removeRight":745.6,"inside":true},{"chip":"🇧🇦Bosnia & Herzegovina","chipRight":1237.5,"untilRight":1204.5,"removeRight":1232.5,"inside":true}]
    desktop form scrollWidth: 1440
    desktop after period moved to Feb: [{"label":"Visit date, France (optional)","value":""},{"label":"Visit date, Bosnia & Herzegovina (optional)","value":""}]
    desktop after period back to Mar: [{"label":"Visit date, France (optional)","value":"2026-03-28"},{"label":"Visit end date, France","value":"2026-03-31"},{"label":"Visit date, Bosnia & Herzegovina (optional)","value":"2026-03-10"},{"label":"Visit end date, Bosnia & Herzegovina","value":"2026-03-12"}]
    phone item page scrollWidth: 390
    phone inline scrollWidth (France editor open): 390
    phone inline bbox (France editor open): [{"line":"🇫🇷\nFrance\nNew","listRight":357,"untilRight":309,"removeRight":357,"inside":true}]
    phone inline bbox (Germany after + to): [{"line":"🇩🇪\nGermany\nNew","listRight":357,"untilRight":309,"removeRight":357,"inside":true}]
    phone inline scrollWidth (Germany after + to): 390
    phone after + to: [{"label":"Visit date, Germany","value":"2026-05-05","min":"2026-01-01","max":"2027-12-31","focused":false,"fontSize":"16px"},{"label":"Visit end date, Germany","value":"","min":"2026-05-05","max":"2027-12-31","focused":true,"fontSize":"16px"}]
    phone /travel scrollWidth: 390
    phone form bbox: [{"chip":"🇫🇷France\n×","chipRight":357,"untilRight":198,"removeRight":246,"inside":true},{"chip":"🇧🇦Bosnia & Herzegovina","chipRight":357,"untilRight":198,"removeRight":246,"inside":true}]
    phone form scrollWidth: 390
    phone after period moved to Feb: [{"label":"Visit date, France (optional)","value":""},{"label":"Visit date, Bosnia & Herzegovina (optional)","value":""}]
    phone after period back to Mar: [{"label":"Visit date, France (optional)","value":"2026-03-28"},{"label":"Visit end date, France","value":"2026-03-31"},{"label":"Visit date, Bosnia & Herzegovina (optional)","value":"2026-03-10"},{"label":"Visit end date, Bosnia & Herzegovina","value":"2026-03-12"}]
For every open range chip and editor line, the right edges of `[data-place-date-until]` and of the × are at or inside the
chip's (or the list's) right edge. `scrollWidth` is 390 on every phone page. Moving the month to February blanks both
ranges whole; moving it back restores both.
Screenshot of the Add form with two ranges at 390: `/private/tmp/claude-501/s/589928503006/scratchpad/probe/phone-add-form-range.png`
(shrunk copy `phone-add-form-range-s.png`).

### Re-run acceptance commands (verbatim summary lines)
#1:
```
exit=0
```
#3:
```
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```
#4:
```
 Test Files  1 passed (1)
      Tests  148 passed (148)
exit=0
```
#7:
```
 Test Files  1 passed (1)
      Tests  60 passed (60)
exit=0
```
#8:
```
 Test Files  16 passed (16)
      Tests  432 passed (432)
exit=0
```
#10:
```
 Test Files  1 passed (1)
      Tests  47 passed (47)
exit=0
```
#13:
```
 Test Files  232 passed (232)
      Tests  4946 passed (4946)
exit=0
```
#22:
```
ƒ Proxy (Middleware)
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
exit=0
```
#10 ran on a freshly dropped, recreated and migrated `b8_tr1av_throwaway`. #13: 4939 + 7 new TR1AV-U9b tests = 4946; the
suite is green, with no flake. The lint run that failed once on `latest.current = draft` during render (react-hooks refs
rule) was fixed with `useLayoutEffect`; the run above is after that fix. The build and the probe were re-run after it too.
