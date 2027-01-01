# TR1at-trip-flights — evidence (implementer)

## Toolchain prerequisites (T1–T8), measured 2027-01-01 before any implementation edit

The frozen contract files (`packages/contracts/tripFlights.ts`, `packages/contracts/index.ts`, the migration and
`db/schema.sql`) were already in the working tree from G1; every other file was as at HEAD `76615fb`.

| # | Command (abridged) | Measured |
|---|---|---|
| T1 | `npx tsc --version && npx eslint --version && npx vitest --version` | `Version 6.0.3`, `v10.12.0`, `vitest/5.0.3 darwin-arm64 node-v26.3.1` |
| T2 | `find … -flags +dataless \| head -1` | printed nothing |
| T3 | `find … -name '* 2.*' …` | only the two known copies: `packages/contracts/loyalty.test 2.ts`, `packages/contracts/loyalty 2.ts` |
| T4 | `command -v psql createdb dropdb && test -x …Chrome && ! lsof -i :3199 -i :9339` | all three found, Chrome present, ports free, exit 0 |
| T5 | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` | `1` |
| T6 | `rm -rf apps/web/.next/dev; test ! -e apps/web/.next/dev` | exit 0 |
| T7 | newest COMMITTED migration (`git ls-files migrations \| tail -1`) | `migrations/1795800000000_trip_city_on_list.sql`; `git show HEAD:db/schema.sql \| grep -c trip_flights` = `0`. (`ls migrations \| tail -1` already shows the frozen `1795900000000_trip_flights.sql` from G1, and the working-tree schema holds its 13 mentions.) |
| T8 | baselines, below | below |

### T8 baselines

Full unit suite, `npm run test -w @b8/web`, on the tree described above:

```
 Test Files  224 passed (224)
      Tests  4664 passed (4664)
exit=0
```

(`yearEndMoves.test.ts` is not in the unit config, so the 1st-of-the-month hold does not show here.)

Integration baseline (`DATABASE_URL=postgresql://localhost/b8_tr1at_throwaway npx vitest run --config
vitest.integration.config.mts app/api/v1/trips app/api/v1/travel app/api/v1/loyalty`, from `apps/web`, on a fresh
`b8_tr1at_throwaway` migrated up):

```
 Test Files  3 failed | 41 passed (44)
      Tests  55 failed | 619 passed (674)
exit=1
```

Failures per file (the known holds): `app/api/v1/travel/travelPage.test.ts` 32 and `app/api/v1/travel/travelYear.test.ts`
22 (H-TR1ae-a / H-TR1u-a / H-PL4-a, `cookies()` outside a request scope), `app/api/v1/loyalty/loyaltyRedemptions.test.ts` 1
(`T42e2-I9`, a "this year" test failing on 1 January). The full list of 55 failing test names is kept in the session
scratchpad and compared name for name at acceptance #11.

## P1 — the OurAirports snapshot (one fetch, before `--extract`)

Commands, run once from the session scratchpad (outside the repository):

```
curl -s https://api.github.com/repos/davidmegginson/ourairports-data/commits/main        # head of main: e47cce32ae8be0f132f3d74359b99f08858ae134
curl -sfL -o airports.csv https://raw.githubusercontent.com/davidmegginson/ourairports-data/e47cce32ae8be0f132f3d74359b99f08858ae134/airports.csv
shasum -a 256 airports.csv
```

`apps/web/lib/travel/AIRPORT_SOURCES.md` was written with the commit, the URL and the raw sha256 BEFORE the extract step
(the script refuses otherwise), then the extract sha256 and the row count were added:

| Value | Recorded |
|---|---|
| commit | `e47cce32ae8be0f132f3d74359b99f08858ae134` (committed 2027-01-01T02:53:15Z) |
| URL | `https://raw.githubusercontent.com/davidmegginson/ourairports-data/e47cce32ae8be0f132f3d74359b99f08858ae134/airports.csv` |
| raw file sha256 | `bf8933bd6a70797f04dd34ca8561f8381b061cf209ddbcabade0bac25552f565` |
| extract sha256 | `8f66d05586731d88a9332151bbdb6a0f0efa3d11fa9198576e2127c6ec51e0a9` |
| rows | `4577` |

```
$ node apps/web/scripts/buildAirports.mjs --extract <scratchpad>/ourairports/airports.csv
buildAirports: wrote scripts/data/ourAirports.json (4577 rows, 523614 bytes, sha256 8f66d05586731d88a9332151bbdb6a0f0efa3d11fa9198576e2127c6ec51e0a9)
$ node apps/web/scripts/buildAirports.mjs
buildAirports: wrote lib/travel/airportData.ts (4577 rows, 327547 bytes)
```

Counts of things: 4577 airports in the extract, 1169 `large_airport` and 3408 `medium_airport` rows, no duplicate IATA code
among kept rows of this snapshot, 120 kept rows with no municipality (their label falls back to the airport name);
`airportData.ts` is 327547 bytes (budget 600000). The World outline set the Route clips from has 226 entries (225 outlines plus
`otherLand`); the Europe fixture with one flight sends 56 clipped outlines, the US fixture 22, a lone SFO to CDG flight 80.

## Acceptance commands (final run, in order, all after the last code edit)

Every command was run literally from the repository root; the outputs below are verbatim (long outputs trimmed to the lines
shown, with the trimming stated). `ExperimentalWarning` lines from node and eslint's "Pages directory cannot be found"
notice are omitted.

### #1 — `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"` — PASS
```
exit=0
```

### #2 — eslint over the listed files (background) — PASS
```
exit=0
```
The same eslint run over the remaining new files (`TripFlightsEdit.tsx`, the seven new test files, `buildAirports.mjs`,
`giftSurfaceRegistry.ts`, `probe.mjs`) reported no problem either.

### #3 — `node apps/web/scripts/buildAirports.mjs --check; echo "exit=$?"` — PASS
```
buildAirports: airportData.ts matches a fresh generation (4577 rows, 327547 bytes); extract sha256 8f66d05586731d88a9332151bbdb6a0f0efa3d11fa9198576e2127c6ec51e0a9 as recorded
exit=0
```

### #4 — `npm run test -w @b8/web -- tripFlights.test.ts airportLookup.test.ts flightEdit.test.ts; echo "exit=$?"` — PASS
```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  3 passed (3)
      Tests  36 passed (36)
   Start at  13:48:34
   Duration  375ms (transform 61%, tests 21%, import 18%, worker 1%)
exit=0
```

### #5 — `npm run test -w @b8/web -- routeFlights.test.ts routeMapFlights.test.ts flightsUi.test.ts; echo "exit=$?"` — PASS
```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  3 passed (3)
      Tests  38 passed (38)
   Start at  13:48:34
   Duration  710ms (transform 47%, tests 29%, import 23%)
exit=0
```
Titles (same six files with `--reporter=verbose`, 74 passed, 0 failed, 0 skipped): TRF-C1 to TRF-C14 (plus TRF-C14b),
TRF-A1 to TRF-A10 (plus TRF-A10b), TRF-E1 to TRF-E10, TRF-S1 to TRF-S16, TRF-M1 to TRF-M12, TRF-U1 to TRF-U10.

### #6 — `npm run test -w @b8/web -- lib/travel lib/places lib/giftSurfaceWiring.test.ts; echo "exit=$?"` — PASS
```
 Test Files  52 passed (52)
      Tests  1144 passed (1144)
   Start at  13:48:36
   Duration  4.73s (tests 46%, import 34%, transform 18%, worker 1%)
    Isolate  52 workers spawned · ~146ms startup each (spawn + environment, per file)
             at least ~938ms faster with isolate: false — reuses workers across files instead of one per file
exit=0
```
No T8 hold falls in these paths; every TR1as RS/RM/RU case, map hash and form-markup pin passes unedited.

### #7 — `git diff -U0 HEAD -- '*.test.ts' '*.test.tsx' | grep -cE '^-[^-]'` — PASS
```
0
```

### #8 — untouched contracts, stores, geometry and package files — PASS
```
0
```

### #9 — migration up / down / up on `b8_tr1at_throwaway` — PASS
Trimmed to the TR1at migration markers, the three `psql` answers and the exit line (node-pg-migrate also prints every
earlier migration's UP marker and the SQL it runs):
```
### MIGRATION 1795900000000_trip_flights (UP) ###
Migrations complete!
t
### MIGRATION 1795900000000_trip_flights (DOWN) ###
Migrations complete!
t
### MIGRATION 1795900000000_trip_flights (UP) ###
Migrations complete!
t
exit=0
```

### #10 — `tripFlights.test.ts` integration — PASS
```
 Test Files  1 passed (1)
      Tests  24 passed (24)
   Start at  13:48:42
   Duration  1.35s (transform 42%, tests 29%, import 28%)
exit=0
```
Titles (verbose rerun): TRF-I1 to TRF-I24, 24 passed.

### #11 — trips, travel and loyalty integration — PASS (failures are exactly the T8 baseline)
```
 Test Files  3 failed | 42 passed (45)
      Tests  55 failed | 643 passed (698)
   Start at  13:48:44
   Duration  78.16s (tests 81%, import 16%, transform 3%)
    Isolate  45 workers spawned · ~104ms startup each (spawn + environment, per file)
             at least ~4.57s faster with isolate: false — reuses workers across files instead of one per file
exit=1
```
Failing files: `travelPage.test.ts` 32, `travelYear.test.ts` 22, `loyaltyRedemptions.test.ts` 1 — the same 55 test names as the
T8 baseline on the unedited tree (`diff` of the two sorted name lists is empty); 698 tests ran against 674 at baseline, the
24 new ones being TRF-I1 to TRF-I24; no file failed to load. The 55 names:
```
× ANDs the two filters
     × T42e2-I9: a typed hotel target shows against 42e1's counted nights this year, lapses in a later year, and is refused for anything else
     × adds a place and a member, then removes the member, then clears and restores the date
     × changes the figure with the year
     × counts the dated items starting in the year, never the undated one, whatever the who
     × creates an undated item with a place from the Add body, listed under Date unknown
     × deletes an item: its row, its pins and its chip counts go
     × draws Budget, Actual and the headline from the store's strings, and a gift-held charge changes neither for the recipient
     × draws a hollow pin only for a planned fact with no visited fact of the same member and place
     × draws and loads the roll-up of a chosen year, once
     × draws byte-identical outlines and pins whatever the year
     × draws exactly one Date unknown heading, after every dated row
     × draws no money block for an item with only places (no zero, no dash)
     × draws no roll-up and no error when the roll-up fails, and still lists
     × draws one filled pin per visited fact on the world map, the typed place at its parent
     × draws the home airports control on /travel when the settings load, and omits it when they throw
     × fills Japan for the two members who visited it and draws Texas on the US map
     × gives every option the request's tab, map and who, and its own year
     × has no roll-up and no rollup() call with no year
     × keeps A and B in 2087, in the unfiltered order, and never C, D or E
     × keeps A and C in 2086, and D alone in 2088
     × keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019
     × links every row to /travel/<id> and nothing to /trips or /places
     × lists a pending past-dated item on Upcoming in its own year only
     × lists a pending past-dated item on Upcoming with its answers, not on Past
     × lists a went item with a future period on Past, with no flag
     × lists every dated row, then one Date unknown heading over the undated, under All years
     × lists every item for Everyone, the memberless one included
     × lists only Cy's item under who=Cy, focuses the map and marks the chip
     × lists only the upcoming rows on the default tab, in the API order
     × lists the past rows by start, then the undated rows last, newest id first
     × lists the three-place, three-member item once
     × moves the item to Past and its pin from hollow to filled after the Yes body
     × never lists the undated E on Upcoming (A0: an undated item is Past)
     × offers 2021, 2020, 2019 on Past
     × offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
     × offers a colour another member holds as a disabled option, and the colour PATCH shows after a re-render
     × offers and selects a chosen year with nothing in it
     × offers only the focused person's years
     × redirects the four legacy tab values to /travel/miles and keeps the others
     × removes a pending item and its pins with Remove
     × renders 130 past items, none dropped
     × says Date unknown nowhere on Upcoming
     × says one red sentence for a failed map and still lists the items
     × says the empty sentence for Cy in 2088 and still draws the household roll-up
     × says the one sentence for an empty year, with the year in the select
     × says the red sentence, no empty sentence and no select when the list fails
     × shows no Date unknown heading and no undated row under a year
     × shows the answer's counts on the chips as literal text
     × shows the memberless E only for Everyone with All years (on Past)
     × ticks We already went on a future item: Past, and the pin from hollow to filled
     × treats an invalid, empty or repeated year as All years
     × treats who=1 as Everyone
     × treats who=999999 as Everyone
     × treats who=CYx as Everyone
```

### #12 — `npm run test -w @b8/web; echo "exit=$?"` — PASS
```
 Test Files  230 passed (230)
      Tests  4738 passed (4738)
   Start at  13:50:03
   Duration  16.09s (tests 50%, import 35%, transform 14%, worker 1%)
    Isolate  230 workers spawned · ~145ms startup each (spawn + environment, per file)
             at least ~4.61s faster with isolate: false — reuses workers across files instead of one per file
exit=0
```
No source-scan file timed out, so no rerun was needed. Baseline was 224 files and 4664 tests; the 6 new unit files add 74.

### #13 — importers of `airportData` — PASS
```
apps/web/lib/travel/airportLookup.ts
```

### #14 — client files reaching the airport data — PASS
```
0
```
The production build's client chunks (`apps/web/.next/static`) do not contain the HNL airport name either (grep count 0).

### #15 — no network call in the generator, lookup, data or store — PASS
```
exit=0
```

### #16 — source rules — PASS, with a note
```
grep: apps/web/app/api/v1/trips/[id]/flights: Is a directory
exit=0
```
Note for the reviewer: as written, #16 passes the route DIRECTORY to `grep` without `-r`, so grep reports "Is a directory"
and scans none of the route files (the `!` still yields exit 0). The same pattern with `grep -rnE` over the same five paths
also exits 0 (no match), run separately and recorded here: `exit=0`. TRF-U8 asserts the same rules over the four route
files.

### #17 — no skipped, todo or only test — PASS
```
exit=0
```
`git diff` does not show untracked files; a grep of the seven new (untracked) test files for `.skip`, `.todo` and `.only`
found nothing either.

### #18 — `wc -c < apps/web/lib/travel/airportData.ts` — PASS
```
327547
```

### #19 — deleted lines in the three route files — REVIEWED
```
13
```
Each deleted line and the rule that replaced it (`routeMap.ts` has no deleted line; every change there is an addition):

| File | Deleted line | Replaced by |
|---|---|---|
| `TripRouteMap.tsx` | the one-line `map.arcs.map(…)` that drew every arc as `<path data-route-arc d>` | D5: the same `<path>` for a place arc, plus `data-route-flight` and the dash on a flight arc (flightless markup byte-identical, TRF-M1) |
| `routeStops.ts` | `import { placeFlag } from '@/lib/places/flag';` | the same import widened with `countryFlag` (DQ13 airport flag) |
| `routeStops.ts` | the doc line and the type of `kind` (`PlaceKind \| 'city'`) and the doc line of `code` | S1 (c): `kind` gains `'airport'`, `code` holds the IATA code for an airport |
| `routeStops.ts` | the doc line of `usKind` | F1 as amended: the doc names the airport rule (ISO `US`) |
| `routeStops.ts` | the two doc lines of `routeStops` and its signature line | S4 as amended: a third, optional `flights` parameter (default `[]`) |
| `routeStops.ts` | `const stops … let lastKey …`, `if (cand === undefined) continue;`, `if (key === lastKey) continue;` | S4/S5 as amended: the candidates are gathered first (unchanged order when there is no flight), then the same collapse, which now carries `flightIn` of the first and `flightOut` of the last merged stop |

### #20 — the contract files in the diff — PASS
(after `git add -N` of the four files, as the spec states)
```
db/schema.sql
migrations/1795900000000_trip_flights.sql
packages/contracts/index.ts
packages/contracts/tripFlights.ts
```

### #21 — `rm -rf apps/web/.next/dev && npm run build -w @b8/web; echo "exit=$?"` — PASS
Trimmed to the listed routes this task adds or touches and the exit line:
```
├ ƒ /api/v1/trips/[id]/flights
├ ƒ /api/v1/trips/[id]/flights/[flightId]
├ ƒ /api/v1/trips/[id]/flights/attach
├ ƒ /api/v1/trips/[id]/flights/candidates
├ ƒ /travel/[id]
exit=0
```

### #22 — `rm -rf apps/web/.next/dev && node plan/tasks/TR1at-trip-flights/probe.mjs; echo "exit=$?"` — PASS
Every `PROBE` line, verbatim (100 checks, PF-1 to PF-16 at 1440 px and at 390 px touch + standalone; PF-11 is measured once
over HTTP and PF-13's failure half is TRF-U6):
```
PROBE http PF-11 weight {"status":[200,200,200],"bytes":{"full":179664,"bare":43060,"foxtrot":195277},"routeSection":57593,"flightsSection":7980,"foxtrotFlightsSection":16732,"foxtrotRows":6,"diff":136604,"bareHasRoute":false,"hnlName":false,"hnlCity":false,"code":false}
PROBE desktop PF-1 order {"n":1,"route":true,"afterPlaces":true,"beforeRoute":true,"heading":"FLIGHTS"}
PROBE desktop PF-1 rows [{"id":10,"kind":"typed","text":"1 Jun 2087 SFO → CDG + flight no. San Francisco → Paris (Roissy-en-France, Val-d'Oise)","inputs":0,"edits":4,"detach":false,"remove":true},{"id":12,"kind":"linked","text":"5 Jun 2087 CDG → FCO ZQ 7 From Nights & Miles Paris (Roissy-en-France, Val-d'Oise) → Rome Detach","inputs":0,"edits":0,"detach":true,"remove":false},{"id":11,"kind":"typed","text":"10 Jun 2087 FCO → SFO + flight no. Rome → San Francisco","inputs":0,"edits":4,"detach":false,"remove":true}]
PROBE desktop PF-2 legend {"legend":["1 1 🇺🇸 SFO · San Francisco 1 Jun 2087","2 2 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 1 Jun 2087","3 3 🇫🇷 Zqlyon, France 3 Jun 2087","4 4 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 5 Jun 2087","5 5 🇮🇹 FCO · Rome 5 Jun 2087","6 6 🇺🇸 SFO · San Francisco 10 Jun 2087"],"label":"Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO"}
PROBE desktop PF-3 marks {"frame":"world","label":"Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO","dots":["1,6","2,4",null,null],"arcs":["flight","place","place","flight","flight"],"dashed":3,"planes":3,"dirs":2,"dirOnFlight":0}
PROBE desktop PF-9 geometry {"dot":23.89,"plane":13.87,"svg":480,"iw":1440,"sw":1440}
PROBE desktop PF-16 shot alpha-flights-route "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1at-shots-7sGp51/desktop-alpha-flights-route.png"
PROBE desktop PF-4 Bravo {"frame":"world","label":"Route: 1 CDG, 2 FCO, 3 Zqrome","dots":[null,null,null],"arcs":["flight","place"],"dashed":1,"planes":1,"dirs":1,"dirOnFlight":0,"legend":["1 1 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 2 Jul 2087","2 2 🇮🇹 FCO · Rome 2 Jul 2087","3 3 🇮🇹 Zqrome, Italy 2 Jul 2087"]}
PROBE desktop PF-4 Charlie {"frame":"us","label":"Route: 1 ORD, 2 DEN, 3 Zqchi","dots":[null,null,null],"arcs":["flight","place"],"dashed":1,"planes":1,"dirs":1,"dirOnFlight":0,"attach":false,"add":true}
PROBE desktop PF-4 Delta {"frame":"world","label":"Route: 1 CDG, 2 Zqnice","dots":[null,null],"arcs":["place"],"dashed":0,"planes":0,"dirs":1,"dirOnFlight":0,"rows":[{"id":15,"kind":"typed","text":"1 Sep 2087 ZQX → CDG + flight no. ZQX → Paris (Roissy-en-France, Val-d'Oise)","inputs":0,"edits":4,"detach":false,"remove":true}]}
PROBE desktop PF-4 Echo {"frame":"world","label":"Route: 1 YYZ, 2 ORD","dots":[null,null],"arcs":["flight"],"dashed":1,"planes":1,"dirs":0,"dirOnFlight":0}
PROBE desktop PF-8 refusals {"refusals":[{"o":"cdg","dst":"CDG","car":"","shown":"The two airports must differ."},{"o":"CD","dst":"FCO","car":"","shown":"An airport is three letters."},{"o":"CDG","dst":"NCE","car":"ZQ","shown":"Add the airline and the flight number together, or neither."}],"requests":0,"typedUpper":"CDG"}
PROBE desktop PF-5 added {"posts":[{"method":"POST","path":"/api/v1/trips/3/flights","body":"{\"date\":\"2087-06-04\",\"origin\":\"CDG\",\"destination\":\"NCE\",\"carrier\":\"ZQ\",\"flightNumber\":\"12\"}","status":201}],"added":{"id":17,"kind":"typed","text":"4 Jun 2087 CDG → NCE ZQ 12 Paris (Roissy-en-France, Val-d'Oise) → Nice, Alpes-Maritimes","inputs":0,"edits":4,"detach":false,"remove":true},"marker":true}
PROBE desktop PF-5 patch [{"method":"PATCH","path":"/api/v1/trips/3/flights/17","body":"{\"carrier\":\"DL\"}","status":200}]
PROBE desktop PF-6 undo {"dels":[{"method":"DELETE","path":"/api/v1/trips/3/flights/17","body":null,"status":200}],"undoPost":[{"method":"POST","path":"/api/v1/trips/3/flights","body":"{\"date\":\"2087-06-04\",\"origin\":\"CDG\",\"destination\":\"NCE\",\"carrier\":\"DL\",\"flightNumber\":\"12\"}","status":201}]}
PROBE desktop PF-6 detach {"detach":[{"method":"DELETE","path":"/api/v1/trips/3/flights/12","body":null,"status":200}],"undoAfterDetach":false,"legIds":[2,3],"legRow":"booked"}
PROBE desktop PF-7 offered {"offered":[2,3],"L1":2,"L2":3,"L3":4,"L4":5}
PROBE desktop PF-10 layout {"sw":1440,"iw":1440,"undo":true,"add":true,"attach":true,"minH":20,"short":[{"tag":"BUTTON","h":20,"name":"1 Jun 2087"},{"tag":"BUTTON","h":20,"name":"SFO"},{"tag":"BUTTON","h":20,"name":"CDG"},{"tag":"BUTTON","h":20,"name":"Add airline and flight number"},{"tag":"BUTTON","h":20,"name":"Remove flight SFO to CDG"},{"tag":"BUTTON","h":20,"name":"Detach"},{"tag":"BUTTON","h":20,"name":"10 Jun 2087"},{"tag":"BUTTON","h":20,"name":"FCO"},{"tag":"BUTTON","h":20,"name":"SFO"},{"tag":"BUTTON","h":20,"name":"Add airline and flight number"},{"tag":"BUTTON","h":20,"name":"Remove flight FCO to SFO"},{"tag":"BUTTON","h":20,"name":"Undo"},{"tag":"INPUT","h":30,"name":""},{"tag":"INPUT","h":30,"name":null},{"tag":"INPUT","h":30,"name":null},{"tag":"INPUT","h":30,"name":null},{"tag":"INPUT","h":30,"name":null},{"tag":"BUTTON","h":32,"name":"Add flight"},{"tag":"BUTTON","h":20,"name":"Done"},{"tag":"BUTTON","h":20,"name":"Attach"},{"tag":"BUTTON","h":20,"name":"Done"}],"minFont":14,"visible":[true,true,true]}
PROBE desktop PF-15 period edit {"periodPatch":200,"before":[10,19,11],"after":[10,19,11],"label":"Route: 1 SFO, 2 CDG, 3 FCO, 4 SFO, 5 Zqlyon"}
PROBE desktop PF-12 requests {"total":229,"foreign":[]}
PROBE desktop PF-14 delete {"del":200,"flights":0,"legs":2,"milesListsLeg":true}
PROBE desktop OK
PROBE phone PF-1 order {"n":1,"route":true,"afterPlaces":true,"beforeRoute":true,"heading":"FLIGHTS"}
PROBE phone PF-1 rows [{"id":20,"kind":"typed","text":"1 Jun 2087 SFO → CDG + flight no. San Francisco → Paris (Roissy-en-France, Val-d'Oise)","inputs":0,"edits":4,"detach":false,"remove":true},{"id":22,"kind":"linked","text":"5 Jun 2087 CDG → FCO ZQ 7 From Nights & Miles Paris (Roissy-en-France, Val-d'Oise) → Rome Detach","inputs":0,"edits":0,"detach":true,"remove":false},{"id":21,"kind":"typed","text":"10 Jun 2087 FCO → SFO + flight no. Rome → San Francisco","inputs":0,"edits":4,"detach":false,"remove":true}]
PROBE phone PF-2 legend {"legend":["1 1 🇺🇸 SFO · San Francisco 1 Jun 2087","2 2 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 1 Jun 2087","3 3 🇫🇷 Zqlyon, France 3 Jun 2087","4 4 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 5 Jun 2087","5 5 🇮🇹 FCO · Rome 5 Jun 2087","6 6 🇺🇸 SFO · San Francisco 10 Jun 2087"],"label":"Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO"}
PROBE phone PF-3 marks {"frame":"world","label":"Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO","dots":["1,6","2,4",null,null],"arcs":["flight","place","place","flight","flight"],"dashed":3,"planes":3,"dirs":2,"dirOnFlight":0}
PROBE phone PF-9 geometry {"dot":17.79,"plane":10.33,"svg":358,"iw":390,"sw":390}
PROBE phone PF-16 shot alpha-flights-route "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1at-shots-7sGp51/phone-alpha-flights-route.png"
PROBE phone PF-4 Bravo {"frame":"world","label":"Route: 1 CDG, 2 FCO, 3 Zqrome","dots":[null,null,null],"arcs":["flight","place"],"dashed":1,"planes":1,"dirs":1,"dirOnFlight":0,"legend":["1 1 🇫🇷 CDG · Paris (Roissy-en-France, Val-d'Oise) 2 Jul 2087","2 2 🇮🇹 FCO · Rome 2 Jul 2087","3 3 🇮🇹 Zqrome, Italy 2 Jul 2087"]}
PROBE phone PF-4 Charlie {"frame":"us","label":"Route: 1 ORD, 2 DEN, 3 Zqchi","dots":[null,null,null],"arcs":["flight","place"],"dashed":1,"planes":1,"dirs":1,"dirOnFlight":0,"attach":false,"add":true}
PROBE phone PF-4 Delta {"frame":"world","label":"Route: 1 CDG, 2 Zqnice","dots":[null,null],"arcs":["place"],"dashed":0,"planes":0,"dirs":1,"dirOnFlight":0,"rows":[{"id":25,"kind":"typed","text":"1 Sep 2087 ZQX → CDG + flight no. ZQX → Paris (Roissy-en-France, Val-d'Oise)","inputs":0,"edits":4,"detach":false,"remove":true}]}
PROBE phone PF-4 Echo {"frame":"world","label":"Route: 1 YYZ, 2 ORD","dots":[null,null],"arcs":["flight"],"dashed":1,"planes":1,"dirs":0,"dirOnFlight":0}
PROBE phone PF-8 refusals {"refusals":[{"o":"cdg","dst":"CDG","car":"","shown":"The two airports must differ."},{"o":"CD","dst":"FCO","car":"","shown":"An airport is three letters."},{"o":"CDG","dst":"NCE","car":"ZQ","shown":"Add the airline and the flight number together, or neither."}],"requests":0,"typedUpper":"CDG"}
PROBE phone PF-5 added {"posts":[{"method":"POST","path":"/api/v1/trips/8/flights","body":"{\"date\":\"2087-06-04\",\"origin\":\"CDG\",\"destination\":\"NCE\",\"carrier\":\"ZQ\",\"flightNumber\":\"12\"}","status":201}],"added":{"id":27,"kind":"typed","text":"4 Jun 2087 CDG → NCE ZQ 12 Paris (Roissy-en-France, Val-d'Oise) → Nice, Alpes-Maritimes","inputs":0,"edits":4,"detach":false,"remove":true},"marker":true}
PROBE phone PF-5 patch [{"method":"PATCH","path":"/api/v1/trips/8/flights/27","body":"{\"carrier\":\"DL\"}","status":200}]
PROBE phone PF-6 undo {"dels":[{"method":"DELETE","path":"/api/v1/trips/8/flights/27","body":null,"status":200}],"undoPost":[{"method":"POST","path":"/api/v1/trips/8/flights","body":"{\"date\":\"2087-06-04\",\"origin\":\"CDG\",\"destination\":\"NCE\",\"carrier\":\"DL\",\"flightNumber\":\"12\"}","status":201}]}
PROBE phone PF-6 detach {"detach":[{"method":"DELETE","path":"/api/v1/trips/8/flights/22","body":null,"status":200}],"undoAfterDetach":false,"legIds":[6,7],"legRow":"booked"}
PROBE phone PF-7 offered {"offered":[6,7],"L1":6,"L2":7,"L3":8,"L4":9}
PROBE phone PF-10 layout {"sw":390,"iw":390,"undo":true,"add":true,"attach":true,"minH":44,"short":[],"minFont":16,"visible":[true,true,true]}
PROBE phone PF-15 period edit {"periodPatch":200,"before":[20,29,21],"after":[20,29,21],"label":"Route: 1 SFO, 2 CDG, 3 FCO, 4 SFO, 5 Zqlyon"}
PROBE phone PF-12 requests {"total":228,"foreign":[]}
PROBE phone PF-14 delete {"del":200,"flights":0,"legs":2,"milesListsLeg":true}
PROBE phone OK
PNGs in /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1at-shots-7sGp51
PROBE OK 100 checks
exit=0
```
The two PNGs were shrunk with `sips -Z 900` before one was read (the 390 px one): Flights rows, Detach on the linked row, ×
on the typed rows, the Route with dashed flight arcs and planes (the westward return plane drawn mirrored, nose west) and the
six-row legend; nothing wider than the viewport. The full-size files stay in the temporary directory named above.

## The Alpha fixture: hand-derived against derived

| | Hand-derived (SPEC probe section) | Derived (TRF-S16, TRF-M2, PF-2, PF-3) |
|---|---|---|
| Stops | 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO (FCO collapsed) | `Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO` |
| Dots | `1,6`, `2,4`, `3`, `5` | `["1,6","2,4",null,null]` (single-number dots carry no `data-stops`) |
| Arcs | flight, place, place, flight, flight | `["flight","place","place","flight","flight"]` |
| Marks | 3 planes, 2 chevrons | 3 `data-route-plane`, 2 `data-route-dir`, 0 chevrons on a flight arc |
| Roles | SFO out 1; CDG in 1; CDG out 2; FCO in 2 and out 3; SFO in 3 | `[[null,1],[1,null],[null,null],[null,2],[2,3],[3,null]]` |

## Byte counts (F5, PF-11)

Section markup, UTF-8 bytes, rendered from the TR1as fixtures with the REAL airport table's labels (measured with a scratch
render, not committed):

| Fixture | Flightless | With one in-crop flight | Difference | Budget |
|---|---|---|---|---|
| Europe (Paris, Lyon, Rome; + CDG to FCO) | 41291 | 43264 | 1973 | at most 60000, and flightless + 2000 |
| US (Chicago, Denver, Austin; + DEN to MCI) | 22957 | 24906 | 1949 | at most 60000, and flightless + 2000 |
| SFO to CDG alone (world frame) | — | 49747 | — | whole-world sum 482626 + 4000 + 2000 |

The Europe difference was 2008 bytes (over by 8) before the plane glyph's path was rewritten with relative steps and the
plane group's `stroke-linejoin` dropped; OurAirports names CDG's municipality at length ("Paris (Roissy-en-France,
Val-d'Oise)"), which is what pushed it over. No number in the spec was changed. TRF-M8 asserts the budget both against the
same stops without roles and against the places alone, with fabricated and with real labels.

Page weight over HTTP (PF-11, the `PROBE http PF-11 weight` line above): the Alpha page is 179664 bytes with flights and the
city, 43060 bytes with both removed (no Route), so the difference is 136604 bytes against the 140000 budget (final run;
the margin is thin, about 2.4 %). The Route section of Alpha (a world-frame crop from SFO to FCO) is 57593 bytes of raw
HTML; its Flights section 7980. The Flights section with
six typed flights (`ZQRM Foxtrot`) is 16732 bytes against the 25000 budget. The HNL name and city do not appear.

## Interpretations and deviations (each stated, none silent)

1. **Window on PATCH.** A typed flight's date is checked against the item's window only when the PATCH carries `date`.
   The other keys of a flight stranded outside a later period (DQ3) stay editable. The cross-field rules (airports differ,
   airline and number together) are always checked on the merged flight. TRF-I8, TRF-I23 and TRF-E10 cover both halves.
2. **Attach refusals the spec does not name.** An unknown leg id is the one 404 body (an id refusal). A cancelled leg is
   400 `INVALID_INPUT` with the trips' generic "The request is not valid." (the spec fixes no sentence for it). PATCH of a
   linked flight is the same generic 400. The cap of 25 candidates is a listing cap: attach does not re-check that a leg
   is among the first 25, only the rules that make a leg a candidate (booked, on no item, in the window).
3. **Body refusals answer the fixed sentence alone.** The trips' `bodyOf` prefixes the message with the field path
   ("origin: …"). The flights routes use a local `flightBodyOf` (in `app/api/v1/trips/[id]/flights/flightResponses.ts`,
   not a route) that answers the first issue's message alone, so the body is exactly the contract's sentence. An unknown key
   answers zod's own "Unrecognized key: …" message, which names the key the caller sent, not a value.
4. **TRF-M7.** A flight from near SFO to near CDG crops. It does not reach the whole-frame case the spec's example
   expects: about a third of the 960-unit frame, times 1.3, is under the frame. The test asserts the real crop, computed
   from the projection, with both airports inside. It uses HNL to CDG to SYD for the whole frame with its 3 % margin. This
   is the same situation TR1as RM-4 documented.
5. **TRF-M1 snapshot form.** The pre-change models are embedded as sha256 of the model without `box`, plus the markup's
   sha256 and length. `box` holds unrounded floats that could differ in the last bit across platforms (the PL6 A4 CI
   failure). They were captured on HEAD `76615fb` before any edit to `routeMap.ts`.
6. **Page keeps the TR1as lines verbatim.** RU-4 and RU-5 pin three exact lines of `page.tsx`. To keep them unedited, the page
   destructures the city points as `cityPoints`, sets `routePoints` to `undefined` when EITHER read failed (DQ17), and binds a
   local `routeStops` that passes the resolved flights to the shared derivation (imported as `deriveRouteStops`). The item
   period for the Flights section comes from `flightPeriodOf(trip)` (in `flightEdit.ts`), because `travelUndatedUi.test.ts`
   forbids `trip.start` in the page.
7. **Acceptance #16 does not recurse** into the route directory (see #16 above); the recursive variant was run and passes.
8. **PF-6 "leg still in Nights & Miles (API read)"** reads the candidates route after the detach (the leg is listed again, so
   it exists and is booked) plus a `psql` state read. PF-14 reads the `/travel/miles?tab=trips` page for the two airports
   and counts the legs in the database. No loyalty flights GET route exists.
9. **Palette.** The Flights section follows the trip page's grays (`gray-*`), as `TripRouteMap` and `TripPlacesEdit` do;
   no `slate-*` mixed in beyond the route's existing slate-700 hex.
10. **The place line under a flight row** uses the airport's city, else its name (DQ13's fallback). For an unknown code it
    shows the code (`ZQX → Paris …`).

## Existing tests touched

None. Acceptance #7 prints `0`. The new cases live in seven new test files.

## Files

New: `packages/contracts/tripFlights.test.ts`; `apps/web/scripts/buildAirports.mjs`, `apps/web/scripts/data/ourAirports.json`,
`apps/web/lib/travel/airportData.ts` (generated), `apps/web/lib/travel/airportLookup.ts`, `apps/web/lib/travel/airportLookup.test.ts`,
`apps/web/lib/travel/AIRPORT_SOURCES.md`; `apps/web/lib/travel/routeFlights.test.ts`; `apps/web/lib/places/routeMapFlights.test.ts`;
`apps/web/components/TripFlights.tsx`, `apps/web/components/TripFlightsEdit.tsx`; `apps/web/lib/travel/flightEdit.ts`,
`apps/web/lib/travel/flightEdit.test.ts`, `apps/web/lib/travel/flightsUi.test.ts`; `apps/web/lib/tripFlightsStore.ts`;
`apps/web/app/api/v1/trips/[id]/flights/route.ts`, `…/flights/[flightId]/route.ts`, `…/flights/attach/route.ts`,
`…/flights/candidates/route.ts`, `…/flights/flightResponses.ts`; `apps/web/app/api/v1/trips/tripFlights.test.ts`;
`plan/tasks/TR1at-trip-flights/probe.mjs`; this file.

Edited: `apps/web/lib/travel/routeStops.ts`, `apps/web/lib/places/routeMap.ts`, `apps/web/components/TripRouteMap.tsx`,
`apps/web/app/travel/[id]/page.tsx`, `apps/web/lib/giftSurfaceRegistry.ts` (four `no-transaction-data` entries).

Frozen at G1 and not edited here: `packages/contracts/tripFlights.ts`, `packages/contracts/index.ts`,
`migrations/1795900000000_trip_flights.sql`, `db/schema.sql`. Acceptance #20 ran `git add -N` on those four, as the spec says;
nothing was committed.
