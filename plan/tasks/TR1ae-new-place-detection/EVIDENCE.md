# TR1ae evidence

## T8 baselines (measured on the untouched HEAD tree `17b266d`, 2026-12-31, before the first edit)

Working tree at measurement: only `plan/QUEUE.md` (modified) and this task folder (untracked); no source file changed.

### T8(a) unit suite: `(cd apps/web && npx vitest run 2>&1 | tail -n 6)`

```
 Test Files  210 passed (210)
      Tests  4312 passed (4312)
   Start at  17:54:06
   Duration  15.04s (tests 51%, import 36%, transform 11%, worker 1%)

    Isolate  210 workers spawned · ~147ms startup each (spawn + environment, per file)
             at least ~4.27s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

Baseline: **210 files, 4312 tests, all passed.**

### T8(b) integration baseline: `travelPage.test.ts` and `travelYear.test.ts` on `b8_tr1ae_throwaway` (freshly migrated)

Command: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1ae_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelPage.test.ts app/api/v1/travel/travelYear.test.ts)`

```
 Test Files  2 failed (2)
      Tests  54 failed | 20 passed (74)
exit=1
```

**54 failing tests, far more than the two known holds (H-PL4-a, H-TR1u-a).** 53 of them fail with the same error, and the 54th (the legacy-redirect test) asserts that no error is thrown and receives the same message:

```
Error: `cookies` was called outside a request scope. Read more: https://nextjs.org/docs/messages/next-dynamic-api-wrong-context
 ❯ Module.TravelPage app/travel/page.tsx:84:21
```

Cause (pre-existing, not this task's): `app/travel/page.tsx` has called `cookies()` from `next/headers` since TR1x `964fa24` / TR1ab `108f020` (2026-12-31), and these integration tests call `TravelPage` directly, outside a Next request scope, without mocking `next/headers`. Every test that renders /travel now throws before its assertion runs, which hides whatever the older holds were. Proposed new hold for the orchestrator: **H-TR1ae-a**. This task's own integration file mocks `next/headers` so it can render /travel (that is a new file, not an edit of an existing test).

<details><summary>The 54 failing test names (the T8(b) set that acceptance #8 is compared against)</summary>

- app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > adds a place and a member, then removes the member, then clears and restores the date
- app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > creates an undated item with a place from the Add body, listed under Date unknown
- app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > deletes an item: its row, its pins and its chip counts go
- app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > ticks We already went on a future item: Past, and the pin from hollow to filled
- app/api/v1/travel/travelPage.test.ts > TB-P11: the pin colour > offers a colour another member holds as a disabled option, and the colour PATCH shows after a re-render
- app/api/v1/travel/travelPage.test.ts > TB-P12: scale and no cap > renders 130 past items, none dropped
- app/api/v1/travel/travelPage.test.ts > TB-P13: the fare line (TV1c: the fare block of an upcoming item, keyed by the item) > draws the home airports control on /travel when the settings load, and omits it when they throw
- app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > draws exactly one Date unknown heading, after every dated row
- app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > lists only the upcoming rows on the default tab, in the API order
- app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > lists the past rows by start, then the undated rows last, newest id first
- app/api/v1/travel/travelPage.test.ts > TB-P1: the tabs and the Date unknown group > says Date unknown nowhere on Upcoming
- app/api/v1/travel/travelPage.test.ts > TB-P2: the links > links every row to /travel/<id> and nothing to /trips or /places
- app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a pending past-dated item on Upcoming with its answers, not on Past
- app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a went item with a future period on Past, with no flag
- app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > moves the item to Past and its pin from hollow to filled after the Yes body
- app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > removes a pending item and its pins with Remove
- app/api/v1/travel/travelPage.test.ts > TB-P4: who > lists every item for Everyone, the memberless one included
- app/api/v1/travel/travelPage.test.ts > TB-P4: who > lists only Cy's item under who=Cy, focuses the map and marks the chip
- app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=1 as Everyone
- app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=999999 as Everyone
- app/api/v1/travel/travelPage.test.ts > TB-P4: who > treats who=CYx as Everyone
- app/api/v1/travel/travelPage.test.ts > TB-P5: the roll-up > changes the figure with the year
- app/api/v1/travel/travelPage.test.ts > TB-P5: the roll-up > counts the dated items starting in the year, never the undated one, whatever the who
- app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws Budget, Actual and the headline from the store's strings, and a gift-held charge changes neither for the recipient
- app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws no money block for an item with only places (no zero, no dash)
- app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws a hollow pin only for a planned fact with no visited fact of the same member and place
- app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws one filled pin per visited fact on the world map, the typed place at its parent
- app/api/v1/travel/travelPage.test.ts > TB-P7: the map > fills Japan for the two members who visited it and draws Texas on the US map
- app/api/v1/travel/travelPage.test.ts > TB-P7: the map > lists the three-place, three-member item once
- app/api/v1/travel/travelPage.test.ts > TB-P7: the map > shows the answer's counts on the chips as literal text
- app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > redirects the four legacy tab values to /travel/miles and keeps the others
- app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > says one red sentence for a failed map and still lists the items
- app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > draws and loads the roll-up of a chosen year, once
- app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > has no roll-up and no rollup() call with no year
- app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
- app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and B in 2087, in the unfiltered order, and never C, D or E
- app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and C in 2086, and D alone in 2088
- app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > lists a pending past-dated item on Upcoming in its own year only
- app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > never lists the undated E on Upcoming (A0: an undated item is Past)
- app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019
- app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > lists every dated row, then one Date unknown heading over the undated, under All years
- app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > shows no Date unknown heading and no undated row under a year
- app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
- app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
- app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
- app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
- app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
- app/api/v1/travel/travelYear.test.ts > TY-P5: the map ignores the year > draws byte-identical outlines and pins whatever the year
- app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > ANDs the two filters
- app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
- app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > shows the memberless E only for Everyone with All years (on Past)
- app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > draws no roll-up and no error when the roll-up fails, and still lists
- app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
- app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the red sentence, no empty sentence and no select when the list fails

</details>

### T8(c) gift surface check: `node apps/web/scripts/gifts-surface-check.mjs`

Exit code **1**. There is no `OK H1-H<n>` line at baseline; the final line is the known hold H-TR1w-a:

```
H27 FAIL /travel/3 as the recipient lacks ZQ1BPLAIN in Suggested
```

35 PASS lines before it (H26 included, all PASS). Acceptance #16 is therefore compared against this final line.

---

## What was built

- `apps/web/lib/travel/newPlaces.ts`: the pure rule (`firstTimePlaces`, `newPlacesForDraft`, `wouldBeNew`, `newPlaceSummary`, `newMarkText`, `newPlaceHistory`, plus `draftPeriodStart` and `markLines` for R11 and R7). Imports only `@b8/contracts/*` and `@/lib/domain/trips`.
- `/travel` (`app/travel/page.tsx`): `firstTimePlaces(list.trips)` and `newPlaceHistory(list.trips)` over the whole loaded list; the list rows get a `data-new-summary` line, the Add control passes the slim history to the form.
- `/travel/[id]` (`app/travel/[id]/page.tsx`): two more `listTrips` reads (upcoming, past), each with its own `.catch` to a fixed log line and `null`; the head derives the marks from the SHOWN item (so inline edits re-mark at once) and hands the adder its badge context.
- Components: `TripItemsList` (summary line), `TripPlacesEdit` (mark per identity via `markLines`), `TripItemHeader` (draft of the live item), `TripItemForm` (chip marks, draft of the typed form), `TripItemAddControl` (passes history), `TripPlaceAdder` (`NewPlaceTag`, the one mark markup, and the row badge on catalog rows only).
- No new component file, no contract, route, store, migration or map change.

**Mark style (SPEC asks the implementer to decide and record it):** `text-xs font-medium leading-5 text-emerald-700`, with `min-w-0 break-words`. Emerald, not the token table's `green-600` (which the uiux-promax skill reserves for income / on-track money): the Travel files already use emerald for the park fir tree (`text-emerald-600`), so the mark stays in the travel surface's own green family and does not read as a money state. `leading-5` matches the label's text-sm line height, so a mark that fits sits on its label's line (PR-9 measures the same top). The surrounding file palette is `gray-*`, which the mark sits beside; no slate/gray mix was introduced.

## Acceptance commands (run from the repo root, 2026-12-31, on the final tree)

### #1 tsc

`npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"`

```
exit=0
```

### #2 eslint (the twelve spec files; the diff touches no other file)

```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

0 errors, 0 warnings. The "Pages directory cannot be found" line is the Next eslint plugin's config notice, printed on HEAD too; it is not a lint problem.

### #3 the two new unit files

`npm run test -w @b8/web -- lib/travel/newPlaces.test.ts lib/travel/newPlacesUi.test.ts; echo "exit=$?"`

```
 Test Files  2 passed (2)
      Tests  75 passed (75)
exit=0
```

Verbose run: 50 tests in `newPlaces.test.ts` (at least 30 required), 25 in `newPlacesUi.test.ts` (at least 12), 0 failed, 0 skipped; every id NP-U1 to NP-U12 and NP-W1 to NP-W9 appears in a title (checked by grep over the verbose titles, no id missing).

### #4 travel, places and trips UI files

```
 Test Files  40 passed (40)
      Tests  895 passed (895)
exit=0
```

No failed file; every pre-existing file passed unedited (`tripItemFormMarkup.test.ts` hashes, `placeDateUi.test.ts`, `travelPageUi.test.ts`, `travelYear*.test.ts`, `placeSearch*.test.ts` among them).

### #5 full unit suite

```
 Test Files  212 passed (212)
      Tests  4387 passed (4387)
exit=0
```

Baseline T8(a) 210 files / 4312 tests; now 212 files (baseline plus 2) and 4387 tests (baseline plus the 75 new ones). No failure, so no timeout rerun was needed. (`yearEndMoves.test.ts` did not fail: today is the 31st, not the 1st.)

### #6 throwaway database

```
Migrations complete!
exit=0
$ psql -d b8_tr1ae_throwaway -Atc "select count(*) from information_schema.tables where table_name in ('trips','trip_places','trip_members')"
3
```

### #7 the new integration file

```
 Test Files  1 passed (1)
      Tests  14 passed (14)
exit=0
```

14 tests passed (at least 10 required). Titles:

```
✓ the seed > uses catalog codes only, and seats A and B on Past, D and E on Upcoming
✓ NP-P1: the /travel summaries (All years, All tab) > equal the hand-derived ones row by row
✓ NP-P1: the /travel summaries (All years, All tab) > names no member on a row and draws no mark on the list page
✓ NP-P1: the /travel summaries (All years, All tab) > hands the Add control the slim history of all five items
✓ NP-P2: the history is not the view > year=2087 lists only D, and D keeps its summary (A and B still count)
✓ NP-P2: the history is not the view > who=Bob lists B, D and E with the household's summaries
✓ NP-P2: the history is not the view > an item whose only place was cleared by a 2086 visit stays unmarked under year=2087 (the filter would drop that visit)
✓ NP-P2: the history is not the view > tab=past gives A, B and C the same strings
✓ NP-P3: a failed list draws no summary and hands no history > shows the list error, no summary, no mark, and the Add control gets null
✓ NP-P4: the item page of D > draws exactly the four marks, on the right lines, with two list reads
✓ NP-P5: a failed history read on the item page draws no mark and says nothing > with the upcoming read failing once
✓ NP-P5: a failed history read on the item page draws no mark and says nothing > with the past read failing once
✓ NP-P6: undated and first items, and no drift > C (undated) has no mark; A has one, country:NZ New
✓ NP-P6: undated and first items, and no drift > an item with no new place renders the same bytes with and without the history
```

### #8 every travel and trips integration file

```
 Test Files  2 failed | 14 passed (16)
      Tests  54 failed | 324 passed (378)
exit=1
```

The 54 failing test names are **exactly the T8(b) baseline set** (`diff` of the sorted name lists printed nothing), all in `travelPage.test.ts` and `travelYear.test.ts`, all with the pre-existing `cookies` outside-request-scope error (proposed hold H-TR1ae-a, see the top). No other file failed and no file failed to load. This task's own integration file (in the 14 passing files) stubs `next/headers`, which is why it can render /travel.

### #9 to #13 (allowlist, frozen paths, tests untouched, no clock, no figures)

```
$ #9
grep-exit=1
$ #10
0
0
$ #11
0
skip-exit=0
$ #11b (new files)
grep-exit=1
$ #12
first-exit=0
grep-exit=1
$ #13
grep-exit=1
apps/web/lib/travel/newPlaces.test.ts ZQNP=9
apps/web/lib/travel/newPlacesUi.test.ts ZQNP=13
apps/web/app/api/v1/travel/travelNewPlaces.test.ts ZQNP=12
plan/tasks/TR1ae-new-place-detection/probe.mjs ZQNP=23
```

- #9 printed nothing, `grep-exit=1`: no file outside the allowlist changed (no new component file was needed).
- #10 `0` then `0`.
- #11 `0` tracked test files changed, `skip-exit=0`; the grep over the three untracked new test files found no `.skip`/`.todo`/`.only` (`grep-exit=1`).
- #12 first part found nothing (`first-exit=0`), second part printed nothing, `grep-exit=1`.
- #13 printed nothing, `grep-exit=1`; `ZQNP` appears in every new test file and the probe, and every item name in them begins `ZQNP`.

### #14 the probe

`rm -rf apps/web/.next/dev && node plan/tasks/TR1ae-new-place-detection/probe.mjs; echo "exit=$?"`

```
PROBE desktop PR-1 summaries {"1":"New: 1 country","2":"New: 1 country, 1 state","3":null,"4":"New: 3 countries, 1 state","5":"New: 1 country"}
PROBE desktop PR-9 /travel fit {"sw":1440,"iw":1440,"right":1293,"n":4}
PROBE desktop PR-6 no member {"badge":null,"marks":[],"note":true}
PROBE desktop PR-3 badges (iceland, zealand) ["country:IS | New",null]
PROBE desktop PR-3 after pick {"marks":["country:IS | New"],"saves":[]}
PROBE desktop PR-3 Cy / Bob [[],["country:IS | New"]]
PROBE desktop PR-3 No date off/on {"pfBob":"territory:PF | New","noDate":{"marks":[],"pf":null},"back":{"marks":["country:IS | New"],"pf":"territory:PF | New"}}
PROBE desktop PR-9 add form fit {"sw":1440,"iw":1440,"right":1293,"n":6}
PROBE desktop PR-9 add form layout [{"id":"country:IS","top":385,"labelTop":385,"hits":0}]
PROBE desktop PR-8 eight badged rows [["country:AF","country:AF | New",33],["territory:AX","territory:AX | New",33],["country:AL","country:AL | New",33],["country:DZ","country:DZ | New",33],["territory:AS","territory:AS | New",33],["country:AD","country:AD | New",33],["country:AO","country:AO | New",33],["territory:AI","territory:AI | New",33]]
PROBE desktop PR-9 adder open fit {"sw":1440,"iw":1440,"right":1293,"n":13}
PROBE desktop PR-7 an rows / Enter saves / font {"rows":[["country:AD",33],["country:AO",33],["territory:AI",33],["territory:AQ",33],["country:AG",33],["city:c:TR:3993:3286",32],["city:c:MG:-1891:4751",32],["city:c:CN:4112:12294",32],["new",32]],"enterSaves":[],"font":"14px"}
PROBE desktop PR-2 D marks ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE desktop shot item-d-places "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1ae-shots-XlVvsO/desktop-item-d-places.png"
PROBE desktop PR-9 /travel/D fit {"sw":1440,"iw":1440,"right":772,"n":4}
PROBE desktop PR-9 /travel/D layout [{"id":"country:IS","top":227,"labelTop":227,"hits":0},{"id":"country:NZ","top":251,"labelTop":251,"hits":0},{"id":"territory:PF","top":275,"labelTop":275,"hits":0},{"id":"state:VT","top":299,"labelTop":299,"hits":0}]
PROBE desktop PR-4 JP {"jpBadge":"country:JP | New","jpAtOnce":["country:IS | New for ZQNP Ann, ZQNP Bob","country:JP | New","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"],"saves":[["PATCH","/api/v1/trips/4"]],"jpSettled":["country:IS | New for ZQNP Ann, ZQNP Bob","country:JP | New","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]}
PROBE desktop PR-7 Esc with text / Esc empty [{"value":"","adder":true},{"adder":false}]
PROBE desktop PR-4 remove JP / IS [["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"],["country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]]
PROBE desktop PR-4 Undo Iceland ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE desktop PR-5 D in 2085 ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Bob, ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE desktop PR-5 D restored ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE desktop OK
PROBE phone PR-1 summaries {"6":"New: 1 country","7":"New: 1 country, 1 state","8":null,"9":"New: 3 countries, 1 state","10":"New: 1 country"}
PROBE phone shot travel-list-summaries "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1ae-shots-XlVvsO/phone-travel-list-summaries.png"
PROBE phone PR-8 /travel fit {"sw":390,"iw":390,"right":357,"n":4}
PROBE phone PR-6 no member {"badge":null,"marks":[],"note":true}
PROBE phone PR-3 badges (iceland, zealand) ["country:IS | New",null]
PROBE phone PR-3 after pick {"marks":["country:IS | New"],"saves":[]}
PROBE phone PR-3 Cy / Bob [[],["country:IS | New"]]
PROBE phone PR-3 No date off/on {"pfBob":"territory:PF | New","noDate":{"marks":[],"pf":null},"back":{"marks":["country:IS | New"],"pf":"territory:PF | New"}}
PROBE phone PR-8 add form with badges fit {"sw":390,"iw":390,"right":357,"n":6}
PROBE phone PR-8 eight badged rows [["country:AF","country:AF | New",44],["territory:AX","territory:AX | New",44],["country:AL","country:AL | New",44],["country:DZ","country:DZ | New",44],["territory:AS","territory:AS | New",44],["country:AD","country:AD | New",44],["country:AO","country:AO | New",44],["territory:AI","territory:AI | New",44]]
PROBE phone PR-8 adder with eight badged rows fit {"sw":390,"iw":390,"right":357,"n":13}
PROBE phone PR-7 an rows / Enter saves / font {"rows":[["country:AD",44],["country:AO",44],["territory:AI",44],["territory:AQ",44],["country:AG",44],["city:c:TR:3993:3286",44],["city:c:MG:-1891:4751",44],["city:c:CN:4112:12294",44],["new",44]],"enterSaves":[],"font":"16px"}
PROBE phone PR-2 D marks ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE phone PR-4 JP {"jpBadge":"country:JP | New","jpAtOnce":["country:IS | New for ZQNP Ann, ZQNP Bob","country:JP | New","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"],"saves":[["PATCH","/api/v1/trips/9"]],"jpSettled":["country:IS | New for ZQNP Ann, ZQNP Bob","country:JP | New","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]}
PROBE phone PR-7 Esc with text / Esc empty [{"value":"","adder":true},{"adder":false}]
PROBE phone PR-4 remove JP / IS [["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"],["country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]]
PROBE phone PR-4 Undo Iceland ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE phone PR-5 D in 2085 ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Bob, ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE phone PR-5 D restored ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP Cy","territory:PF | New","state:VT | New state"]
PROBE phone PR-8 long name ["country:IS | New for ZQNP Ann, ZQNP Bob","country:NZ | New for ZQNP CyzqlongnameCyzqlongnameCyzqlo","territory:PF | New","state:VT | New state"]
PROBE phone PR-8 /travel/D long name fit {"sw":390,"iw":390,"right":257,"n":4}
PROBE phone OK
PNGs in /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1ae-shots-XlVvsO
PROBE OK 83 checks
exit=0
```

`PROBE OK 83 checks` (at least 40 required), PR-1 to PR-9 at 1440 px and at 390 px (touch, `display-mode: standalone`). `git status --porcelain docs/` printed nothing afterwards. Screenshots (full size, outside the repo): `/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1ae-shots-XlVvsO/desktop-item-d-places.png` and `.../phone-travel-list-summaries.png`; shrunk copies (`sips -Z 900`) in the session scratchpad.

**PR-4 reading of "at once".** The item page adds a place when the server confirms the whole-list save (TR1w: `save('places', …)` has no optimistic line), so the new line itself appears after the PATCH, as it did before this task. The probe measures "at once" from the moment the new line appears: it must carry its mark in that same render, before the refresh settles (it did: `jpAtOnce` holds `country:JP | New`), and the mark is still there after the refresh. Making the line optimistic would change TR1w's save behaviour, which is outside this task.

### #15 build

```
├ ƒ /api/v1/travel/cities/search
├ ƒ /api/v1/travel/map
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles
exit=0
```

`exit=0`; `/travel` and `/travel/[id]` in the route list.

### #16 gift surface check

```
H27 FAIL /travel/3 as the recipient lacks ZQ1BPLAIN in Suggested
exit=1
```

Final line identical to the T8(c) baseline (the known H-TR1w-a hold, H27), exit code 1 as at baseline, 35 PASS lines as at baseline, every H26 line PASS (the /travel/[id] scenario still passes with the history loaded). The PASS lines are not pasted because they quote the script's fabricated figures, and this is a tracked file.

## The marks as computed by the code (seed and NP-U1 rows)

| Item | Identity | Member ids | Text (a city line names the category) |
|---|---|---|---|
| ZQNP A | country:NZ | 1 | New |
| ZQNP A | summary | | New: 1 country |
| ZQNP B | country:NZ | 2 | New for ZQNP Bob |
| ZQNP B | state:WY | 1, 2 | New |
| ZQNP B | summary | | New: 1 country, 1 state |
| ZQNP C | (none) | | |
| ZQNP C | summary | | (none) |
| ZQNP D | country:IS | 1, 2 | New for ZQNP Ann, ZQNP Bob |
| ZQNP D | country:NZ | 3 | New for ZQNP Cy |
| ZQNP D | territory:PF | 1, 2, 3 | New |
| ZQNP D | state:VT | 1, 2, 3 | New state |
| ZQNP D | summary | | New: 3 countries, 1 state |
| ZQNP E | territory:PF | 2 | New |
| ZQNP E | summary | | New: 1 country |

| NP-U1 row (member 1 on both, both hold NZ) | NZ new on X? | NZ new on Y? |
|---|---|---|
| X 2087-06-10, Y 2087-06-09 Past | no | yes |
| X 2087-06-10, Y 2087-06-11 Past (later) | yes | no |
| X 2087-06-10, Y 2087-06-10 Past (tie) | yes | yes |
| X 2087-06-10, Y undated Past | no | no |
| X undated, alone | no | n/a |
| X undated, Y undated | no | no |
| X month 2087-06 (2087-06-01), Y day 2087-06-01 | yes | yes |
| X day 2087-03-05, Y year 2087 (2087-01-01) | no | yes |
| X 2087-06-10, Y 2087-06-09 Upcoming | yes | yes |

The seed table matches the SPEC's hand-derived answers line for line (NP-P1, NP-P4 and PR-1, PR-2 assert the same).

## Mutation log (BUILD.md A9/A10; each applied by string replacement, the three new test files run, the file restored)

Harness: the mutation applied to the source, then `npx vitest run lib/travel/newPlaces.test.ts lib/travel/newPlacesUi.test.ts` and the integration file on `b8_tr1ae_throwaway`, then the original text written back (verified afterwards: tsc and #3 to #7 above ran on the restored tree). "Failing" lists the first test id on each failing line.

```
M1 | <= instead of < in earlier | unit exit=1 (4 failed | 71 passed (75)) failing ['NP-U1'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M2 | undated treated as latest | unit exit=1 (1 failed | 74 passed (75)) failing ['NP-U1'] | integration exit=1 (1 failed | 12 passed (13)) failing ['NP-P4'] | KILLED
M3 | Upcoming items count as previous visits | unit exit=1 (3 failed | 72 passed (75)) failing ['NP-U2'] | integration exit=1 (2 failed | 11 passed (13)) failing ['NP-P1'] | KILLED
M4 | household-level newness | unit exit=1 (6 failed | 69 passed (75)) failing ['NP-U3'] | integration exit=1 (5 failed | 8 passed (13)) failing ['NP-P1'] | KILLED
M5 | city ignored as holder of its parent | unit exit=1 (7 failed | 68 passed (75)) failing ['NP-U4'] | integration exit=1 (4 failed | 9 passed (13)) failing ['NP-P1'] | KILLED
M6 | a state makes country:US old | unit exit=1 (3 failed | 72 passed (75)) failing ['NP-U4'] | integration exit=1 (3 failed | 10 passed (13)) failing ['NP-P1'] | KILLED
M8a | failed history read as empty (item page) | unit exit=1 (1 failed | 74 passed (75)) failing ['NP-W7'] | integration exit=1 (2 failed | 11 passed (13)) failing ['NP-P5'] | KILLED
M8b | failed list read as empty history (/travel) | unit exit=0 (75 passed (75)) failing [] | integration exit=1 (1 failed | 12 passed (13)) failing ['NP-P3'] | KILLED
M9 | edited item left in its own history | unit exit=1 (2 failed | 73 passed (75)) failing ['NP-U9'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M10 | badge drawn on city rows | unit exit=1 (2 failed | 73 passed (75)) failing ['NP-W5'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M11 | summary drawn with zero counts | unit exit=1 (6 failed | 69 passed (75)) failing ['NP-U6'] | integration exit=1 (5 failed | 8 passed (13)) failing ['NP-P1'] | KILLED
M12 | incomplete draft period treated as dated | unit exit=1 (2 failed | 73 passed (75)) failing ['NP-U9'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M13 | mark given whitespace-nowrap | unit exit=1 (1 failed | 74 passed (75)) failing ['NP-W3'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M14 | item name in the slim history | unit exit=1 (2 failed | 73 passed (75)) failing ['NP-U10'] | integration exit=1 (1 failed | 12 passed (13)) failing ['NP-P1'] | KILLED
M7 (first run, before NP-P2 gained its sixth-item case) | detection on the year-filtered list | unit exit=1 (1 failed | 74 passed (75)) failing ['NP-W7'] | integration exit=0 (13 passed (13)) failing [] | KILLED
M7 | detection on the year-filtered list | unit exit=1 (1 failed | 74 passed (75)) failing ['NP-W7'] | integration exit=1 (1 failed | 13 passed (14)) failing ['NP-P2'] | KILLED
```

All 15 mutations (M8 run in two places, the item page and /travel) were killed. Notes, stated plainly:
- M1 (`<=`) is killed by the unit tests only (NP-U1, NP-U12); the SPEC seed has no two items on one first day, so NP-P1 cannot see it.
- M7 (year-filtered list) was killed only by the source scan NP-W7 on the first run; the integration file did not see it: the seed's summaries are counts of identities, and no identity of the seed flips under a filter. NP-P2 gained one case (a sixth item `ZQNP F`, seeded for that test alone and deleted after it, so the shared seed is unchanged) whose only place was cleared by a 2086 visit; the rerun above shows M7 now killed by NP-W7 and NP-P2.
- M9, M10, M12, M13 are killed by the unit/UI files (NP-U9, NP-W5, NP-U9, NP-W3); the integration seed does not exercise them, as the SPEC's kill lists expect.

## Notes for the reviewer

- **NP-W4 and the Add form's state.** A static render cannot tick a member or type a period, so `newPlacesUi.test.ts` wraps `formValueOf` (in that test file only) so that the Add path (`item: null`) starts from a typed state. This is the test double the SPEC allows ("a test-only initial-state prop as TR1ac's PS-15 does" was the other option); no prop was added to the component. The live ticks, picks and period changes are PR-3 and PR-6 in the probe.
- **Draft period rule.** `draftPeriodStart` treats a blank end as a one-unit period (as the form sends it) and returns `null` for "No date", a blank or malformed start, or a period `tripPeriodProblem` refuses. A month form with "+ Spans several months" open and its To still blank therefore counts as dated from its start month (its first day is known); Save stays disabled there as before.
- **Typed places in the slim history** keep only their parent's `kind`/`code` (no `name`): the rule reads a typed place as its parent, so the name is never needed to recognise it (R14 allows the name only where needed).
- **Cosmetic, seen in the desktop screenshot:** on /travel/D the city line "Zqtown, Vermont (No pin of its own)" plus "New state" wraps the mark onto two short lines inside the half-width Places column. Nothing overflows and PR-9's same-line check holds for the first line; `whitespace-nowrap` is ruled out by R7/M13.
- **Pre-existing, not this task's:** H-TR1ae-a (proposed), the 54 /travel integration failures from `cookies()` since `964fa24`/`108f020` (see T8(b)); H-TR1w-a (H27) in the gift check.
