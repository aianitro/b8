# TR1u-place-visit-date — evidence (G2, implementer)

## T6 — baseline of the item page markup with no place dates (measured FIRST, before any app edit)

`git rev-parse HEAD` at the time of measurement:

```
b87a73c655c2d46c59552d7509c808395f634ff8
```

Working tree at that moment: only the frozen G1 contract surface (db/schema.sql, packages/contracts/travel.ts,
travelCities.ts, trips.ts, the new migration, tripPlaceDates.test.ts) and this task folder; no file under apps/web edited.

Fixture: `NO_DATES` (item 41, day period, six places of every kind incl. a typed place, two cities one unresolved, two
members, every `visitedOn: null`) rendered by `TripItemHeader` with `renderToStaticMarkup`, today `2030-06-15`. The same
fixture literal is TR1U-U1 in `apps/web/lib/travel/placeDateUi.test.ts`.

```
T6SHA 28a675ffc4c883840aefa43b019089ddf5714d71fee1f46f03eaca04b96e5d7f 3862
```

(SHA-256 of the HTML, then its length in characters.)

## Implementation summary (files)

App code (scope guard): `apps/web/lib/tripsStore.ts` (reads `visited_on::text`; `replacePlaces` / `replaceCities` read the stored
dates inside the locked transaction before their delete and keep them when `visitedOn` is absent; `statedDateRefusal` judges
every stated date with `tripPlaceDateProblem` on the merged period and `pgToday(client)` before any write; `clearStaleDates`
runs after the period UPDATE and both list writes on a patch that carries precision, start or end, judging each stored date
with the same predicate and nulling only the failing rows of that `trip_id`), `apps/web/lib/travelStore.ts` (selects
`visited_on::text` for places and cities into the map derivation), `apps/web/lib/domain/travelItems.ts` (`visitedOn` on
`StoredItemPlace` / `StoredItemCity`, always present in `itemPlacesOf` / `itemCitiesOf` / `itemMapCitiesOf` output),
`apps/web/lib/travel/travelPage.ts` (`placeDateBounds`, `blankStaleDates`, `itemPlaceLines`, request builders per R6,
`formValueOf` carries dates), `apps/web/components/TripItemForm.tsx` (one `data-place-date` field per place and city chip,
`setPeriod` blanks stale dates on every period field change), `apps/web/components/TripItemHeader.tsx` (`itemPlaceLines`
order, `data-item-place-date` span through `tripPlaceDateLabel`, nothing for an undated line).

New tests: `apps/web/lib/travel/placeDateUi.test.ts` (TR1U-U1 to U9, 34 tests), `apps/web/app/api/v1/trips/placeDates.test.ts`
(TR1U-I1 to I19, 37 tests). Probe script (not a test, task folder only): `plan/tasks/TR1u-place-visit-date/probe.mjs`.

No route file, no contract file, no migration, no `db/schema.sql` edit by the implementer. G1 digests re-checked after all
edits: `shasum -a 256 -c plan/tasks/TR1u-place-visit-date/G1.sha256` printed `OK` for all six frozen files.

Palette: the travel form and item page are `gray-*` (the file's own palette); the new date field and span use `gray-*` only.

## Existing tests edited, each with its reason

Named in SPEC "Existing tests that change":
- `apps/web/lib/domain/travelItems.test.ts`: two `itemPlacesOf` expectations gain `visitedOn: null` (R3); the "carries no name
  key" assertion's key list becomes `['kind', 'code', 'visitedOn']` (still no `name` key). Order assertions unchanged.
- `apps/web/lib/travel/travelPage.test.ts`: one `editItemBody` whole-body expectation (places changed) gains `visitedOn: null`
  on each entry (R6: a sent list carries `visitedOn` on every entry). The `{}` no-change assertions are unchanged.
- `apps/web/lib/places/pinTips.test.ts`, `apps/web/lib/places/outlineTips.test.ts`: one NEW case each (deriveTravelMap with a
  dated and an undated place, then the tip text); no existing line changed.

NOT named in the spec, edited to keep acceptance #11 green — AMENDMENT NEEDED (see the end): R3 makes every item response carry
`visitedOn` on every place and city entry, and these integration tests pinned whole place / city objects with `toEqual`. Every
edit only adds `visitedOn: null` to an EXPECTED literal (or maps the expected list through `{ ...p, visitedOn: null }`);
no request body, no other assertion, nothing else:
- `apps/web/app/api/v1/travel/travelPage.test.ts` line 476 (the editItemBody body of TB-P10, R6)
- `apps/web/app/api/v1/travel/travelRetire.test.ts` lines 243, 251
- `apps/web/app/api/v1/trips/antarctica.test.ts` lines 131, 133, 158, 189, 192, 247, 248, 249
- `apps/web/app/api/v1/trips/territories.test.ts` lines 134, 139, 162, 169, 174, 225, 235, 303, 307, 327
- `apps/web/app/api/v1/trips/travelCities.test.ts` lines 146, 155, 198, 339
- `apps/web/app/api/v1/trips/travelItems.test.ts` lines 281, 289, 344, 354

## Integration baseline (measured on this tree with the app edits stashed, frozen contracts in place)

`git stash push -- <the eight apps/web files>`, full `vitest.integration.config.mts` run on `b8_tr1u_throwaway`, `git stash pop`:
`Test Files  2 failed | 77 passed (79)`, `Tests  9 failed | 923 passed (932)`. The nine: the seven `travelYear.test.ts`
failures (H-PL4-a, known) and TWO `travelPage.test.ts` TB-P3 failures ("lists a went item with a future period on Past, with no
flag", "moves the item to Past and its pin from hollow to filled after the Yes body"), which are PRE-EXISTING and NOT listed in
the spec's known set (they fail identically without any TR1u app code; likely the TR1s/TR1o default-tab changes). After the
change: the same nine, plus the new file: `80` files, `960` passed = `923 + 37`.

## Acceptance commands (run plainly; zsh for #1–#12 and #21, bash for Block A and #13–#22)

### #1, #2, #4, #5, #6, #7, #8
```
$ #1
exit=0
$ #2
       0
$ #4

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  152 passed (152)
   Start at  22:14:17
   Duration  271ms (transform 45%, import 38%, tests 16%, worker 2%)

exit=0
$ #5

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  4 passed (4)
      Tests  454 passed (454)
   Start at  22:14:18
   Duration  308ms (transform 48%, import 36%, tests 15%, worker 2%)

exit=0
$ #6
9
$ #7

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  34 passed (34)
   Start at  22:14:19
   Duration  498ms (transform 55%, import 28%, tests 16%, worker 1%)

exit=0
$ #8

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  5 passed (5)
      Tests  147 passed (147)
   Start at  22:14:20
   Duration  698ms (transform 55%, import 36%, tests 8%, worker 1%)

exit=0
```

### #3 `npm run lint; echo "exit=$?"`
```

> b8@0.1.0 lint
> eslint

Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.

/Users/andreianpilogov/Documents/b8/app/apps/web/app/login/page.tsx
  112:7  warning  Do not use `window.location.assign()` to navigate to internal Next.js pages. Use `redirect()` in the render phase, or `useRouter().push()` in Client Components' event handlers instead. See: https://nextjs.org/docs/messages/no-location-assign-relative-destination  @next/next/no-location-assign-relative-destination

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
(5 warnings, all in files this task did not touch.)

### #9 Block A (extracted verbatim from SPEC.md and run as a bash script, per GATES A1)
```
0
1|0
date|YES|none
0 1 1 0 
2
0
3
1
```
Expected `0`, `1|0`, `date|YES|none`, `0 1 1 0 `, `2`, `0`, `3`, `1`: matches.

### #10 and #11
Filtered to the vitest reporter lines (`grep -E '^\$ #|exit=|Test Files|Tests |^ FAIL|❯ app/|^\s+×|Duration| RUN '`); the
dropped lines are app log lines (`{"time":…}`), node warnings and other suites' own STUB/SAMPLE prints, all on the scratch DB.
```
$ #10
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  1 passed (1)
      Tests  37 passed (37)
   Duration  1.29s (tests 52%, transform 25%, import 22%, setup 1%)
exit=0
$ #11
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 ❯ app/api/v1/travel/travelPage.test.ts (52 tests | 2 failed) 1408ms
     × lists a went item with a future period on Past, with no flag 20ms
     × moves the item to Past and its pin from hollow to filled after the Yes body 52ms
 ❯ app/api/v1/travel/travelYear.test.ts (22 tests | 7 failed) 1092ms
     × offers 2088, 2087, 2086 on Upcoming with All selected, and no past year 45ms
     × offers 2021, 2020, 2019 on Past 44ms
     × offers and selects a chosen year with nothing in it 41ms
     × offers only the focused person's years 31ms
     × gives every option the request's tab, map and who, and its own year 9ms
     × says the empty sentence for Cy in 2088 and still draws the household roll-up 17ms
     × says the one sentence for an empty year, with the year in the select 14ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 9 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > lists a went item with a future period on Past, with no flag
 ❯ app/api/v1/travel/travelPage.test.ts:237:40
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P3: pending and went > moves the item to Past and its pin from hollow to filled after the Yes body
 ❯ app/api/v1/travel/travelPage.test.ts:249:40
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 ❯ app/api/v1/travel/travelYear.test.ts:209:37
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 ❯ app/api/v1/travel/travelYear.test.ts:213:73
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 ❯ app/api/v1/travel/travelYear.test.ts:217:37
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 ❯ app/api/v1/travel/travelYear.test.ts:221:77
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 ❯ app/api/v1/travel/travelYear.test.ts:226:37
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 ❯ app/api/v1/travel/travelYear.test.ts:266:26
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
 ❯ app/api/v1/travel/travelYear.test.ts:281:55
 Test Files  2 failed | 78 passed (80)
      Tests  9 failed | 960 passed (969)
   Duration  107.25s (tests 81%, import 17%, transform 2%)
exit=1
```
#10: PASS (37 tests, TR1U-I1 to I19, at least 34 required). #11: exit=1 with exactly the nine baseline failures above (seven
H-PL4-a, two TB-P3 pre-existing but not in the spec's known list); no failure in any file this task touched or added.

### #12 `(cd apps/web && npx vitest run); echo "exit=$?"`
```
$ #12

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:87172) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87172) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  205 passed (205)
      Tests  3858 passed (3858)
   Start at  22:16:34
   Duration  13.15s (tests 54%, import 34%, transform 11%, worker 1%)

    Isolate  205 workers spawned · ~139ms startup each (spawn + environment, per file)
             at least ~3.93s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```
No baseline count recorded in GATES.md for this suite; 205 files / 3858 tests includes the new `placeDateUi.test.ts` (34) and
the two new tip cases.

### #13 to #20, #22 (bash)
```
$ #13
1
       1
exit=0
$ #14
5
db/schema.sql:1
migrations/1795400000000_trip_place_visited_on.sql:2
$ #15
       0
$ #16
exit=0
       0
$ #17
2
$ #18
       0
$ #19
     162
$ #20
       0
$ #22
exit=0
```
- #19 FAILS AS WRITTEN (`162`, expected `0`). Every match is a SQL positional parameter (`$1`, `$2`), not a money figure. The
  same files already held 156 matches at HEAD (including frozen `db/schema.sql` with 3), so `0` is unreachable for any change
  that touches `tripsStore.ts` or `db/schema.sql`. Diagnostics (per file HEAD vs now, then every added line that matches):
```
apps/web/app/api/v1/travel/travelPage.test.ts HEAD=27 now=27
apps/web/app/api/v1/travel/travelRetire.test.ts HEAD=29 now=29
apps/web/app/api/v1/trips/antarctica.test.ts HEAD=10 now=10
apps/web/app/api/v1/trips/territories.test.ts HEAD=14 now=14
apps/web/app/api/v1/trips/travelCities.test.ts HEAD=10 now=10
apps/web/app/api/v1/trips/travelItems.test.ts HEAD=21 now=21
apps/web/components/TripItemForm.tsx HEAD=0 now=0
apps/web/components/TripItemHeader.tsx HEAD=0 now=0
apps/web/lib/domain/travelItems.test.ts HEAD=0 now=0
apps/web/lib/domain/travelItems.ts HEAD=0 now=0
apps/web/lib/places/outlineTips.test.ts HEAD=0 now=0
apps/web/lib/places/pinTips.test.ts HEAD=0 now=0
apps/web/lib/travel/travelPage.test.ts HEAD=0 now=0
apps/web/lib/travel/travelPage.ts HEAD=0 now=0
apps/web/lib/travelStore.ts HEAD=0 now=0
apps/web/lib/tripsStore.ts HEAD=42 now=48
db/schema.sql HEAD=3 now=3
packages/contracts/travel.ts HEAD=0 now=0
packages/contracts/travelCities.ts HEAD=0 now=0
packages/contracts/trips.ts HEAD=0 now=0
--- added lines containing [$][0-9]:
+       FROM trip_places WHERE trip_id = $1 AND place_kind <> 'city' AND visited_on IS NOT NULL`, [tripId])).rows
+     SELECT $1, x.kind, x.code, x.name, x.visited_on::date
+       FROM jsonb_to_recordset($2::jsonb) AS x(kind text, code text, name text, visited_on text)`,
+       FROM trip_places WHERE trip_id = $1 AND place_kind = 'city' AND visited_on IS NOT NULL`, [tripId])).rows
+     SELECT $1, 'city', x.code, x.name, x.parent_kind, x.lat, x.lon, x.source, x.key, x.visited_on::date
+       FROM jsonb_to_recordset($2::jsonb) AS x(code text, name text, parent_kind text, lat double precision, lon double precision, source text, key text, visited_on text)`,
+       FROM trip_places WHERE trip_id = $1 AND visited_on IS NOT NULL`, [tripId])).rows;
+      WHERE trip_id = $1
+        AND json_build_array(place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(lower(place_name), ''))::text = ANY($2::text[])`,
```
  No added line contains a dollar sign before a digit other than these SQL placeholders. AMENDMENT NEEDED (see the end).

### #21 `npm run build; echo "exit=$?"`
```
$ #21

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 70ms

  Creating an optimized production build ...
✓ Compiled successfully in 3.7s
  Running TypeScript ...
  Finished TypeScript in 6.5s ...
  Collecting page data using 7 workers ...
(node:87736) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87736) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:87734) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87734) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:87735) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87735) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:87737) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87737) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
  Generating static pages using 7 workers (0/54) ...
  Generating static pages using 7 workers (13/54) 
  Generating static pages using 7 workers (26/54) 
  Generating static pages using 7 workers (40/54) 
✓ Generating static pages using 7 workers (54/54) in 188ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /accounts
├ ƒ /accounts/[id]
├ ƒ /api/v1/accounts
├ ƒ /api/v1/accounts/[id]
├ ƒ /api/v1/accounts/[id]/balance
├ ƒ /api/v1/accounts/[id]/statement
├ ƒ /api/v1/accounts/[id]/statement/transfers
├ ƒ /api/v1/accounts/[id]/valuation
├ ƒ /api/v1/accounts/reconcile
├ ƒ /api/v1/accounts/reorder
├ ƒ /api/v1/agent/proposals/[id]/decide
├ ƒ /api/v1/auth/invitations
├ ƒ /api/v1/auth/login/options
├ ƒ /api/v1/auth/login/verify
├ ƒ /api/v1/auth/logout
├ ƒ /api/v1/auth/me
├ ƒ /api/v1/auth/register/options
├ ƒ /api/v1/auth/register/verify
├ ƒ /api/v1/auth/users/[id]/revoke
├ ƒ /api/v1/budget/settings
├ ƒ /api/v1/budget/unspent
├ ƒ /api/v1/budget/unspent/allocate
├ ƒ /api/v1/budget/unspent/close
├ ƒ /api/v1/cash-counts
├ ƒ /api/v1/cash-transfers
├ ƒ /api/v1/categories
├ ƒ /api/v1/categories/[name]/balance
├ ƒ /api/v1/categories/reorder
├ ƒ /api/v1/chat
├ ƒ /api/v1/fares/settings
├ ƒ /api/v1/gifts
├ ƒ /api/v1/gifts/[id]
├ ƒ /api/v1/gifts/[id]/attach
├ ƒ /api/v1/gifts/[id]/cancel
├ ƒ /api/v1/gifts/[id]/candidates
├ ƒ /api/v1/gifts/[id]/choose
├ ƒ /api/v1/import/csv
├ ƒ /api/v1/loyalty
├ ƒ /api/v1/loyalty/elite-targets/[id]
├ ƒ /api/v1/loyalty/inbox/bookings/[id]
├ ƒ /api/v1/loyalty/inbox/flights/[id]
├ ƒ /api/v1/loyalty/inbox/poll
├ ƒ /api/v1/loyalty/inbox/read
├ ƒ /api/v1/loyalty/inbox/readings/[id]
├ ƒ /api/v1/loyalty/instruments
├ ƒ /api/v1/loyalty/instruments/[id]
├ ƒ /api/v1/loyalty/members
├ ƒ /api/v1/loyalty/members/[id]
├ ƒ /api/v1/loyalty/memberships
├ ƒ /api/v1/loyalty/memberships/[id]
├ ƒ /api/v1/loyalty/memberships/[id]/member-number
├ ƒ /api/v1/loyalty/memberships/[id]/observations
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/programs
├ ƒ /api/v1/loyalty/programs/[id]
├ ƒ /api/v1/loyalty/programs/[id]/inactivity
├ ƒ /api/v1/loyalty/redemptions/[id]
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/segments
├ ƒ /api/v1/loyalty/stays
├ ƒ /api/v1/loyalty/stays/[id]/charge
├ ƒ /api/v1/loyalty/transfers
├ ƒ /api/v1/loyalty/transfers/[id]
├ ƒ /api/v1/mortgage-rates
├ ƒ /api/v1/overview
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/plaid/create-link-token
├ ƒ /api/v1/plaid/exchange-token
├ ƒ /api/v1/properties
├ ƒ /api/v1/properties/[id]
├ ƒ /api/v1/properties/[id]/balance
├ ƒ /api/v1/properties/[id]/tenant-funds
├ ƒ /api/v1/properties/[id]/valuation
├ ƒ /api/v1/properties/[id]/valuation/[valuationId]
├ ƒ /api/v1/push/web
├ ƒ /api/v1/push/web/status
├ ƒ /api/v1/receipts
├ ƒ /api/v1/receipts/[id]
├ ƒ /api/v1/receipts/[id]/candidates
├ ƒ /api/v1/receipts/[id]/image
├ ƒ /api/v1/retirement
├ ƒ /api/v1/rules
├ ƒ /api/v1/rules/apply
├ ƒ /api/v1/sync
├ ƒ /api/v1/transactions
├ ƒ /api/v1/transactions/[id]
├ ƒ /api/v1/transactions/[id]/counterparts
├ ƒ /api/v1/transactions/[id]/receipt
├ ƒ /api/v1/transactions/[id]/trip
├ ƒ /api/v1/transactions/bulk
├ ƒ /api/v1/transfers
├ ƒ /api/v1/travel/cities/search
├ ƒ /api/v1/travel/map
├ ƒ /api/v1/trips
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/fare-watch
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
├ ƒ /api/v1/trips/rollup
├ ○ /apple-icon.png
├ ƒ /budget
├ ƒ /categories
├ ƒ /categories/[name]
├ ƒ /dashboard
├ ƒ /digest
├ ƒ /gifts
├ ƒ /import
├ ○ /insights
├ ○ /login
├ ○ /manifest.webmanifest
├ ƒ /net-worth
├ ○ /offline
├ ƒ /profit-loss
├ ƒ /properties
├ ƒ /properties/[id]
├ ƒ /receipts
├ ƒ /retirement
├ ƒ /rules
├ ƒ /sandbox
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## T6 equal after the change

TR1U-U1 asserts `createHash('sha256').update(header(NO_DATES)).digest('hex') === '28a675ff…5d7f'` (the value measured above
before any edit); it passes in #7.

## Sample bodies over fabricated data (temporary integration file, deleted after the run, never committed)

Item: month period 2026-03 to 2026-04, five dated rows (two that the move clears, one inside, one on the last day 2026-04-30,
one bundled-list city) and one undated place. Then the PATCH that moves the period to 2026-04 to 2026-05; then a second item
with a 2001–2099 year period made undated. The member and item ids are scratch-DB serials.
```
EVIDENCE GET /trips/:id (TripDetailSchema-parsed) places+cities {"precision":"month","start":"2026-03","end":"2026-04","places":[{"kind":"country","code":"DE","visitedOn":"2026-03-20"},{"kind":"country","code":"FR","visitedOn":"2026-03-05"},{"kind":"country","code":"IT","visitedOn":"2026-04-10"},{"kind":"country","code":"JP","visitedOn":null},{"kind":"state","code":"CA","visitedOn":"2026-04-30"}],"cities":[{"name":"<bundled-list city in France>","parentKind":"country","code":"FR","source":"list","visitedOn":"2026-04-02"}]}
EVIDENCE GET /travel/map (TravelMapResponseSchema-parsed) facts of ann [{"memberId":247,"kind":"country","code":"DE","status":"visited","itemId":959,"label":"20 Mar 2026"},{"memberId":247,"kind":"country","code":"FR","status":"visited","itemId":959,"label":"5 Mar 2026"},{"memberId":247,"kind":"country","code":"IT","status":"visited","itemId":959,"label":"10 Apr 2026"},{"memberId":247,"kind":"country","code":"JP","status":"visited","itemId":959,"label":"Mar – Apr 2026"},{"memberId":247,"kind":"state","code":"CA","status":"visited","itemId":959,"label":"30 Apr 2026"}]
EVIDENCE GET /travel/map cityFacts of ann [{"memberId":247,"name":"<bundled-list city in France>","parentKind":"country","code":"FR","status":"visited","itemId":959,"label":"2 Apr 2026"}]
EVIDENCE R5 before {"country:FR:":"2026-03-05","country:DE:":"2026-03-20","country:IT:":"2026-04-10","state:CA:":"2026-04-30","country:JP:":null,"city:country:FR:<bundled-list city in France>":"2026-04-02"}
EVIDENCE R5 PATCH {precision:month,start:2026-04,end:2026-05} response places+cities {"places":[{"kind":"country","code":"DE","visitedOn":null},{"kind":"country","code":"FR","visitedOn":null},{"kind":"country","code":"IT","visitedOn":"2026-04-10"},{"kind":"country","code":"JP","visitedOn":null},{"kind":"state","code":"CA","visitedOn":"2026-04-30"}],"cities":[{"name":"<bundled-list city in France>","parentKind":"country","code":"FR","source":"list","visitedOn":"2026-04-02"}]}
EVIDENCE R5 after (stored) {"country:IT:":"2026-04-10","state:CA:":"2026-04-30","country:JP:":null,"city:country:FR:<bundled-list city in France>":"2026-04-02","country:FR:":null,"country:DE:":null}
EVIDENCE R5 undated before {"country:FR:":"2001-02-28","country:DE:":"2026-12-30","country:IT:":"2099-01-01","city:country:FR:<bundled-list city in France>":"2099-06-01"}
EVIDENCE R5 undated PATCH response {"precision":null,"places":[{"kind":"country","code":"DE","visitedOn":"2026-12-30"},{"kind":"country","code":"FR","visitedOn":"2001-02-28"},{"kind":"country","code":"IT","visitedOn":null}],"cities":[{"name":"<bundled-list city in France>","parentKind":"country","code":"FR","source":"list","visitedOn":null}]}
EVIDENCE R4 refusal dated (contract) {"success":false,"error":{"code":"INVALID_INPUT","message":"places.0.visitedOn: must be inside the trip period"}}
EVIDENCE R4 refusal on the now-UNDATED item (store, lists-only patch, 2099 date) {"success":false,"error":{"code":"INVALID_INPUT","message":"places: a visit date must not be after today."}}
EVIDENCE R4 refusal dated city (store) {"success":false,"error":{"code":"INVALID_INPUT","message":"cities: a visit date must be inside the trip period."}}
EVIDENCE R4 refusal undated (store) {"success":false,"error":{"code":"INVALID_INPUT","message":"places: a visit date must not be after today."}}
      Tests  1 passed (1)
```
- The map label for France is `5 Mar 2026`: the earliest of its supports (the country on 5 March, its town on 2 April), R8.
- JP (no date) keeps the period label `Mar – Apr 2026`.
- R5: after the move, the two March dates are NULL, 2026-04-10, the boundary 2026-04-30 and the city's 2026-04-02 are unchanged;
  made undated, 2001-02-28 and the database day are kept, both 2099 dates are NULL.
- Refusal messages: none echoes a date or a place name. The contract path names the entry (`places.0.visitedOn`), the store path
  names the list (`places:` / `cities:`).

## Headless probe (`node plan/tasks/TR1u-place-visit-date/probe.mjs`, exit 0)

Own scratch DB `b8_tr1u_screens` (demo seed + two fabricated items), dev server on 127.0.0.1:3198, headless Chrome over CDP;
desktop 1440 px, phone 390 px with touch and `display-mode: standalone`. `apps/web/.next/dev` deleted before the run.
```
PROBE desktop U-page lines [{"text":"Yosemite 11 Mar 2026","date":"11 Mar 2026","overlap":false},{"text":"🇯🇵 Zqville, Japan 12 Mar 2026","date":"12 Mar 2026","overlap":false},{"text":"🇫🇷 Zqtown, France(No pin of its own) 13 Mar 2026","date":"13 Mar 2026","overlap":false},{"text":"🇫🇷 France 14 Mar 2026","date":"14 Mar 2026","overlap":false},{"text":"California","date":null,"overlap":false}]
PROBE desktop page scrollWidth 1440
PROBE desktop U-edit fields [{"label":"Visit date, France (optional)","value":"2026-03-14","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Zqville, Japan (optional)","value":"2026-03-12","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, California (optional)","value":"","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Yosemite (optional)","value":"2026-03-11","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Zqtown, France (optional)","value":"2026-03-13","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26}]
PROBE desktop edit scrollWidth 1440
PROBE desktop U-edit after To=2026-03-12 [["Visit date, France (optional)","","2026-03-10","2026-03-12"],["Visit date, Zqville, Japan (optional)","2026-03-12","2026-03-10","2026-03-12"],["Visit date, California (optional)","","2026-03-10","2026-03-12"],["Visit date, Yosemite (optional)","2026-03-11","2026-03-10","2026-03-12"],["Visit date, Zqtown, France (optional)","","2026-03-10","2026-03-12"]]
PROBE desktop U-edit after No date [["Visit date, France (optional)","",null,"2026-12-30"],["Visit date, Zqville, Japan (optional)","2026-03-12",null,"2026-12-30"],["Visit date, California (optional)","",null,"2026-12-30"],["Visit date, Yosemite (optional)","2026-03-11",null,"2026-12-30"],["Visit date, Zqtown, France (optional)","",null,"2026-12-30"]]
PROBE desktop edit-undated scrollWidth 1440
PROBE desktop U-plain {"spans":0,"text":"🇩🇪\nGermany\n🇮🇹\nItaly"}
PROBE desktop plain scrollWidth 1440
PROBE desktop U-add fields (start blank) [{"label":"Visit date, Spain (optional)","value":"","min":null,"max":null,"font":"14px","height":26}]
PROBE desktop add scrollWidth 1440
PROBE desktop U7 pin tip France "🇫🇷France ZQTR1U Ann · Visited 13 Mar 2026"
PROBE desktop U7 outline tip DE "🇩🇪Germany ZQTR1U Ann · Visited May 1 – May 5, 2026"
PROBE desktop U7 outline tip FR "🇫🇷France ZQTR1U Ann · Visited 13 Mar 2026"
TR1U PROBE OK desktop
PROBE phone U-page lines [{"text":"Yosemite 11 Mar 2026","date":"11 Mar 2026","overlap":false},{"text":"🇯🇵 Zqville, Japan 12 Mar 2026","date":"12 Mar 2026","overlap":false},{"text":"🇫🇷 Zqtown, France(No pin of its own) 13 Mar 2026","date":"13 Mar 2026","overlap":false},{"text":"🇫🇷 France 14 Mar 2026","date":"14 Mar 2026","overlap":false},{"text":"California","date":null,"overlap":false}]
PROBE phone page scrollWidth 390
PROBE phone U-edit fields [{"label":"Visit date, France (optional)","value":"2026-03-14","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Zqville, Japan (optional)","value":"2026-03-12","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, California (optional)","value":"","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Yosemite (optional)","value":"2026-03-11","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Zqtown, France (optional)","value":"2026-03-13","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44}]
PROBE phone edit scrollWidth 390
PROBE phone U-edit after To=2026-03-12 [["Visit date, France (optional)","","2026-03-10","2026-03-12"],["Visit date, Zqville, Japan (optional)","2026-03-12","2026-03-10","2026-03-12"],["Visit date, California (optional)","","2026-03-10","2026-03-12"],["Visit date, Yosemite (optional)","2026-03-11","2026-03-10","2026-03-12"],["Visit date, Zqtown, France (optional)","","2026-03-10","2026-03-12"]]
PROBE phone U-edit after No date [["Visit date, France (optional)","",null,"2026-12-30"],["Visit date, Zqville, Japan (optional)","2026-03-12",null,"2026-12-30"],["Visit date, California (optional)","",null,"2026-12-30"],["Visit date, Yosemite (optional)","2026-03-11",null,"2026-12-30"],["Visit date, Zqtown, France (optional)","",null,"2026-12-30"]]
PROBE phone edit-undated scrollWidth 390
PROBE phone U-plain {"spans":0,"text":"🇩🇪\nGermany\n🇮🇹\nItaly"}
PROBE phone plain scrollWidth 390
PROBE phone U-add fields (start blank) [{"label":"Visit date, Spain (optional)","value":"","min":null,"max":null,"font":"16px","height":44}]
PROBE phone add scrollWidth 390
TR1U PROBE OK phone
exit=0
```
- Phone: `document.documentElement.scrollWidth` is 390 on every page state; every date field computes `16px` and is 44 px
  tall; desktop fields are 14 px.
- One screenshot read (`phone-edit-form.png`, shrunk with `sips -Z 900`): the chips wrap their date and remove button together
  under a long label; chip corners changed from `rounded-full` to `rounded-2xl` so a wrapped chip is not an oval (identical
  look on one line). Full-size PNGs left in the session scratchpad only, never in the repository.
- The pin tip and outline tip for France read `Visited 13 Mar 2026` (the earliest support: its town on the 13th, the country on
  the 14th), the outline tip for an undated Germany reads the period label.

## Amendments needed (not applied to SPEC.md, which is frozen)

1. A2-tests: R3 changes every item response's place / city entries, so the six integration test files listed above need their
   expected literals extended with `visitedOn: null`. The spec's "Existing tests that change" omits them. Edits made, additive
   only, listed line by line above; orchestrator to accept or reject.
2. A2-#19: the money-figure grep matches SQL placeholders in files the task must modify (including the frozen `db/schema.sql`).
   Suggested replacement (bash): judge ADDED lines only, after rewriting SQL placeholders (`$n` followed by `::`, a space, `)`,
   `]`, `, ` or the end of the line):
   `git diff -U0 HEAD | grep -E '^\+[^+]' | grep -E '[$][0-9]' | sed -E 's/[$][0-9]+(::|[ )]|\]|, |$)/PLACEHOLDER\1/g' | grep -cE '[$][0-9]'`
   Measured on this tree: `0`. Control (run in the session, inputs not copied here because they are money-shaped on purpose):
   three lines, one a dollar sign before a decimal amount, one before a comma-grouped amount, one a SQL line with `$1` and
   `$2::int[]`, print `2` (both money-shaped lines caught, the placeholders not). Untracked new files
   would still need their own scan (the original command skips them too).
3. #11 known failures: add the two pre-existing `travelPage.test.ts` TB-P3 failures to the known list (they fail on the tree
   without this task's app code).


---

# Cycle 2 (G3 BLOCK B1, 2026-12-30)

## The fix

B1: a half-finished period edit blanked in-range dates for good (backspace in the To year, a cleared day To segment, "No date"
ticked then unticked), and Save then sent `visitedOn: null`.

- `apps/web/lib/travel/travelPage.ts`: `TravelItemFormValue` gains `dateSource`, the date the user last GAVE each place and city
  (keyed by the same identities `samePlaces` / `sameCities` use). Only the date field (`setPlaceDate`, `setCityDate`),
  `formValueOf` (from the stored dates) and removing an entry (`removeFormPlace`, `removeFormCity`, which also makes a re-added
  place start empty) change it. `blankStaleDates` now derives every SHOWN date from its source copy with the same
  `tripPlaceDateProblem` rule on every period change: blank at once while the typed period refuses it (R6's visible
  blanking kept), back as soon as the period admits it again. The request builders still read only the shown dates;
  `dateSource` is never sent. `formDatePeriod` / `placeDateBounds` / `blankStaleDates` take `endOpen`: when a month or year
  form shows its own To field, a blank `end` is a To still being typed, so it counts as incomplete (no bounds, nothing
  blanked). A day period's blank To stays the one-day period it was.
- `apps/web/components/TripItemForm.tsx`: the date fields and remove buttons call those helpers; `setPeriod` passes
  `endOpen` (the To field's visibility after the caller's own change: `false` for a precision change and for "Just one
  month/year").
- N2 not taken (switching to `to_char` touches every read, and `visited_on::text` has the same DateStyle dependence as
  `pgToday`). N3 accepted by the orchestrator as A3.
- Contracts, migration and `db/schema.sql` untouched; G1 digests still `OK`.

## New tests (TR1U-U6, G3 B1 block in `apps/web/lib/travel/placeDateUi.test.ts`, 7 tests; the file now has 41)
- (a) month 2026-03..2026-05 (place 10 Apr, town 20 May): To year backspaced (`end: ''` with To shown) blanks nothing and
  shows no bounds; retyped, `editItemBody` is `{}`. Also the collapsed reading (blank To as one month): both dates hidden,
  then restored when `end` comes back, body `{}`.
- (b) day To cleared then retyped: the date is hidden, then restored, body `{}`.
- (c) Upcoming 2099 item, "No date" ticked then unticked: both future dates hidden, then restored, body `{}`.
- (d) period genuinely narrowed to 2026-03..2026-04: the 20 May town blanks at once and the body sends it as `visitedOn: null`
  beside the new period.
- A date the user cleared, and a place removed then added again, stay empty across later period changes (`dateSource` empty).
- A date typed while the period hides another is the source the next change judges.

## Probe (`plan/tasks/TR1u-place-visit-date/probe.mjs`, extended with the reviewer's B1 probe), exit 0, desktop and 390 px
The B1 item (`ZQTR1U Months`, month 2026-03..2026-05, France 2026-04-10, town 2026-05-20, its own member so Ann's map facts are
unchanged): Edit, focus the To year, Backspace (`202`), type `6` (`2026`), read every `input[data-place-date]`, Save, read the DB.
```
PROBE desktop U-page lines [{"text":"Yosemite 11 Mar 2026","date":"11 Mar 2026","overlap":false},{"text":"🇯🇵 Zqville, Japan 12 Mar 2026","date":"12 Mar 2026","overlap":false},{"text":"🇫🇷 Zqtown, France(No pin of its own) 13 Mar 2026","date":"13 Mar 2026","overlap":false},{"text":"🇫🇷 France 14 Mar 2026","date":"14 Mar 2026","overlap":false},{"text":"California","date":null,"overlap":false}]
PROBE desktop page scrollWidth 1440
PROBE desktop U-edit fields [{"label":"Visit date, France (optional)","value":"2026-03-14","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Zqville, Japan (optional)","value":"2026-03-12","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, California (optional)","value":"","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Yosemite (optional)","value":"2026-03-11","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26},{"label":"Visit date, Zqtown, France (optional)","value":"2026-03-13","min":"2026-03-10","max":"2026-03-14","font":"14px","height":26}]
PROBE desktop edit scrollWidth 1440
PROBE desktop U-edit after To=2026-03-12 [["Visit date, France (optional)","","2026-03-10","2026-03-12"],["Visit date, Zqville, Japan (optional)","2026-03-12","2026-03-10","2026-03-12"],["Visit date, California (optional)","","2026-03-10","2026-03-12"],["Visit date, Yosemite (optional)","2026-03-11","2026-03-10","2026-03-12"],["Visit date, Zqtown, France (optional)","","2026-03-10","2026-03-12"]]
PROBE desktop U-edit after No date [["Visit date, France (optional)","2026-03-14",null,"2026-12-30"],["Visit date, Zqville, Japan (optional)","2026-03-12",null,"2026-12-30"],["Visit date, California (optional)","",null,"2026-12-30"],["Visit date, Yosemite (optional)","2026-03-11",null,"2026-12-30"],["Visit date, Zqtown, France (optional)","2026-03-13",null,"2026-12-30"]]
PROBE desktop edit-undated scrollWidth 1440
PROBE desktop B1 fields before [["Visit date, Germany (optional)","","2026-03-01","2026-05-31"],["Visit date, France (optional)","2026-04-10","2026-03-01","2026-05-31"],["Visit date, Zqtown, France (optional)","2026-05-20","2026-03-01","2026-05-31"]]
PROBE desktop B1 after Backspace in the To year {"year":"202","fields":[["Visit date, Germany (optional)","",null,null],["Visit date, France (optional)","2026-04-10",null,null],["Visit date, Zqtown, France (optional)","2026-05-20",null,null]]}
PROBE desktop B1 after typing 6 {"year":"2026","fields":[["Visit date, Germany (optional)","","2026-03-01","2026-05-31"],["Visit date, France (optional)","2026-04-10","2026-03-01","2026-05-31"],["Visit date, Zqtown, France (optional)","2026-05-20","2026-03-01","2026-05-31"]]}
PROBE desktop B1 DB after Save "city:FR:2026-05-20, country:DE:NULL, country:FR:2026-04-10"
PROBE desktop b1 scrollWidth 1440
PROBE desktop U-plain {"spans":0,"text":"🇩🇪\nGermany\n🇮🇹\nItaly"}
PROBE desktop plain scrollWidth 1440
PROBE desktop U-add fields (start blank) [{"label":"Visit date, Spain (optional)","value":"","min":null,"max":null,"font":"14px","height":26}]
PROBE desktop add scrollWidth 1440
PROBE desktop U7 pin tip France "🇫🇷France ZQTR1U Ann · Visited 13 Mar 2026 ZQTR1U Bob · Visited 10 Apr 2026"
PROBE desktop U7 outline tip DE "🇩🇪Germany ZQTR1U Ann · Visited May 1 – May 5, 2026 ZQTR1U Bob · Visited Mar – May 2026"
PROBE desktop U7 outline tip FR "🇫🇷France ZQTR1U Ann · Visited 13 Mar 2026 ZQTR1U Bob · Visited 10 Apr 2026"
TR1U PROBE OK desktop
PROBE phone U-page lines [{"text":"Yosemite 11 Mar 2026","date":"11 Mar 2026","overlap":false},{"text":"🇯🇵 Zqville, Japan 12 Mar 2026","date":"12 Mar 2026","overlap":false},{"text":"🇫🇷 Zqtown, France(No pin of its own) 13 Mar 2026","date":"13 Mar 2026","overlap":false},{"text":"🇫🇷 France 14 Mar 2026","date":"14 Mar 2026","overlap":false},{"text":"California","date":null,"overlap":false}]
PROBE phone page scrollWidth 390
PROBE phone U-edit fields [{"label":"Visit date, France (optional)","value":"2026-03-14","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Zqville, Japan (optional)","value":"2026-03-12","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, California (optional)","value":"","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Yosemite (optional)","value":"2026-03-11","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44},{"label":"Visit date, Zqtown, France (optional)","value":"2026-03-13","min":"2026-03-10","max":"2026-03-14","font":"16px","height":44}]
PROBE phone edit scrollWidth 390
PROBE phone U-edit after To=2026-03-12 [["Visit date, France (optional)","","2026-03-10","2026-03-12"],["Visit date, Zqville, Japan (optional)","2026-03-12","2026-03-10","2026-03-12"],["Visit date, California (optional)","","2026-03-10","2026-03-12"],["Visit date, Yosemite (optional)","2026-03-11","2026-03-10","2026-03-12"],["Visit date, Zqtown, France (optional)","","2026-03-10","2026-03-12"]]
PROBE phone U-edit after No date [["Visit date, France (optional)","2026-03-14",null,"2026-12-30"],["Visit date, Zqville, Japan (optional)","2026-03-12",null,"2026-12-30"],["Visit date, California (optional)","",null,"2026-12-30"],["Visit date, Yosemite (optional)","2026-03-11",null,"2026-12-30"],["Visit date, Zqtown, France (optional)","2026-03-13",null,"2026-12-30"]]
PROBE phone edit-undated scrollWidth 390
PROBE phone B1 fields before [["Visit date, Germany (optional)","","2026-03-01","2026-05-31"],["Visit date, France (optional)","2026-04-10","2026-03-01","2026-05-31"],["Visit date, Zqtown, France (optional)","2026-05-20","2026-03-01","2026-05-31"]]
PROBE phone B1 after Backspace in the To year {"year":"202","fields":[["Visit date, Germany (optional)","",null,null],["Visit date, France (optional)","2026-04-10",null,null],["Visit date, Zqtown, France (optional)","2026-05-20",null,null]]}
PROBE phone B1 after typing 6 {"year":"2026","fields":[["Visit date, Germany (optional)","","2026-03-01","2026-05-31"],["Visit date, France (optional)","2026-04-10","2026-03-01","2026-05-31"],["Visit date, Zqtown, France (optional)","2026-05-20","2026-03-01","2026-05-31"]]}
PROBE phone B1 DB after Save "city:FR:2026-05-20, country:DE:NULL, country:FR:2026-04-10"
PROBE phone b1 scrollWidth 390
PROBE phone U-plain {"spans":0,"text":"🇩🇪\nGermany\n🇮🇹\nItaly"}
PROBE phone plain scrollWidth 390
PROBE phone U-add fields (start blank) [{"label":"Visit date, Spain (optional)","value":"","min":null,"max":null,"font":"16px","height":44}]
PROBE phone add scrollWidth 390
TR1U PROBE OK phone
exit=0
```

## Re-run acceptance (plain)

### #1, #7, #8, #10, #12
```
$ #1
exit=0
$ #7
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  1 passed (1)
      Tests  41 passed (41)
   Start at  22:30:21
   Duration  541ms (transform 55%, import 29%, tests 15%, worker 1%)
exit=0
$ #8
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  5 passed (5)
      Tests  147 passed (147)
   Start at  22:30:22
   Duration  756ms (transform 52%, import 38%, tests 9%, worker 1%)
exit=0
$ #10
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  1 passed (1)
      Tests  37 passed (37)
   Start at  22:30:25
   Duration  1.24s (tests 51%, import 25%, transform 24%)
exit=0
$ #12
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  205 passed (205)
      Tests  3865 passed (3865)
   Start at  22:30:26
   Duration  13.27s (tests 52%, import 33%, transform 13%, worker 1%)
    Isolate  205 workers spawned · ~137ms startup each (spawn + environment, per file)
             at least ~3.89s faster with isolate: false — reuses workers across files instead of one per file
exit=0
```
#12: 205 files, 3865 passed (cycle 1: 3858; plus the 7 new U6 cases).

### #3 `npm run lint; echo "exit=$?"`
```

> b8@0.1.0 lint
> eslint

Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.

/Users/andreianpilogov/Documents/b8/app/apps/web/app/login/page.tsx
  112:7  warning  Do not use `window.location.assign()` to navigate to internal Next.js pages. Use `redirect()` in the render phase, or `useRouter().push()` in Client Components' event handlers instead. See: https://nextjs.org/docs/messages/no-location-assign-relative-destination  @next/next/no-location-assign-relative-destination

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

### #21 `npm run build; echo "exit=$?"` (first 12 and last 6 lines of the output; exit=0)
```
$ #21

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 64ms
…
ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```
