# PL4-travel-cities — evidence bundle (implementer, G2 target)

Written by the implementer on 2026-12-29. Every acceptance command of SPEC.md #1 to #25 was run by the implementer from the
repo root under `bash`, with `U=postgresql://localhost/b8_pl4_throwaway`, on the final tree. Output below is literal, with
three kinds of line removed for length only and said so where it happens: the application's own JSON log lines (`{...}`,
from the auth handlers the integration suites drive), Node's experimental-feature warnings, and passing-test lines (`✓`)
of the whole-suite runs. Nothing was committed.

## Result table

| # | Command (short) | Result |
|---|---|---|
| 1 | web tsc | PASS `exit=0` |
| 2 | contracts tsc non-test errors | PASS `0` |
| 3 | `npm run lint` | PASS `exit=0` (0 errors, 5 pre-existing warnings in files this task does not touch) |
| 4 | four contract test files | PASS 4 files, 454 tests (the contract files were written at G1; untouched here) |
| 5 | `cityList.test.ts` | PASS 23 tests (at least 18 required) |
| 6 | `geocode.test.ts` | PASS 38 tests (at least 35 required), every case on a stub fetch, injected timer and clock |
| 7 | `cityPins.test.ts` + `travelCitiesUi.test.ts` | PASS 30 tests together (at least 30 required) |
| 8 | generator `--check` | PASS `exit=0` |
| 9 | fresh DB, migrate up | PASS `up=0`, `1794900000000_trip_cities` |
| 10 | Block A | PASS, exactly the expected lines |
| 11 | Block B | PASS, exactly the expected lines |
| 12 | two new integration files | PASS 2 files, 32 tests (at least 30 required) |
| 13 | whole tier-2 suite | **FAIL `exit=1`: 7 failed, 848 passed, all 7 in `travelYear.test.ts`, PRE-EXISTING** (the same 7 fail on clean HEAD `a55cacb`, proof below) |
| 14 | whole unit suite | **FAIL `exit=1`: 1 failed, 2892 passed** — `travelYearUi.test.ts` TY-W7 "leaves the map component untouched", a `git status` check that `components/PlacesMap.tsx` and `lib/travel/travelMap.ts` are unmodified in the WORKING TREE. This task must modify both (SPEC R16, R14). It passes once the work is committed; it cannot pass before. Not edited (not one of the edit classes the scope guard allows) |
| 15 | `giftSurfaceWiring.test.ts` | PASS 13 tests |
| 16 | registry grep | PASS `1` |
| 17 | geocoder host in one non-test file | PASS `1` |
| 18 | client importers of list/geocoder/cache | PASS `0` |
| 19 | dependency diff | PASS `0` |
| 20 | untouched files | PASS `exit=0` |
| 21 | owner's towns / contact in the seven new test files | PASS `exit=1` |
| 22 | currency-looking figure in modified tracked files | **FAIL as written: `226`** — see "Acceptance #22" below: every hit is an SQL parameter placeholder (`$1`, `$2`) or a fixture that was already in the file at HEAD; none is a money figure. A spec defect, reported, not worked around |
| 23 | `npm run build` | PASS `exit=0` |
| 24 | `pointer: coarse` rule | PASS `1` (`globals.css` untouched) |
| 25 | `stubGlobal('fetch'` in the integration file | PASS `2` (at least 1 required) |

## Acceptance #1 and #2
```
=== #1
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0

=== #2
$ (cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)
       0
```

## Acceptance #3 (tail of the output)
```
$ npm run lint; echo "exit=$?"
/Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/digest.ts
  202:7  warning  'GREEN_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u  @typescript-eslint/no-unused-vars
  204:7  warning  'RED_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u    @typescript-eslint/no-unused-vars

/Users/andreianpilogov/Documents/b8/app/apps/web/public/sw.js
  1:1  warning  Unused eslint-disable directive (no problems were reported from 'no-restricted-globals')

/Users/andreianpilogov/Documents/b8/app/apps/web/scripts/seed-demo.mjs
  457:17  warning  'pid' is assigned a value but never used. Allowed unused elements of array destructuring must match /^_/u  @typescript-eslint/no-unused-vars

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```

## Acceptance #4 to #11 (Block A and Block B included)
```
=== #4
$ (cd apps/web && npx vitest run ../../packages/contracts/travelCities.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/places.test.ts); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  4 passed (4)
      Tests  454 passed (454)
   Start at  16:21:50
   Duration  286ms (transform 50%, import 33%, tests 15%, worker 2%)

exit=0

=== #5
$ (cd apps/web && npx vitest run lib/places/cityList.test.ts); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  23 passed (23)
   Start at  16:21:51
   Duration  392ms (tests 54%, transform 27%, import 19%, worker 1%)

exit=0

=== #6
$ (cd apps/web && npx vitest run lib/places/geocode.test.ts); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  38 passed (38)
   Start at  16:21:52
   Duration  266ms (transform 52%, import 25%, tests 22%, worker 1%)

exit=0

=== #7
$ (cd apps/web && npx vitest run lib/places/cityPins.test.ts lib/places/travelCitiesUi.test.ts); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  2 passed (2)
      Tests  30 passed (30)
   Start at  16:21:53
   Duration  614ms (transform 45%, tests 28%, import 26%)

exit=0

=== #8
$ node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"
buildPlacesMap: city list 3078 records; US records 281 kept, 0 dropped with no derivable state (0 placed on the nearest state within 15 km)
buildPlacesMap: mapWorld.ts, mapUs.ts, mapWorldCities.ts, mapUsCities.ts and cityList.ts match a fresh generation (world 189 outlines, US 51; cities by level world 27/116/316/1179, US 14/49/140/247; projection agreement 4.0e-13)
(node:94212) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/packages/contracts/placesCatalog.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/packages/contracts/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:94212) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/apps/web/lib/places/projection.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/apps/web/package.json.
exit=0

=== #9
$ dropdb --if-exists b8_pl4_throwaway; createdb b8_pl4_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"; psql -d b8_pl4_throwaway -Atc "select name from pgmigrations order by id desc limit 1"
up=0
1794900000000_trip_cities

=== #10 (Block A)
1 1 1 1 1 1 1 1 1 1 1 
0 1 0 
2
cache_found_no_coords=1
cache_nomatch_with_coords=1
cache_ok=0
cache_dup=1

=== #11 (Block B)
down=0
1
0
t
1
city_after_down=1
up=0
1
```
Block A and Block B commands are SPEC.md's verbatim, saved to two scratch scripts and run with `bash` directly after #9 on
the same database.

## Acceptance #12 (with the stub call log)
The `STUB-CALL` lines are the integration suite's fetch trap: one line per outbound call, the case id, the parent and the
query keys. Call counts per case: I3 1, I4 0, I5 0, I6 1 (second save and PATCH 0), I7 4 (503, re-save, timeout, re-save),
I8 1, I9 exactly 3 (Zqone, Zqtwo, Zqthree, in request order), I10 1 (two concurrent creates), I13 1 (the unresolved Ohio
town), I19 3, I22 3; I1, I1b, I2, I11, I12, I14 to I18, I20 make 0 (each case also asserts its own count).
```
=== #12
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/travelCities.test.ts app/api/v1/travel/citySearch.test.ts); echo "exit=$?"
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
STUB-CALL I3 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I6 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I8 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I10 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I13 parent=Ohio keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=California keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=il keys=accept-language,addressdetails,city,countrycodes,format,limit
STUB-CALL total 18
 Test Files  2 passed (2)
      Tests  32 passed (32)
   Start at  16:22:04
   Duration  20.04s (tests 97%, import 2%, transform 1%)
exit=0
```
The database was dropped and re-created with `node-pg-migrate up` before #12 (Block A/B leave rows behind).

## Acceptance #13 (failures and summary; passing-test lines removed)
```
=== #13
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 ❯ app/api/v1/travel/travelYear.test.ts (22 tests | 7 failed) 921ms
   ❯ TY-P4: the Year select offers the open tab's years (5)
     × offers 2088, 2087, 2086 on Upcoming with All selected, and no past year 17ms
     × offers 2021, 2020, 2019 on Past 12ms
     × offers and selects a chosen year with nothing in it 12ms
     × offers only the focused person's years 11ms
     × gives every option the request's tab, map and who, and its own year 8ms
   ❯ TY-P6: who and year compose; the roll-up ignores who (3)
     × says the empty sentence for Cy in 2088 and still draws the household roll-up 16ms
   ❯ TY-P7: an empty year is not a failed load (3)
     × says the one sentence for an empty year, with the year in the select 12ms
STUB-CALL I3 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I6 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I8 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I10 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I13 parent=Ohio keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=California keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=il keys=accept-language,addressdetails,city,countrycodes,format,limit
STUB-CALL total 18
T42c2-I10 loopback connections: 1
p41c C9 lock observations:
C9(a) backend waiting (Lock/transactionid) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE
C9(b) backend waiting (Lock/transactionid) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE
C9(c) backend waiting (Lock/transactionid) on: SELECT g.id, to_char(g.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') AS created_at, (g.created_at::date)::text AS created_date, g.state, g.amount::text AS amount, g.merchant, g.account_id, g.window_start::text AS window_start, g.window_end::text AS window_end, g.reveal_date::text AS reveal_date, CURRENT_DATE::text AS today FROM gifts g WHERE g.id = $1 AND g.giver_user_id = $2 FOR UPDATE
C9(d) iteration 0: backend waiting (Lock/tuple) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE | backend waiting (Lock/transactionid) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE
C9(d) iteration 5: backend waiting (Lock/transactionid) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE | backend waiting (Lock/tuple) on: SELECT id FROM transactions WHERE id = $1 FOR UPDATE
FW1-R2 TRANSCRIPT request https://serpapi.com/search?engine=google_flights&departure_id=ATL%2CJFK&arrival_id=HND%2CNRT&outbound_date=2027-01-28&return_date=2027-02-04&type=1&adults=2&currency=USD&hl=en&gl=us&api_key=REDACTED
FW1-R2 TRANSCRIPT stored {"search_key":"2027-01-28|2027-02-04|2|ATL,JFK|HND,NRT","outbound":"2027-01-28","ret":"2027-02-04","adults":2,"departure_ids":"ATL,JFK","arrival_ids":"HND,NRT","status":"ok","failure":null,"price":700,"airlines":"ZQFW1 Air, ZQFW1 Wings","stops":1,"price_level":"low","typical_low":800,"typical_high":1200,"today":true}
FW1-R2 TRANSCRIPT deals [{"kind":"price_level","price":700,"open":true}]
[reid-dump pg01] [{"id":2210,"hidden":false,"note":"Fabricated P640f note 1","mapped_category":"Fabricated P640f Pick 1","rule_applied":false,"watched_at":"2026-03-01 02:00:00-08","transfer_group_id":15,"property_id":3,"plaid_transaction_id":"p640f-new-1"},{"id":2211,"hidden":true,"note":"Fabricated P640f note 2","mapped_category":"Fabricated P640f Pick 2","rule_applied":false,"watched_at":"2026-03-02 02:00:00-08","transfer_group_id":16,"property_id":4,"plaid_transaction_id":"p640f-new-2"}]
[reid-dump pg01] re-identified log lines=2 total count=2
[reid-dump pg04] [{"id":2224,"hidden":false,"note":"Fabricated P640f note 1","mapped_category":"Fabricated P640f Pick 1","rule_applied":false,"watched_at":"2026-03-01 02:00:00-08","transfer_group_id":15,"property_id":3,"plaid_transaction_id":"p640f-new-1"},{"id":2225,"hidden":true,"note":"Fabricated P640f note 2","mapped_category":"Fabricated P640f Pick 2","rule_applied":false,"watched_at":"2026-03-02 02:00:00-08","transfer_group_id":16,"property_id":4,"plaid_transaction_id":"p640f-new-3"},{"id":2226,"hidden":false,"note":"Fabricated P640f note 3","mapped_category":"Fabricated P640f Pick 3","rule_applied":false,"watched_at":"2026-03-03 02:00:00-08","transfer_group_id":17,"property_id":5,"plaid_transaction_id":"p640f-old-3"}]
AI1-I1 rent row: {"id":2299,"date":"2099-06-01","amount":-2222.22,"merchant":null,"description":"AI1QPAY","bankCategory":null,"precedents":[{"date":"2099-05-01","amount":-2222.22,"description":"AI1Q
```
### Proof that the 7 `travelYear.test.ts` failures are pre-existing
Run on a detached worktree of clean HEAD `a55cacb` (node_modules symlinked) against a separate scratch DB `b8_pl4_head`
migrated from HEAD's migrations; the worktree and the DB were removed afterwards:
```
$ (cd <worktree of HEAD>/apps/web && DATABASE_URL=postgresql://localhost/b8_pl4_head npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelYear.test.ts)
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 7 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
 Test Files  1 failed (1)
      Tests  7 failed | 15 passed (22)
```
The same seven tests, same names. They pin the Year select's pre-TR1o behaviour ("offers the open tab's years"), which
`b66ba48` changed to "every year".

## Acceptance #14 (failures and summary; passing-test lines removed)
```
=== #14
$ (cd apps/web && npx vitest run); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ❯ lib/travel/travelYearUi.test.ts (22 tests | 1 failed) 170ms
   ❯ TY-W7: the page loads the roll-up only for a year, and keeps no year in client state (5)
     × leaves the map component untouched 73ms
(node:96543) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:96543) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  lib/travel/travelYearUi.test.ts > TY-W7: the page loads the roll-up only for a year, and keeps no year in client state > leaves the map component untouched
AssertionError: expected ' M apps/web/components/PlacesMap.tsx\…' to be '' // Object.is equality

- Expected
+ Received

+  M apps/web/components/PlacesMap.tsx
+  M apps/web/lib/travel/travelMap.ts
+

 ❯ lib/travel/travelYearUi.test.ts:276:21
    274|   it('leaves the map component untouched', () => {
    275|     const changed = execFileSync('git', ['status', '--porcelain', '--'…
    276|     expect(changed).toBe('');
       |                     ^
    277|   });
    278| });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed | 192 passed (193)
      Tests  1 failed | 2892 passed (2893)
   Start at  16:24:18
   Duration  12.98s (tests 53%, import 34%, transform 12%, worker 1%)

    Isolate  193 workers spawned · ~145ms startup each (spawn + environment, per file)
             at least ~3.86s faster with isolate: false — reuses workers across files instead of one per file

exit=1
```
Counts: 193 files, 2893 tests, 2892 passed, 1 failed (TY-W7, above). New unit files in this task: `cityList.test.ts` (23),
`geocode.test.ts` (38), `cityPins.test.ts` (15 + 4 = 19), `travelCitiesUi.test.ts` (11). The two known flakes named in SPEC
(`yearEndMoves.test.ts` on the 1st, `loyaltyRedemptions.test.ts` on `22.22`) did not occur in this run. No GATES.md test
baseline is recorded, so no delta against one can be given.

## Acceptance #15 to #22, #24, #25
```
=== #15
$ (cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts); echo "exit=$?"

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  13 passed (13)
   Start at  16:24:31
   Duration  2.09s (tests 89%, import 8%, transform 3%)

exit=0

=== #16
$ grep -c "app/api/v1/travel/cities/search/route.ts" apps/web/lib/giftSurfaceRegistry.ts
1

=== #17
$ grep -rln "nominatim.openstreetmap.org" apps/web/app apps/web/lib apps/web/components apps/web/scripts packages --include=*.ts --include=*.tsx --include=*.mjs | grep -v "\.test\.ts" | wc -l
       1

=== #18
$ grep -rln "use client" apps/web/components apps/web/app --include=*.tsx | xargs grep -ln "places/cityList\|places/geocode\|geocodeCacheStore" | wc -l
       0

=== #19
$ git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json | wc -l
       0

=== #20
$ git diff --quiet HEAD -- packages/contracts/placesCatalog.ts apps/web/scripts/data/naturalEarthCities.json apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/fares apps/web/lib/fareWatchStore.ts .gitleaksignore; echo "exit=$?"
exit=0

=== #21
$ grep -il -E "<owner trip towns, kept out of the repo>|nominatim.*@|@.*nominatim" packages/contracts/travelCities.test.ts apps/web/lib/places/cityList.test.ts apps/web/lib/places/geocode.test.ts apps/web/lib/places/cityPins.test.ts apps/web/lib/places/travelCitiesUi.test.ts apps/web/app/api/v1/trips/travelCities.test.ts apps/web/app/api/v1/travel/citySearch.test.ts; echo "exit=$?"
exit=1

=== #22
$ git status --porcelain | grep -v "^??" | awk '{print $2}' | grep -E "\.(ts|tsx|sql|md|mjs)$" | xargs grep -nE "[$][0-9]" | wc -l
     226
=== #24
$ grep -c "pointer: coarse" apps/web/app/globals.css
1

=== #25
$ grep -c "stubGlobal('fetch'" apps/web/app/api/v1/trips/travelCities.test.ts
2
```

### Acceptance #22
The command greps WHOLE files for `[$][0-9]`, so it counts SQL parameter placeholders. Per file (`grep -c`): tripsStore.ts 42
(all `$1`… placeholders, nearly all pre-existing), the seven edited integration test files 9 to 30 each (placeholders, and in
`travelPage.test.ts` pre-existing currency-pattern matchers; that file already counted 27 at HEAD), `db/schema.sql` 3 (the
G1 contract edit), `plan/QUEUE.md` 1 (orchestrator's). The lines this task ADDED to tracked files that match are exactly six,
all SQL placeholders:
```
$ git diff HEAD | grep "^+" | grep -nE "[$][0-9]"
425:+  await q.query(`DELETE FROM trip_places WHERE trip_id = $1 AND place_kind <> 'city'`, [tripId]);
443:+       FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId]);
500:+  await q.query(`DELETE FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId]);
504:+     SELECT $1, 'city', x.code, x.name, x.parent_kind, x.lat, x.lon, x.source, x.key
505:+       FROM jsonb_to_recordset($2::jsonb) AS x(code text, name text, parent_kind text, lat double precision, lon double precision, source text, key text)`,
522:+    const exists = await db.query('SELECT 1 FROM trips WHERE id = $1', [id]);
```
No money figure was written anywhere. As written, #22 cannot print `0` for any task that edits `tripsStore.ts` or a route
test; it needs an amendment (for example, grep the added lines of the diff for a `$` followed by a digit that is not an SQL
placeholder).

## Acceptance #23 (head and tail; the route table is shortened)
```
$ npm run build; echo "exit=$?"

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 65ms

  Creating an optimized production build ...
✓ Compiled successfully in 1410ms
  Running TypeScript ...
  Finished TypeScript in 2.2s ...
  Collecting page data using 7 workers ...
(node:97099) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:97099) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
[… route table, lines 21 to 170, omitted for length; /api/v1/travel/cities/search, /travel and /travel/[id] are listed …]
├ ƒ /api/v1/travel/cities/search
ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## AC-L4: the US records left out of the city list
The generator prints on every run (#8 above): `city list 3078 records; US records 281 kept, 0 dropped with no derivable state
(0 placed on the nearest state within 15 km)`. Measured share dropped: 0 of 281 = 0%, inside PL4-L4's 3% limit. All 281 US
points fall inside a us-atlas states-10m polygon; the 15 km nearest-edge fallback was not needed by any record.

## Sample `GET /travel/map` body (fabricated)
PL4-I13 creates one past item for member `ZQPL4 Bob` with the bundled Chicago (resolved, list) and the typed town "Zqlost" in
Ohio, which the stub answers with nothing (unresolved), then reads the map through the real route and parses it with
`apiSuccessResponseSchema(TravelMapResponseSchema)`. The asserted part for that member, exactly:
```
cityFacts: [{ memberId, name: 'Chicago', parentKind: 'state', code: 'IL', lat: 41.848, lon: -87.6352, status: 'visited', itemId, label: '2001' }]
facts:     [{ memberId, kind: 'state', code: 'IL', status: 'visited', itemId, label: '2001', pinless: true },
            { memberId, kind: 'state', code: 'OH', status: 'visited', itemId, label: '2001' }]
counts:    { countries: 0, states: 2, parks: 0, cities: 2 }
```
(one resolved city fact, its pinless parent, the unresolved city as its parent's plain fact with no `pinless` key, both
cities counted). The coordinates are the bundled list's public Natural Earth point for Chicago.

## Headless probe (fabricated DB, stubbed geocoder)
Script: `node /private/tmp/claude-501/s/272106210453/scratchpad/probe/probe.mjs` (scratch file, not committed). It builds the
scratch DB `b8_pl4_probe` (migrations + `seed-demo.mjs` + two `ZQ` members + two `ZQPL4` items with fabricated cities), serves
the production build with `next start` on 127.0.0.1:3199 with `NODE_OPTIONS=--import geostub.mjs` (answers the geocoder's
address, refuses any other outbound host), and drives headless Chrome over CDP at 1440x900 and at 390x844 (mobile, touch,
`pointer: coarse`). `next.config.ts` was not touched (production build, so no dev-origin patch was needed). The DB was dropped
afterwards. Report, verbatim:
```
desktop /travel?map=us: scrollWidth=1440 innerWidth=1440
desktop city pins at zoom 1: ["planned:1","planned:2","visited:1"]
desktop pinless IL parent pin drawn: false; OH parent pin (unresolved city) drawn: true
desktop chip counts: ["0 of 195 countries · 2 of 51 states · 0 of 63 parks · 2 cities","0 of 195 countries · 0 of 51 states · 0 of 63 parks · 0 cities"]
desktop zoom 16 city pins: ["planned:1","planned:2","visited:1"]
desktop who=2: ["planned:2"]
desktop world view city pins: ["planned:1","planned:2","planned:1","planned:2","visited:1"]
desktop tooltip: "Zqville, FranceZQ Ann · Planned June 2099ZQ Bob · Planned June 2099"
desktop /travel/1: scrollWidth=1440; cities=["🇺🇸 Chicago, Illinois","🇺🇸 Zqtown, Ohio(No pin of its own)"]
desktop search "Spring": ["🇺🇸Springfield, Massachusetts","🇿🇦Springs, South Africa","🇺🇸Springfield, Missouri","🇺🇸Springfield, Illinois","🇺🇸Spring Hill, Florida","🇺🇸Colorado Springs, Colorado","🇺🇸Palm Springs, California","🇺🇸Coral Springs, Florida"]
desktop result rows positioned: "static"
desktop state field before US: false
desktop state field after US: true
desktop pointer coarse=false; City-mode field font sizes: ["search=14px","name=14px","country=14px","state=14px"]
desktop form scrollWidth=1440
desktop save: stored Zqprobe geocoded 40.5
phone /travel?map=us: scrollWidth=390 innerWidth=390
phone city pins at zoom 1: ["planned:1","planned:2","visited:1","visited:1"]
phone pinless IL parent pin drawn: false; OH parent pin (unresolved city) drawn: true
phone chip counts: ["0 of 195 countries · 2 of 51 states · 0 of 63 parks · 3 cities","0 of 195 countries · 0 of 51 states · 0 of 63 parks · 0 cities"]
phone zoom 16 city pins: ["planned:1","planned:2","visited:1","visited:1"]
phone who=2: ["planned:2"]
phone world view city pins: ["planned:1","planned:2","planned:1","planned:2","visited:1","visited:1"]
phone tooltip: "Zqville, FranceZQ Ann · Planned June 2099ZQ Bob · Planned June 2099"
phone /travel/1: scrollWidth=390; cities=["🇺🇸 Chicago, Illinois","🇺🇸 Zqprobe, Illinois","🇺🇸 Zqtown, Ohio(No pin of its own)"]
phone search "Spring": ["🇺🇸Springfield, Massachusetts","🇿🇦Springs, South Africa","🇺🇸Springfield, Missouri","🇺🇸Springfield, Illinois","🇺🇸Spring Hill, Florida","🇺🇸Colorado Springs, Colorado","🇺🇸Palm Springs, California","🇺🇸Coral Springs, Florida"]
phone result rows positioned: "static"
phone state field before US: false
phone state field after US: true
phone pointer coarse=true; City-mode field font sizes: ["search=16px","name=16px","country=16px","state=16px"]
phone form scrollWidth=390
server stub calls: PROBE-STUB-CALL keys=accept-language,addressdetails,city,countrycodes,format,limit,state | PROBE-STUB-CALL keys=accept-language,addressdetails,city,countrycodes,format,limit,state
```
Notes: the phone pass ran after the desktop pass had saved "Zqprobe", so it shows one more visited city (3 cities) than the
desktop pass (2). The second stub call is the desktop save retrying the stored UNRESOLVED Ohio town (by design, R9: a later
save may retry; the stub's Illinois answer fails the Ohio state check and is cached as no_match). Desktop field sizes are
14 px (`sm:text-sm`, fine pointer); on the phone every City-mode field is 16 px under `pointer: coarse`. City pins are
present at zoom 1 and at 16x; the hollow (planned) pins and the `who` filter behave as specified.

Screenshot (shrunk with `sips -Z 900` and read): `phone-city-mode-s.png` — the item form at 390 px with the three city chips
(flag, label, "(No pin of its own)" on the unresolved one), the "Country, state or park | City" switch, and the search field.
Full-size files stay at `/private/tmp/claude-501/s/272106210453/scratchpad/probe/` (`phone-city-mode.png`,
`desktop-travel-us-zoomed.png`).

## Existing tests edited (scope guard: only where they pin the old counts, the old response key set, or the old markup)
- Old `counts` shape, `cities: 0` added to member fixtures: `lib/placePlansUi.test.ts`, `lib/places/mapCitiesUi.test.ts`,
  `lib/places/pinTips.test.ts`, `lib/places/placesFill.test.ts`, `lib/placesFillUi.test.ts`, `lib/placesUi.test.ts`,
  `lib/travel/travelPage.test.ts`, `lib/travel/travelPageUi.test.ts`, `lib/travel/travelYearUi.test.ts`,
  `app/api/v1/travel/travelMap.test.ts`, `app/api/v1/travel/travelRetire.test.ts`.
- Old response key set (`cities: []` added to TripDetail / TripSummary / TravelMapItem fixtures, `'cities'` added to key
  lists, `cityFacts` to the map's): `lib/tripBudgetUi.test.ts`, `lib/tripSuggestUi.test.ts`, `lib/tripsUi.test.ts`,
  `lib/travel/travelUndatedUi.test.ts`, `lib/travel/travelPage.test.ts`, `lib/travel/travelPageUi.test.ts`,
  `lib/domain/travelItems.test.ts`, `app/api/v1/travel/travelMap.test.ts` (`{ members, facts, cityFacts }`, the key list, the
  counts key list), `app/api/v1/trips/travelItems.test.ts` (`NEW_KEYS` gains `cities`), `app/api/v1/trips/tripBudget.test.ts`,
  `app/api/v1/trips/tripSuggest.test.ts`, `app/api/v1/trips/trips.test.ts`.
- Old chip markup (the chips now read "a · b · c · d" and "… · N cities"): `lib/placesUi.test.ts`, `lib/placesFillUi.test.ts`,
  `lib/travel/travelPage.test.ts`, `app/api/v1/travel/travelPage.test.ts`.
- Old page markup: `lib/placePlansUi.test.ts` PL2-UI1's `<PlacesMap …>` regex now expects `cityFacts={mapData.map.cityFacts}`.
- Every PL2-UI2 markup hash of the map with no city is UNCHANGED (not edited, and green), which is acceptance evidence for M4.

## Deviations and resolved ambiguities
1. `components/PlacesMembers.tsx` is edited although the scope guard's list does not name it: R18 requires the member chips
   to show Cities, and the chips are drawn there (the visible short counts gain a fourth number, the screen-reader sentence
   gains "N cities"). Two lines and the header comment.
2. `lib/places/cityList.ts` holds the search, the key lookup and the typed-name match as well as the data: the scope guard
   allows no second hand-written module for them, so the generator emits the functions from a fixed text block
   (`CITY_LIST_CODE` in `buildPlacesMap.mjs`) and `--check` covers the whole file.
3. The extract writes both Granadas with a trailing left-to-right mark (U+200E), which `normalizePlanName` refuses. The
   generator removes Unicode format characters (Cf) before normalising; any other control character fails the run.
4. US state derivation: point-in-polygon against us-atlas states-10m, with a nearest-edge fallback within 15 km for
   waterfront points. On today's extract no record needed the fallback and none was dropped.
5. Typed city matched to the list (R6) is stored under the LIST's spelling and key (typed "chicago " is stored "Chicago").
6. Re-save: a typed request entry whose identity equals a stored city that has a position keeps the stored row exactly
   (name, source, point, key), so a re-save calls nobody and moves nothing (I20); a stored UNRESOLVED city is looked up again
   (R9 "a later save may retry"). A stored list key that a future regeneration drops stays with its row (R3).
7. The US view draws only state-parent cities that Albers USA puts on the map; a country-parent city is never on the US
   view even when its point projects inside the frame (a town across the border). The world view draws all.
8. A pinless VISITED parent does not suppress a hollow pin of a regular PLANNED fact for the same member and parent (the
   pinless fact draws no pin, so it hides none); a pinless planned fact draws no hollow pin. Maps without cities are
   unchanged (hashes green).
9. Counts text: "1 city" for one, "N cities" otherwise, "0 cities" for none.
10. The form: a "Country, state or park | City" switch above the existing picker; `PlacePlanPlace.tsx` (its two modes and
    labels) is untouched (U8 asserts it). The search results are an in-flow list; "Not in the list? Type the town" opens a
    town name and a Country select; choosing United States reveals a US state select, which becomes the parent.
11. The geocoder's per-request cap counts only calls actually sent; the gate holds its lock across the cache re-read, the
    call and the cache write, and spaces request starts 1000 ms apart, start to start. Integration tests use the real
    process gate (real one-second spacing); the unit tests inject the clock.
12. Palette: the new form and picker controls follow `TripItemForm`'s own gray toggle and field styles (the file they sit
    in), as the travel form already does; the city diamond is the member's palette colour with a white ring, like the
    other pins.

## Repository hygiene
- No dataless placeholders under `apps/web/lib`, `apps/web/components`, `apps/web/app`, `packages`. The two untracked
  `packages/contracts/* 2.ts` iCloud copies were left alone (they do not break tsc; #2 filters them).
- `AGENTS.md` is not dirty. No contract, migration or `db/schema.sql` file was edited by the implementer.
