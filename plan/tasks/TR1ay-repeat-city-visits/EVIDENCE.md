# TR1ay-repeat-city-visits — EVIDENCE (implementer)

## T7 — HEAD baseline, measured before any application edit

`git rev-parse HEAD` printed `c400e0196fa81018a9b1cdd130c5acbb62be79bf`. At that moment the only uncommitted files were the
G1 contract surface (`db/schema.sql`, `packages/contracts/travel.ts`, `packages/contracts/travelCities.ts`, the new migration)
and `plan/**`; no file under `apps/web` had been edited. The fixture `UNIQUE` (a day item with Zqparis (a range), Zqlyon,
an undated hidden typed town Zqtown in IL, countries FR and DE and the park yose, every city held once) was rendered with
`TripItemHeader` (with the Route's `stopNumbers`) and `TripRouteMap` by the first version of
`apps/web/lib/travel/cityRepeatUi.test.ts`, whose render code TR1AY-U1 keeps unchanged:

```
T7 {"header":"a8326601770b3c9b036e17aa380e06a32aea0db50db5f18ed205a6529299cca8","places":"a76eb4b5a4aa9b76c8502d57416e7afec0a332c6039cb7c1b79958b29ea86dbf","route":"81a29b03a1b7a480756a6c16c1f35078ba6420c62f9326a0d2ae42fedf763db9","numbers":{"city:country:FR:Zqparis":1,"city:country:FR:Zqlyon":2,"country:DE":3,"park:yose":4},"stops":["1:Zqparis, France:","2:Zqlyon, France:","3:Germany:","4:Yosemite NP:"],"placesLen":13097}
```

- Whole header SHA-256: `a8326601770b3c9b036e17aa380e06a32aea0db50db5f18ed205a6529299cca8`
- Places list (`<ul data-item-places>`) SHA-256: `a76eb4b5a4aa9b76c8502d57416e7afec0a332c6039cb7c1b79958b29ea86dbf`
- Route markup SHA-256: `81a29b03a1b7a480756a6c16c1f35078ba6420c62f9326a0d2ae42fedf763db9`

TR1AY-U1 (`apps/web/lib/travel/cityRepeatUi.test.ts`) renders `UNIQUE` with the same code and pins all three hashes; it
passes on the changed tree (acceptance #7), so an item with no repeated city is byte for byte what it was. The only change
to the first version's render code is the `stops` debug string (it read a `date` field that does not exist and now reads
`dateLabel`); no hashed markup is involved.

## Environment

- Scratch databases: `b8_tr1ay_throwaway` (acceptance #9 to #12), `b8_tr1ay_schema` (#15), `b8_tr1ay_screens` (probe); all
  created and dropped by the commands themselves. No real ledger was read.
- The G1 freeze digest still holds after implementation: `shasum -a 256 -c plan/tasks/TR1ay-repeat-city-visits/G1.sha256`
  printed `OK` for all five files (migration, `db/schema.sql`, `travelCities.ts`, `travel.ts`, `trips.ts`). No contract,
  migration or schema file was edited by the implementer.
- Shell: the acceptance commands were run from the repo root. #15, #16 and #19 were run under `bash` from a script holding
  the command text verbatim (zsh does not word-split `$S`, and a zsh glob with no match aborts #16's second grep).

## Acceptance commands

| # | Result | Verdict |
|---|---|---|
| 1 | `exit=0` | PASS |
| 2 | `0` | PASS |
| 3 | `exit=0` (0 errors, 5 pre-existing warnings in files this task does not touch) | PASS |
| 4 | 81 passed, `exit=0` | PASS |
| 5 | `9` | PASS |
| 6 | 804 passed, `exit=0`; no existing contract test edited | PASS |
| 7 | 57 passed, `exit=0` | PASS |
| 8 | 423 passed, `exit=0` | PASS |
| 9 | Block A printed exactly the expected lines | PASS |
| 10 | 74 passed, `exit=0` | PASS |
| 11 | 7 passed twice, `exit=0` twice | PASS |
| 12 | `exit=1`: 58 failed, all pre-existing and identical at HEAD (see below); `cityRepeats.test.ts` 74/74 | FAIL as written (pre-existing only) |
| 13 | 244 files, 5408 tests, `exit=0` | PASS |
| 14 | `1`, `1`, `exit=0` | PASS |
| 15 | `exit=1`, then `0 0 1 1 ` | PASS |
| 16 | `0`, `0` | PASS |
| 17 | `exit=0`, `0` | PASS |
| 18 | `0` | PASS |
| 19 | `61` | FAIL as written: every hit is a SQL placeholder or a pre-existing comment, no money figure (see below) |
| 20 | `0` | PASS |
| 21 | `exit=0` | PASS |

### #1
```
exit=0
```
### #2
```
       0
```
### #3 (tail)
```
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```
### #4
```
 Test Files  1 passed (1)
      Tests  81 passed (81)
exit=0
```
### #5
```
9
```
### #6
```
 Test Files  6 passed (6)
      Tests  804 passed (804)
exit=0
```
### #7
```
 Test Files  1 passed (1)
      Tests  57 passed (57)
exit=0
```
### #8
```
 Test Files  14 passed (14)
      Tests  423 passed (423)
exit=0
```
### #9 Block A (commands verbatim from SPEC.md, run as one bash script)
```
2|0
0 1 0 0 1 1 0 1 0 1 1 0 
8
1
0
6
1
1 
0 
2
```
Expected: `2|0`; `0 1 0 0 1 1 0 1 0 1 1 0 `; `8`; `1`; `0`; `6`; `1`; `1 `; `0 `; `2`. Identical.

### #10
```
 Test Files  1 passed (1)
      Tests  74 passed (74)
exit=0
```
### #11
```
 Test Files  1 passed (1)
      Tests  7 passed | 67 skipped (74)
exit=0
 Test Files  1 passed (1)
      Tests  7 passed | 67 skipped (74)
exit=0
```
### #12
```
⎯⎯⎯⎯⎯⎯ Failed Tests 58 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  3 failed | 22 passed (25)
      Tests  58 failed | 678 passed (736)
exit=1
```
The 58 failures, by file:
```
   4 app/api/v1/travel/travelNewPlaces.test.ts
  32 app/api/v1/travel/travelPage.test.ts
  22 app/api/v1/travel/travelYear.test.ts
```
PRE-EXISTING, MEASURED: the same command was run against the same database from a clean `git worktree` of HEAD
`c400e01` (node_modules symlinked, app code and contracts as committed) before this task's store changes were compared:
`Test Files  3 failed | 21 passed (24)`, `Tests  58 failed | 604 passed (662)`, the same three files with the same counts
(4, 32, 22). The changed tree adds one file (`cityRepeats.test.ts`, 74 tests): 604 + 74 = 678 passed, 58 failed. The worktree
was removed afterwards.
- `travelPage.test.ts` and `travelYear.test.ts` are the known holds the spec lists (H-PL4-a, H-TR1ae-a, H-TR1u-a).
- `travelNewPlaces.test.ts` (4: NP-P1, three NP-P2) is NOT in the spec's known list. It fails on HEAD with an assertion, not
  a cookies error: the chip it expects to read `New state` now reads `New` (e.g. `state:VT | New state` expected,
  `state:VT | New` received), consistent with TR1ak2 `f518440` moving the state's New chip onto the implied-state line.
  Reported as a new pre-existing hold; not touched (outside this task's surface).
- Full list of the 58 failing test names:
```
app/api/v1/travel/travelNewPlaces.test.ts > NP-P1: the /travel row chips (All years, All tab) > equal the hand-derived ones row by row
app/api/v1/travel/travelNewPlaces.test.ts > NP-P2: the history is not the view > year=2087 lists only D, and D keeps its chips (A and B still count)
app/api/v1/travel/travelNewPlaces.test.ts > NP-P2: the history is not the view > who=Bob lists B, D and E with the household's chips
app/api/v1/travel/travelNewPlaces.test.ts > NP-P2: the history is not the view > an item whose only place was cleared by a 2086 visit stays unmarked under year=2087 (the 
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
app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws Budget, Actual and the headline from the store's strings, and a gift-held charge changes neither for
app/api/v1/travel/travelPage.test.ts > TB-P6: the money block > draws no money block for an item with only places (no zero, no dash)
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws one filled pin per visited fact on the world map, the typed place at its parent
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > draws a hollow pin only for a planned fact with no visited fact of the same member and place
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > fills Japan for the two members who visited it and draws Texas on the US map
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > shows the answer's counts on the chips as literal text
app/api/v1/travel/travelPage.test.ts > TB-P7: the map > lists the three-place, three-member item once
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > adds a place and a member, then removes the member, then clears and restores the dat
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > ticks We already went on a future item: Past, and the pin from hollow to filled
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > creates an undated item with a place from the Add body, listed under Date unknown
app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > deletes an item: its row, its pins and its chip counts go
app/api/v1/travel/travelPage.test.ts > TB-P11: the pin colour > offers a colour another member holds as a disabled option, and the colour PATCH shows after a re-render
app/api/v1/travel/travelPage.test.ts > TB-P12: scale and no cap > renders 130 past items, none dropped
app/api/v1/travel/travelPage.test.ts > TB-P13: the fare line (TV1c: the fare block of an upcoming item, keyed by the item) > draws the home airports control on /travel wh
app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > says one red sentence for a failed map and still lists the items
app/api/v1/travel/travelPage.test.ts > the Travel page's loads fail independently > redirects the four legacy tab values to /travel/miles and keeps the others
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > has no roll-up and no rollup() call with no year
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > draws and loads the roll-up of a chosen year, once
app/api/v1/travel/travelYear.test.ts > TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and B in 2087, in the unfiltered order, and never C, D or E
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and C in 2086, and D alone in 2088
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > never lists the undated E on Upcoming (A0: an undated item is Past)
app/api/v1/travel/travelYear.test.ts > TY-P2: the Upcoming list keeps the items overlapping the year > lists a pending past-dated item on Upcoming in its own year only
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 201
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > lists every dated row, then one Date unknown heading over th
app/api/v1/travel/travelYear.test.ts > TY-P3: the Past list keeps the year boundaries and hides the undated > shows no Date unknown heading and no undated row under a yea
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
### #13
```
 Test Files  244 passed (244)
      Tests  5408 passed (5408)
exit=0
```
Counts: the last recorded full hook suite before this task was 5270 tests (CONTINUITY, TR1ax1). This task adds
`packages/contracts/tripCityRepeats.test.ts` (81) and `apps/web/lib/travel/cityRepeatUi.test.ts` (57): 5270 + 138 = 5408,
exactly the count above. `inlineEdit.test.ts` had one assertion rewritten in place (no count change). No known flake fired in
this run (today is the 1st, yet `yearEndMoves.test.ts` passed).

### #14
```
1
       1
exit=0
```
### #15
```
exit=1
NOTICE:  database "b8_tr1ay_schema" does not exist, skipping
0 0 1 1
```
(The `NOTICE` is `dropdb --if-exists` on a database that did not exist yet.)

### #16
```
       0
       0
```
### #17
```
exit=0
       0
```
### #18
```
       0
```
### #19
```
      61
```
WHY IT FAILS, AND WHY NO MONEY FIGURE IS INVOLVED. The pattern `[$][0-9]` matches SQL positional placeholders. Per file:
`apps/web/lib/tripsStore.ts` 55 (52 already at HEAD, `git show HEAD:apps/web/lib/tripsStore.ts | grep -cE '[$][0-9]'`
prints `52`; this task adds `$1` to `$4` in its new queries), `db/schema.sql` 3 (pre-existing comments: one about rendering a zero balance,
`WHERE fingerprint = ` a placeholder, `WHERE token_hash = ` a placeholder), `plan/QUEUE.md` 3 (the orchestrator's rows). Every other modified tracked
file: 0. The command cannot print `0` while the store file, which the spec requires this task to edit, is modified. A
money-shaped check over the added lines, `git diff HEAD | grep '^+' | grep -cE '[$][0-9]+([.,][0-9]|[0-9]{2,})'`, prints
`0`; every `$<digit>` in the four new files is a SQL placeholder as well. Reported to the orchestrator as an acceptance-command
defect, not worked around.

### #20
```
       0
```
### #21 (tail)
```
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## Sample bodies (fabricated, from the TR1AY-I15 and R4 cases of acceptance #10)

GET `/api/v1/trips/<id>` `cities` (parsed by `TripDetailSchema` in the test; Zqparis in BE twice, Zqlyon once), and the
matching `/api/v1/travel/map` city fact (parsed by `TravelMapResponseSchema`; one fact, the earliest visit's label):
```
EVIDENCE detail [{"name":"Zqparis","parentKind":"country","code":"BE","source":"unresolved","visitedOn":"2001-05-01","visitedUntil":"2001-05-03","onList":true},{"name":"Zqparis","parentKind":"country","code":"BE","source":"unresolved","visitedOn":"2001-05-31","visitedUntil":null,"onList":true},{"name":"Zqlyon","parentKind":"country","code":"FR","source":"unresolved","visitedOn":"2001-05-15","visitedUntil":null,"onList":true}]
EVIDENCE map [{"memberId":1,"name":"Zqparis","parentKind":"country","code":"BE","lat":48.8,"lon":2.3,"status":"visited","itemId":36,"label":"1–3 May 2001"}]
```
The typed town once and the undated sole city are in TR1AY-I12's item (`Zqtown`, undated) and TR1AY-I1.

### R4 before/after (month item May to June 2001; PATCH bodies in TR1AY-I12/I13)
- (a) both copies cleared: `{"precision":"month","start":"2001-07","end":"2001-07"}`
- (b) one cleared: `{"precision":"month","start":"2001-05","end":"2001-05"}`
- (c) none cleared: `{"precision":"month","start":"2001-04","end":"2001-06"}`
- (d) a city held once, cleared: `{"precision":"month","start":"2001-07","end":"2001-07"}`
Rows are `name start..end on_list`:
```
EVIDENCE R4(a) before ["Zqlyon 2001-06-20..- true","Zqparis 2001-05-10..2001-05-12 true","Zqparis 2001-06-10..- false","Zqtown -..- true"] reply.cities [{"name":"Zqlyon","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":true},{"name":"Zqparis","parentKind":"country","code":"FR","source":"geocoded","visitedOn":null,"visitedUntil":null,"onList":true},{"name":"Zqtown","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":true}] after ["Zqlyon -..- true","Zqparis -..- true","Zqtown -..- true"]
EVIDENCE R4(b) before ["Zqlyon 2001-06-20..- true","Zqparis 2001-05-10..2001-05-12 false","Zqparis 2001-06-10..- true","Zqtown -..- true"] reply.cities [{"name":"Zqlyon","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":true},{"name":"Zqparis","parentKind":"country","code":"FR","source":"geocoded","visitedOn":"2001-05-10","visitedUntil":"2001-05-12","onList":true},{"name":"Zqtown","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":true}] after ["Zqlyon -..- true","Zqparis 2001-05-10..2001-05-12 true","Zqtown -..- true"]
EVIDENCE R4(c) before ["Zqlyon 2001-06-20..- true","Zqparis 2001-05-10..2001-05-12 true","Zqparis 2001-06-10..- true","Zqtown -..- true"] reply.cities [{"name":"Zqlyon","parentKind":"country","code":"FR","source":"unresolved","visitedOn":"2001-06-20","visitedUntil":null,"onList":true},{"name":"Zqparis","parentKind":"country","code":"FR","source":"geocoded","visitedOn":"2001-05-10","visitedUntil":"2001-05-12","onList":true},{"name":"Zqparis","parentKind":"country","code":"FR","source":"geocoded","visitedOn":"2001-06-10","visitedUntil":null,"onList":true},{"name":"Zqtown","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":true}] after ["Zqlyon 2001-06-20..- true","Zqparis 2001-05-10..2001-05-12 true","Zqparis 2001-06-10..- true","Zqtown -..- true"]
EVIDENCE R4(d) before ["Zqlyon 2001-05-20..- false"] reply.cities [{"name":"Zqlyon","parentKind":"country","code":"FR","source":"unresolved","visitedOn":null,"visitedUntil":null,"onList":false}] after ["Zqlyon -..- false"]
```

## Refusal messages, verbatim
- Contract request (path `cities`): `A repeated city needs a separate date for every visit.` and
  `Visits to the same city can't overlap.`; as a 400 body: `cities: A repeated city needs a separate date for every visit.`
  / `cities: Visits to the same city can't overlap.` (TR1AY-I2, I3 assert the exact bodies).
- Database backstop (23P01) as the store answers it: `cities: A repeated city needs a separate date for every visit. Visits to
  the same city can't overlap.`
- Adder and form (R9): the same two sentences, in `role="alert"` `data-city-repeat-error`.
- Apply panel (R10): `1 repeated visit will merge.` beside the unchanged `1 visit date will be cleared`.
None names a place or a date (TR1AY-C1, C8, U5 assert it).

## Route stops and Places numbers (Zqparis, Zqlyon, Zqparis)
From TR1AY-U3 and the probe: stops `1 Zqparis 2026-03-14`, `2 Zqlyon 2026-03-17`, `3 Zqparis 2026-03-22`; svg name
`Route: 1 Zqparis, 2 Zqlyon, 3 Zqparis`; one dot numbered `[1, 3]` for the shared point; the Places lines show `1`, `2`, `3`
(`data-place-stop`). Numbers map: `{"city:country:FR:Zqparis":1,"city:country:FR:Zqlyon":2,"city:country:FR:Zqparis@2026-03-22":3}`.

## Headless probe (`node plan/tasks/TR1ay-repeat-city-visits/probe.mjs`, 1440 px and 390 px touch/standalone)
`exit=0`. Output verbatim:
```
NOTICE:  database "b8_tr1ay_screens" does not exist, skipping
PROBE desktop U2 lines [{"text":"Zqparis, France","date":"14–16 Mar 2026","stop":"1"},{"text":"Zqlyon, France","date":"17 Mar 2026","stop":"2"},{"text":"Zqparis, France","date":"22 Mar 2026","stop":"3"}]
PROBE desktop U3 route "Route: 1 Zqparis, 2 Zqlyon, 3 Zqparis"
PROBE desktop loop scrollWidth 1440
PROBE desktop U4 DB after remove "Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16"
PROBE desktop U4 DB after Undo "Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16 | Zqparis 2026-03-22..-"
PROBE desktop U5 panel blank start {"error":"A repeated city needs a separate date for every visit.","role":"alert","disabled":true,"font":"14px","height":26}
PROBE desktop adder-blank scrollWidth 1440
PROBE desktop U5 panel overlapping start {"error":"Visits to the same city can't overlap.","disabled":true}
PROBE desktop U5 panel disjoint start {"error":null,"disabled":false}
PROBE desktop U5 DB after Add visit "2026-03-14 2026-03-20"
PROBE desktop U5 lines after Add visit ["14 Mar 2026","20 Mar 2026"]
PROBE desktop adder-saved scrollWidth 1440
PROBE desktop U5 form two chips {"chips":2,"error":"A repeated city needs a separate date for every visit.","submit":true,"fonts":["14px","14px"]}
PROBE desktop form scrollWidth 1440
PROBE desktop U8 Apply panel {"stale":"1 visit date will be cleared","merge":"1 repeated visit will merge."}
PROBE desktop apply scrollWidth 1440
PROBE desktop U8 DB after Apply "Zqparis 2026-03-12..-"
TR1AY PROBE OK desktop
PROBE phone U2 lines [{"text":"Zqparis, France","date":"14–16 Mar 2026","stop":"1"},{"text":"Zqlyon, France","date":"17 Mar 2026","stop":"2"},{"text":"Zqparis, France","date":"22 Mar 2026","stop":"3"}]
PROBE phone U3 route "Route: 1 Zqparis, 2 Zqlyon, 3 Zqparis"
PROBE phone loop scrollWidth 390
PROBE phone U4 DB after remove "Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16"
PROBE phone U4 DB after Undo "Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16 | Zqparis 2026-03-22..-"
PROBE phone U5 panel blank start {"error":"A repeated city needs a separate date for every visit.","role":"alert","disabled":true,"font":"16px","height":44}
PROBE phone adder-blank scrollWidth 390
PROBE phone U5 panel overlapping start {"error":"Visits to the same city can't overlap.","disabled":true}
PROBE phone U5 panel disjoint start {"error":null,"disabled":false}
PROBE phone U5 DB after Add visit "2026-03-14 2026-03-20"
PROBE phone U5 lines after Add visit ["14 Mar 2026","20 Mar 2026"]
PROBE phone adder-saved scrollWidth 390
PROBE phone U5 form two chips {"chips":2,"error":"A repeated city needs a separate date for every visit.","submit":true,"fonts":["16px","16px"]}
PROBE phone form scrollWidth 390
PROBE phone U8 Apply panel {"stale":"1 visit date will be cleared","merge":"1 repeated visit will merge."}
PROBE phone apply scrollWidth 390
PROBE phone U8 DB after Apply "Zqparis 2026-03-12..-"
TR1AY PROBE OK phone
PNGs in /private/tmp/claude-501/s/565435732033/scratchpad/shots
```
PNGs (eight, full size) are in the session scratchpad, outside the repository. One phone shot (the repeat panel with the
undated sentence and the disabled Add visit) was shrunk with `sips -Z 900` and checked: nothing overflows at 390 px. The
adder case uses one bundled-list city offered by the search route; the probe never prints its name.

## Existing tests edited (spec "Existing tests that change")
- `apps/web/lib/travel/inlineEdit.test.ts`, `9. cities add`: `refuses a duplicate city with the sentence` became `refuses a
  repeat of a city without its own date with the repeat sentence` (R9: a listed city is another visit; without a start it is
  refused with the contract's undated sentence). `CITY_DUPLICATE` is still asserted (Undo keeps it).
- No hash was re-pinned anywhere. No contract test was edited.

## Palette
The new repeat panel, alert and merge sentence sit in `TripPlacesEdit.tsx`, `TripItemForm.tsx` and `TripDatesEdit.tsx`,
which use `gray-*` with `red-500` errors and `amber-600` warnings; the new markup follows those files exactly.

## Deviations and notes
1. R9 "sends the list with the copies as the user sees them" after a period blank: sending two undated copies would be
   refused by the contract's own request rule (R2), so the Add form's `createItemBody` (and `editItemBody`'s list) send the
   list merged by the same `cityMergePlan` the server runs (`sendableCities`), which is exactly what the merge notice
   announces. Asserted by TR1AY-U9. The inline Apply panel sends only the period (unchanged), so the server merges there.
2. R5 whole-list flag: "shown when ANY entry states true" is applied to STATED flags; with none stated the stored flag is kept.
   An entry that states false beside one that omits the key therefore hides the city (TR1AY-I11 asserts both cases).
3. The store answers a repeat it judges itself (cross-form after resolution, and on the ranges the keep rule would write) with
   the contract's exact sentence under `cities: `; the 23P01 backstop answers a fixed sentence combining both.
4. No ON CONFLICT exists on `trip_places` in the application code (grep), so CONTRACT.md to-do 1 needed no edit; city inserts
   stay a plain multi-row INSERT (to-do 2).


## Cycle 2 (G3 cycle 1 BLOCK B1, owner decision D6, nit N2, reviewer's R11 check)

### Changes
- B1: `apps/web/lib/travel/routeNumbers.ts` gains `repeatedCityLineKeys(cities)`. `routePlaceNumbers(stops, shown, bookends,
  repeated)` numbers a city in `repeated` ONLY under `placeVisitKey` (every visit that begins a stop, the first too), and
  `placeLineNumber(numbers, line, repeated)` reads such a line by its visit key alone, so a visit absorbed by the home bookend
  or merged into the stop before it shows no number. A city held once keeps the plain key (RN-1 to RN-5 unedited and green;
  TR1AY-U1 hashes unchanged). Callers: `apps/web/app/travel/[id]/page.tsx` (passes `repeatedCityLineKeys(trip.cities)`; the
  page only, no route file) and `apps/web/components/TripPlacesEdit.tsx`.
- D6: back-to-back visits with nothing between stay ONE stop (the existing S5 collapse is untouched); the earliest line carries
  the number, the later line shows none (follows from the visit-key-only reading).
- N2: `apps/web/lib/travel/inlineEdit.ts` `cityUndo` states no `onList` when other copies of the city remain (the server keeps
  their current flag); the removed copy's hidden snapshot is sent only when no copy remains (TR1am R8 unchanged).
- Tests: TR1AY-U3 expected numbers map now carries `city:country:FR:Zqparis@2026-03-14` for the first visit (was the plain
  key; my own new test, not an existing one). New: `TR1AY-U3 (G3 B1)` Car item with home = Zqparis (48.86/2.35), places
  Zqparis 14, Zqlyon 17, Zqparis 22, Zqmarseille 25: stops `1 Home, 2 Zqlyon, 3 Zqparis, 4 Zqmarseille, 5 Home`, Places
  lines `'', '2', '3', '4'`; `TR1AY-U3 (D6)` Zqparis 14, Zqparis 20, Zqlyon 22 untyped: two stops, lines `'1', '', '2'`;
  `TR1AY-U4 (G3 N2)` hidden repeated city, remove a copy, show via the eye, Undo: no entry states a flag (stays shown), and
  with no copy left the hidden snapshot still returns. TR1AY-I15 passes `repeatedCityLineKeys` too.
- Probe: new item L and an R11 section (below).

### Re-run acceptance commands
| # | Result |
|---|---|
| 1 | `exit=0` PASS |
| 3 | lint `exit=0`, 0 errors (same 5 pre-existing warnings) PASS |
| 4 | 81 passed, `exit=0` PASS |
| 7 | 63 passed, `exit=0` PASS |
| 8 | 423 passed, `exit=0` PASS |
| 10 | 74 passed, `exit=0` PASS |
| 13 | 244 files, 5414 tests, `exit=0` PASS (5408 + 6 new U tests) |
| 21 | build `exit=0` PASS |

#1
```
exit=0
```
#4
```
 Test Files  1 passed (1)
      Tests  81 passed (81)
exit=0
```
#7
```
 Test Files  1 passed (1)
      Tests  63 passed (63)
exit=0
```
#8
```
 Test Files  14 passed (14)
      Tests  423 passed (423)
exit=0
```
#10
```
 Test Files  1 passed (1)
      Tests  74 passed (74)
exit=0
```
#13
```
 Test Files  244 passed (244)
      Tests  5414 passed (5414)
exit=0
```
#21 (last line)
```
exit=0
```

### R11 probe (`node plan/tasks/TR1ay-repeat-city-visits/probe.mjs`, `exit=0`; the cycle-1 checks all re-passed)
A typed town of 44 characters (`Zqlongtownwithaveryveryverylongname Saint Zq`) five times on disjoint two-day ranges: the item
page, the repeat panel opened by the typed-town path of "+ Add place", and the Add form with five ranged chips of it.
```
PROBE desktop U2 lines [{"text":"Zqparis, France","date":"14–16 Mar 2026","stop":"1"},{"text":"Zqlyon, France","date":"17 Mar 2026","stop":"2"},{"text":"Zqparis, France","date":"22 Mar 2026","stop":"3"}]
PROBE desktop R11 item page lines ["10–11 Mar 2026","13–14 Mar 2026","16–17 Mar 2026","19–20 Mar 2026","22–23 Mar 2026"]
PROBE desktop r11-item scrollWidth 1440
PROBE desktop R11 repeat panel {"error":"A repeated city needs a separate date for every visit.","font":"14px"}
PROBE desktop r11-panel scrollWidth 1440
PROBE desktop R11 Add form five chips {"chips":5,"ends":5,"error":null,"fonts":["14px","14px","14px","14px","14px","14px","14px","14px","14px","14px"]}
PROBE desktop r11-form scrollWidth 1440
TR1AY PROBE OK desktop
PROBE phone U2 lines [{"text":"Zqparis, France","date":"14–16 Mar 2026","stop":"1"},{"text":"Zqlyon, France","date":"17 Mar 2026","stop":"2"},{"text":"Zqparis, France","date":"22 Mar 2026","stop":"3"}]
PROBE phone R11 item page lines ["10–11 Mar 2026","13–14 Mar 2026","16–17 Mar 2026","19–20 Mar 2026","22–23 Mar 2026"]
PROBE phone r11-item scrollWidth 390
PROBE phone R11 repeat panel {"error":"A repeated city needs a separate date for every visit.","font":"16px"}
PROBE phone r11-panel scrollWidth 390
PROBE phone R11 Add form five chips {"chips":5,"ends":5,"error":null,"fonts":["16px","16px","16px","16px","16px","16px","16px","16px","16px","16px"]}
PROBE phone r11-form scrollWidth 390
TR1AY PROBE OK phone
```
One phone shot (the Add form's five chips, with end fields) shrunk with `sips -Z 900` and checked: every chip and date field
inside the 390 px column.
