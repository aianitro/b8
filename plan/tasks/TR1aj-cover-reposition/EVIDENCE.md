# TR1aj-cover-reposition — EVIDENCE (implementer)

Run 2026-12-31 on local `main` at `57560a1` plus the uncommitted TR1aj working tree. Every DB and integration command ran with
`DATABASE_URL=postgres://localhost/b8_tr1aj_throwaway` exported. Outputs below are plain (no `rtk`), copied from files the
commands wrote (`(cmd; echo "EXIT $?") > file 2>&1`). Nothing is committed.

## Summary

| # | Command | Result |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web` | exit 0 |
| 2 | `npm test` | exit 0 — 217 files, 4481 tests; `coverFocus.test.ts` (23) and `coverReposition.test.ts` (33) passed |
| 3 | migrate up → down → up + column count | exit 0; 2 after up, 0 after down (table still `t`), 2 after the second up |
| 4 | CHECK list + boundary inserts | four CHECK names; the four out-of-range inserts fail with the named check; 0/100 succeed; default reads `50.00|50.00` |
| 5 | integration `tripCover.test.ts` | exit 0 — 18 tests (see note on where the new route cases live) |
| 5b | integration `tripCover.test.ts` + `tripCoverFocus.test.ts` | exit 0 — 34 tests |
| 6 | integration `app/api/v1/trips/` | exit 0 — 12 files, 275 tests |
| 7 | integration `proxy.test.ts` | exit 0 — 8 tests |
| 8 | `packages/contracts/trips.test.ts` | exit 0 — 138 tests |
| 9 | `lib/travel/coverFocus.test.ts` | exit 0 — 23 tests |
| 10 | `coverReposition.test.ts` + `coverUi.test.ts` | exit 0 — 48 tests |
| 11 | the eight neighbouring UI suites | exit 0 — 218 tests |
| 12 | newest migration, schema greps | `1795700000000_trip_cover_focus.sql`, `2`, `1`; `git status --porcelain migrations` shows only that `??` |
| 13 | scope diff | empty |
| 14 | `npm run lint` / `npm run build` | both exit 0 (lint: 0 errors, 5 warnings, all in files this task does not touch) |

**Note on #5.** The spec lets the new route cases live in `tripCover.test.ts` or a sibling `tripCoverFocus.test.ts` (T6). They
are in the sibling, so command #5 as written runs the TR1ag cases (plus the one edited constraint pin) and command #6 runs the
new ones with the whole folder. Row 5b runs both files together so the 16 route controls have their own line.

## Edited existing assertions and fixtures (by design; no assertion weakened)

Exact-key pins gain `'coverFocus'` (required key, spec "Expected edits"):
- `apps/web/app/api/v1/trips/trips.test.ts` (T1A-I1 key list)
- `apps/web/app/api/v1/trips/travelItems.test.ts` (TV1-I2: `coverFocus: null` beside `coverVersion: null` in the `toEqual`, and the `Object.keys` list)
- `apps/web/app/api/v1/trips/tripBudget.test.ts` (T1C-I8 `KEYS` list)
- `apps/web/app/api/v1/trips/tripSuggest.test.ts` (T1B-I14 key list)

One pin NOT in the spec's list, forced by the frozen migration:
- `apps/web/app/api/v1/trips/tripCover.test.ts`, "has exactly the primary key, the foreign key, the content-type CHECK and the
  size CHECK": the exact `pg_constraint` list gains `c:trip_covers_focus_x_range` and `c:trip_covers_focus_y_range`. The TR1ag
  four are unchanged and still asserted. Without this edit #5 fails, because the G1 migration adds the two CHECKs.

Typed and untyped fixtures gain `coverFocus` with the matching value (`null` beside every `coverVersion: null`; `coverUi.test.ts`
`DETAIL`/`ROW` derive `coverVersion === null ? null : { x: 50, y: 50 }`), nothing else changed in them:
`apps/web/lib/tripBudgetUi.test.ts` (2), `lib/tripSuggestUi.test.ts`, `lib/tripsUi.test.ts`, `lib/domain/travelItems.test.ts`,
`lib/places/{antarcticaUi,placeSearchUi,territoryUi,travelCitiesUi}.test.ts`,
`lib/travel/{inlineEdit,travelUndatedUi,tripItemFormMarkup,travelPage,placeDateUi,coverUi}.test.ts`,
`lib/travel/newPlacesUi.test.ts` (2), `lib/travel/travelPageUi.test.ts` (2), `packages/contracts/trips.test.ts` (`core`),
`packages/contracts/placesTerritories.test.ts` (PL5-C6), `packages/contracts/travelCities.test.ts`.

The Add form's SSR hash pins, `coverUi.test.ts` #22 (no-photo row byte for byte) and every other TR1ag assertion are untouched
and pass.

## Tests added per file

| File | Tests | Covers |
|---|---|---|
| `apps/web/lib/travel/coverFocus.test.ts` (new) | 23 | NC #20–#28 plus `overflowOf` |
| `apps/web/lib/travel/coverReposition.test.ts` (new) | 33 | NC #29–#40 |
| `apps/web/app/api/v1/trips/tripCoverFocus.test.ts` (new, integration) | 16 | NC #1–#16 |
| `packages/contracts/trips.test.ts` (added `T1AJ-C1..C3`) | 9 | NC #17–#19 |

Mutation probe (by hand, reverted): removing `focus_x = 50, focus_y = 50` from PUT's `DO UPDATE` makes
`tripCoverFocus.test.ts` "#3 and #13: a new photo resets the point…" fail (1 failed, 15 passed); restored and green again.

## Decisions worth a reviewer's eye

- **No new `useEffect` in `TripItemHeader`.** `newPlacesUi.test.ts` NP-W8 pins the head's `useEffect(` count at 1 (TR1ae), and
  #11 forbids editing it. So focusing the banner on entering move mode is a `requestAnimationFrame` in the menu handler, and
  Escape is handled by the banner's own `onKeyDown` (it also reaches there from Save/Cancel, which sit inside the banner). An
  Escape pressed after focus has left the banner entirely does not cancel; Cancel still does.
- **PUT resets the point** in its `DO UPDATE`; a fresh INSERT relies on the column defaults.
- **PATCH rounds once** with `Math.round(v * 100) / 100` before the UPDATE and answers from `RETURNING` (G1 deviation).
- **Palette.** The hero bar uses the TR1ag hero's own greys/white (`bg-black/60`, white Save with `text-gray-900`), following the
  file, not slate.
- **Sub-pixel overflow** (under 0.5 px) is treated as no overflow in `overflowOf`, so a float tail of an exact fit cannot throw
  the point to an edge; stated in the module comment and tested.

## Sample GET, three states (fabricated item on a scratch DB, `b8_tr1aj_probe`, since dropped)

Money fields are printed as a digest rather than values (AGENTS.md: no money-looking figures in tracked files); the digest is
identical in all three states, and `coverVersion` is equal before and after the reposition.

```
## state 1: GET /api/v1/trips/1, no photo
{"id":1,"name":"ZQ1AJ Sample","coverVersion":null,"coverFocus":null,"lineCount":2,"chargeCount":0}
money fields (estimate, actual, difference, budget, budgetDifference, chargeCount, lines, charges) sha256: 81edbdabfc1d8e89
## PUT /api/v1/trips/1/cover (fabricated landscape JPEG)
{"success":true,"data":{"coverVersion":2}}
## state 2: GET /api/v1/trips/1, photo never repositioned
{"id":1,"name":"ZQ1AJ Sample","coverVersion":2,"coverFocus":{"x":50,"y":50},"lineCount":2,"chargeCount":0}
money fields (estimate, actual, difference, budget, budgetDifference, chargeCount, lines, charges) sha256: 81edbdabfc1d8e89
## PATCH /api/v1/trips/1/cover {"x":20,"y":80}
{"success":true,"data":{"coverFocus":{"x":20,"y":80}}}
## state 3: GET /api/v1/trips/1, photo repositioned
{"id":1,"name":"ZQ1AJ Sample","coverVersion":2,"coverFocus":{"x":20,"y":80},"lineCount":2,"chargeCount":0}
money fields (estimate, actual, difference, budget, budgetDifference, chargeCount, lines, charges) sha256: 81edbdabfc1d8e89
## list row: GET /api/v1/trips?tab=past
{"id":1,"coverVersion":2,"coverFocus":{"x":20,"y":80}}
```

## Headless probe (evidence, not a gate)

Pattern of memory "phone UI verification harness": `apps/web/.next/dev` deleted first, temporary `allowedDevOrigins` in
`next.config.ts` (reverted; `git diff apps/web/next.config.ts` empty), dev server on a fresh scratch DB `b8_tr1aj_probe` with a
minted session and one fabricated trip (30 fabricated countries added so the phone page scrolls), headless Chrome over CDP.
Photos are a landscape (1600x900) and a portrait (900x1600) JPEG drawn on a canvas in the page and uploaded through the real file
input with `DOM.setFileInputFiles`. Desktop 1440x900 with real mouse events; phone 390x844 with touch emulation and real
`Input.dispatchTouchEvent` drags. Screenshots kept in the session scratchpad, not committed. Probe DB dropped, server stopped.

```
PASS  desktop: no photo yet, no hero
PASS  desktop: landscape uploaded through the file input, hero shows
PASS  desktop: new photo is centred  — 50% 50%
PASS  desktop: not moving → no touch-none on hero
PASS  desktop: name edit opens outside move mode
PASS  desktop: ⋯ → Reposition photo enters move mode with the hint
PASS  desktop: moving → touch-none on hero
PASS  desktop: content layer inert while moving
PASS  desktop: a point on the name hits the banner, not the name, while moving
PASS  desktop: banner focused on entering move mode
PASS  desktop: dragging down lowers y  — 50% 7.14%
PASS  desktop: dragging far down clamps y at 0%  — 50% 0%
PASS  desktop: dragging far up clamps y at 100%  — 50% 100%
PASS  desktop: wide landscape has no horizontal overflow, x stays 50  — 50% 100%
PASS  desktop: Escape restores 50% 50% and leaves move mode  — 50% 50%
PASS  desktop: Escape sent no request
PASS  desktop: touch-none gone after Escape
PASS  desktop: Cancel restores 50% 50%  — 50% 50%
PASS  desktop: Cancel sent no request
PASS  desktop: two ArrowDown raise y to 60  — 50% 60%
PASS  desktop: ArrowUp lowers y to 55  — 50% 55%
PASS  desktop: Save sends exactly one PATCH  — PATCH /api/v1/trips/1/cover
PASS  desktop: no GET of /cover after Save  — PATCH /api/v1/trips/1/cover
PASS  desktop: position after Save is the dragged one  — 50% 40.71% → 50% 40.71%
PASS  desktop: Save with an unchanged point sends no request
PASS  desktop: after reload the hero shows the saved position  — 50% 40.71% vs 50% 40.71%
PASS  desktop: /travel list thumbnail shows the same position  — 50% 40.71%
PASS  phone: no sideways scroll (not moving)  — 390
PASS  phone: Reposition photo entry at least 44 px tall  — 44
PASS  phone: Save and Cancel at least 44 px tall  — 44 / 44
PASS  phone: no sideways scroll (moving)  — 390
PASS  phone: touch drag up inside the banner does not scroll the page (scroller: DIV 2173/844)  — scrollTop 0 → 0
PASS  phone: touch drag up raises y  — 50% 40.71% → 50% 100%
PASS  phone: Cancel restores the stored position, no request  — 50% 40.71% 
PASS  phone: touch-none gone after Cancel
PASS  phone: outside move mode a touch drag on the banner scrolls the page (the lock was move mode only)  — 147
PASS  desktop: Replace (portrait) returns the hero to 50% 50%  — 50% 50%
PASS  desktop: portrait also pans vertically, drag down lowers y  — 50% 43.97%
```

Limits: "Replace photo" was exercised by setting the file input Replace opens (a headless file chooser cannot be clicked), not by
the menu click itself; the menu entry's wiring is covered by the TR1ag tests. The phone's landscape photo overflows the 390 px
banner by only a few pixels, so the phone drag clamps at once (the direction check still holds). Not tried on a real phone or in
Safari.

## Gift surface

No registry diff (#13 empty); no HTTP PAGES entry; `apps/web/scripts/gifts-surface-check.mjs` not run (no ledger row is read).

## Acceptance outputs (verbatim)

### #1
```
$ npx tsc --noEmit --incremental false -p apps/web
EXIT 0
```

### #2
```
$ npm test

> b8@0.1.0 test
> npm run test -w @b8/web


> @b8/web@0.1.0 test
> vitest run


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:37274) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37274) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  217 passed (217)
      Tests  4481 passed (4481)
   Start at  21:20:30
   Duration  15.68s (tests 52%, import 34%, transform 13%, worker 1%)

    Isolate  217 workers spawned · ~149ms startup each (spawn + environment, per file)
             at least ~4.48s faster with isolate: false — reuses workers across files instead of one per file

EXIT 0
```
Supplementary, to name the two new files (the default reporter prints no passing file names):
`npm test -w @b8/web -- --reporter=verbose | grep -E "(coverFocus|coverReposition)\.test\.ts" | sed -E 's/ > .*//' | sort | uniq -c`
```
  23  ✓ lib/travel/coverFocus.test.ts
  33  ✓ lib/travel/coverReposition.test.ts
```

### #3
```
$ npm run migrate:up && echo "after up: <count>" && npm run migrate:down && echo "after down: <count> table: <to_regclass>" && npm run migrate:up && psql … count

> b8@0.1.0 migrate:up
> node-pg-migrate up --envPath apps/web/.env.local

No migrations to run!
Migrations complete!
after up: 2

> b8@0.1.0 migrate:down
> node-pg-migrate down --envPath apps/web/.env.local

> Migrating files:
> - 1795700000000_trip_cover_focus
### MIGRATION 1795700000000_trip_cover_focus (DOWN) ###

-- Down Migration

-- NOT LOSSLESS: every stored focal point is discarded and every photo reads as centred again. The photos, their versions and
-- the table stay. Export trip_id, focus_x, focus_y as CSV first if any point matters.
ALTER TABLE trip_covers
  DROP COLUMN focus_y,
  DROP COLUMN focus_x;
;
DELETE FROM "public"."pgmigrations" WHERE name='1795700000000_trip_cover_focus';


Migrations complete!
after down: 0 table: t

> b8@0.1.0 migrate:up
> node-pg-migrate up --envPath apps/web/.env.local

> Migrating files:
> - 1795700000000_trip_cover_focus
### MIGRATION 1795700000000_trip_cover_focus (UP) ###
-- Up Migration

-- WHERE THE COVER PHOTO IS FRAMED (TR1aj, plan/tasks/TR1aj-cover-reposition/). Adds two columns to trip_covers (TR1ag,
-- 1795600000000_trip_covers.sql) and alters nothing else.
--
-- A TYPED INPUT, NOT A DERIVED VALUE. The owner drags the photo inside its frame and saves the spot; nothing is computed from
-- other rows, so storing it cannot go stale. focus_x and focus_y are CSS `object-position` percentages: 0 shows the photo's left
-- (top) edge, 100 its right (bottom), 50 is centred. 0 is a real value, not "unset".
--
-- NOT NULL DEFAULT 50, NOT NULLABLE. A photo that was never repositioned is centred, which is exactly how TR1ag drew it, so 50
-- is the truth for every existing row and the default backfills them in the same statement (no UPDATE needed). There is no
-- "unknown" point: the absence of a photo is the absence of the ROW, and the payload's `coverFocus` is null exactly then.
--
-- NUMERIC(5,2): up to 100.00, two decimals, an exact decimal (never float). The route rounds ONCE to two decimals before the
-- write and answers the stored value; the CHECKs are the backstop for a value that bypasses the route.
--
-- THE ROUTE MUST KEEP THE IMAGE'S CACHE TOKEN. A reposition updates ONLY these two columns and never `version` or
-- `uploaded_at`, so the browser keeps its cached image. A replace upload must set both columns back to 50 in the same upsert's
-- DO UPDATE (a new photo is not framed like the old one); a remove drops the row, and the point with it.
ALTER TABLE trip_covers
  ADD COLUMN focus_x NUMERIC(5,2) NOT NULL DEFAULT 50
    CONSTRAINT trip_covers_focus_x_range CHECK (focus_x BETWEEN 0 AND 100),
  ADD COLUMN focus_y NUMERIC(5,2) NOT NULL DEFAULT 50
    CONSTRAINT trip_covers_focus_y_range CHECK (focus_y BETWEEN 0 AND 100);
;
INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1795700000000_trip_cover_focus', NOW());


Migrations complete!
2
EXIT 0
```

### #4
```
$ psql "$DATABASE_URL" -Atc "select conname from pg_constraint where conrelid='trip_covers'::regclass and contype='c' order by 1"
  then, per case: BEGIN; temp trip; INSERT INTO trip_covers (… , <col>) … RETURNING focus_x, focus_y; ROLLBACK
trip_covers_content_type
trip_covers_focus_x_range
trip_covers_focus_y_range
trip_covers_image_size
EXIT 0
-- focus_x = -0.01
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_focus_x_range"
DETAIL:  Failing row contains (51, image/jpeg, \xffd8ff, 2026-12-31 21:21:21.880411-08, 86, -0.01, 50.00).
-- focus_x = 100.01
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_focus_x_range"
DETAIL:  Failing row contains (52, image/jpeg, \xffd8ff, 2026-12-31 21:21:21.907615-08, 87, 100.01, 50.00).
-- focus_y = -0.01
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_focus_y_range"
DETAIL:  Failing row contains (53, image/jpeg, \xffd8ff, 2026-12-31 21:21:21.932336-08, 88, 50.00, -0.01).
-- focus_y = 100.01
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_focus_y_range"
DETAIL:  Failing row contains (54, image/jpeg, \xffd8ff, 2026-12-31 21:21:21.957338-08, 89, 50.00, 100.01).
-- focus_x = 0
0.00|50.00
INSERT 0 1
-- focus_x = 100
100.00|50.00
INSERT 0 1
-- focus_y = 0
50.00|0.00
INSERT 0 1
-- focus_y = 100
50.00|100.00
INSERT 0 1
-- default
50.00|50.00
INSERT 0 1
```

### #5
```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/tripCover.test.ts

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:38985) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:38985) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  1 passed (1)
      Tests  18 passed (18)
   Start at  21:21:37
   Duration  830ms (tests 45%, transform 30%, import 25%, setup 1%)

EXIT 0
```

### #5b
```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/tripCover.test.ts app/api/v1/trips/tripCoverFocus.test.ts

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:39011) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39011) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39017) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39017) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  2 passed (2)
      Tests  34 passed (34)
   Start at  21:21:38
   Duration  1.61s (tests 54%, import 28%, transform 18%, setup 1%)

EXIT 0
```

### #6
```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:39048) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39048) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2027-01-01T05:21:41.507Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
{"time":"2027-01-01T05:21:41.532Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:41.556Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I3 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:41.585Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:41.599Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I6 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:42.590Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:42.612Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:43.586Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"http"}
{"time":"2027-01-01T05:21:43.594Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:48.592Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"timeout"}
{"time":"2027-01-01T05:21:48.599Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I7 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I8 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:49.622Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"http"}
{"time":"2027-01-01T05:21:49.628Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I9 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:52.636Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I10 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:53.639Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:53.643Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:53.672Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:53.711Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I13 parent=Ohio keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:54.640Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:54.679Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:54.709Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:54.783Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:21:54.798Z","level":"info","scope":"trips","message":"trip deleted","count":1}
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:55.635Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"network"}
{"time":"2027-01-01T05:21:55.656Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:56.635Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"network"}
STUB-CALL I19 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
{"time":"2027-01-01T05:21:57.638Z","level":"warn","scope":"geocode","message":"city lookup failed","failure":"network"}
{"time":"2027-01-01T05:21:57.672Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL I22 parent=Illinois keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=California keys=accept-language,addressdetails,city,countrycodes,format,limit,state
STUB-CALL I22 parent=il keys=accept-language,addressdetails,city,countrycodes,format,limit
{"time":"2027-01-01T05:22:00.651Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL total 18
(node:39117) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39117) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2027-01-01T05:22:01.061Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
{"time":"2027-01-01T05:22:01.083Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.104Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.135Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.159Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.186Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.196Z","level":"info","scope":"trips","message":"trip created","count":1}
PL5-SAMPLE-MAP {"members":[{"id":4,"pinColor":"gold","counts":{"countries":1,"states":0,"parks":0,"territories":2,"cities":0}}],"facts":[{"memberId":4,"kind":"country","code":"FR","status":"visited","itemId":135,"label":"2001"},{"memberId":4,"kind":"territory","code":"GL","status":"visited","itemId":135,"label":"2001"},{"memberId":4,"kind":"territory","code":"NC","status":"planned","itemId":136,"label":"2099"},{"memberId":4,"kind":"territory","code":"PF","status":"visited","itemId":135,"label":"2001"}]}
{"time":"2027-01-01T05:22:01.210Z","level":"info","scope":"trips","message":"trip created","count":1}
PL5-SAMPLE-MAP-CITY {"members":[{"id":4,"pinColor":"gold","counts":{"countries":0,"states":0,"parks":0,"territories":1,"cities":1}}],"facts":[{"memberId":4,"kind":"territory","code":"PF","status":"visited","itemId":137,"label":"2001","pinless":true}],"cityFacts":[{"memberId":4,"name":"Papeete","parentKind":"territory","code":"PF","lat":-17.5334,"lon":-149.5667,"status":"visited","itemId":137,"label":"2001"}]}
{"time":"2027-01-01T05:22:01.220Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:01.234Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=pf
{"time":"2027-01-01T05:22:01.244Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=pf
{"time":"2027-01-01T05:22:02.252Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:02.286Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:02.306Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:02.355Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:02.374Z","level":"info","scope":"trips","message":"trip deleted","count":1}
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=gl
{"time":"2027-01-01T05:22:03.256Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:03.307Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:03.330Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:03.360Z","level":"info","scope":"trips","message":"trip created","count":1}
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=ms
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit,state countrycodes=us
{"time":"2027-01-01T05:22:05.260Z","level":"info","scope":"trips","message":"trip created","count":1}
(node:39131) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39131) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39142) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39142) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39148) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39148) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2027-01-01T05:22:07.870Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
{"time":"2027-01-01T05:22:07.892Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:07.930Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:07.965Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:07.986Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:07.997Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.006Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.034Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.041Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.048Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.082Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.094Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.109Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.121Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.146Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.164Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.175Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.198Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.226Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.233Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.247Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.259Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.273Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.287Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.294Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.306Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.356Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.367Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.382Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.395Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.408Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:08.418Z","level":"info","scope":"trips","message":"trip created","count":1}
(node:39156) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39156) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39163) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39163) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2027-01-01T05:22:09.695Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
{"time":"2027-01-01T05:22:09.699Z","level":"info","scope":"auth","message":"invitation created"}
{"time":"2027-01-01T05:22:09.703Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"invitation"}
(node:39163) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0. Use async/await or an external async flow control mechanism instead.
{"time":"2027-01-01T05:22:09.911Z","level":"info","scope":"trips","message":"trip deleted","count":1}
(node:39165) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39165) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39178) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39178) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39181) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39181) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39184) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39184) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2027-01-01T05:22:12.551Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
{"time":"2027-01-01T05:22:12.574Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.617Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.645Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.666Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.680Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.689Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.717Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.724Z","level":"info","scope":"trips","message":"trip created","count":1}
PL6-SAMPLE-MAP {"members":[{"id":149,"pinColor":"teal","counts":{"countries":0,"states":0,"parks":0,"territories":0,"cities":0}},{"id":150,"pinColor":"gold","counts":{"countries":1,"states":0,"parks":0,"territories":1,"cities":0}}],"facts":[{"memberId":149,"kind":"territory","code":"AQ","status":"planned","itemId":684,"label":"2099"},{"memberId":150,"kind":"country","code":"CL","status":"visited","itemId":683,"label":"2001"},{"memberId":150,"kind":"territory","code":"AQ","status":"visited","itemId":683,"label":"2001"}]}
{"time":"2027-01-01T05:22:12.736Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.747Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2027-01-01T05:22:12.774Z","level":"info","scope":"trips","message":"trip deleted","count":1}
(node:39190) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39190) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  12 passed (12)
      Tests  275 passed (275)
   Start at  21:21:40
   Duration  32.31s (tests 92%, import 7%, transform 1%)

EXIT 0
```

### #7
```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts proxy.test.ts

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

{"time":"2027-01-01T05:22:14.267Z","level":"warn","scope":"proxy","message":"legacy API path used; the /api/v1 rewrite is still load-bearing","path":"/api/accounts"}
{"time":"2027-01-01T05:22:14.304Z","level":"warn","scope":"proxy","message":"legacy API path used; the /api/v1 rewrite is still load-bearing","path":"/api/accounts"}
{"time":"2027-01-01T05:22:14.338Z","level":"warn","scope":"proxy","message":"legacy API path used; the /api/v1 rewrite is still load-bearing","path":"/api/accounts"}
{"time":"2027-01-01T05:22:14.339Z","level":"info","scope":"auth","message":"session revoked"}

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  21:22:13
   Duration  724ms (tests 57%, import 32%, transform 10%, setup 1%)

EXIT 0
```

### #8
```
$ npm test -w @b8/web -- ../../packages/contracts/trips.test.ts

> @b8/web@0.1.0 test
> vitest run ../../packages/contracts/trips.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  138 passed (138)
   Start at  21:22:21
   Duration  231ms (transform 49%, import 30%, tests 20%, worker 1%)

EXIT 0
```

### #9
```
$ npm test -w @b8/web -- lib/travel/coverFocus.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/coverFocus.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  23 passed (23)
   Start at  21:22:22
   Duration  136ms (transform 59%, import 20%, tests 15%, worker 6%)

EXIT 0
```

### #10
```
$ npm test -w @b8/web -- lib/travel/coverReposition.test.ts lib/travel/coverUi.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/coverReposition.test.ts lib/travel/coverUi.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  2 passed (2)
      Tests  48 passed (48)
   Start at  21:22:23
   Duration  487ms (transform 49%, import 44%, tests 7%, worker 1%)

EXIT 0
```

### #11
```
$ npm test -w @b8/web -- lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/travel/newPlacesUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts lib/travel/inlineEdit.test.ts lib/travel/tripItemFormMarkup.test.ts lib/places/placeSearchUi.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/travel/newPlacesUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts lib/travel/inlineEdit.test.ts lib/travel/tripItemFormMarkup.test.ts lib/places/placeSearchUi.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  8 passed (8)
      Tests  218 passed (218)
   Start at  21:22:24
   Duration  1.06s (import 46%, transform 44%, tests 10%)

  Transform  transforming modules took 2.23s · 44% of tracked time, re-done on every run
             persist transforms across runs with fsModuleCache: true
             learn more: https://vitest.dev/guide/improving-performance#caching-between-reruns

EXIT 0
```

### #12
```
$ ls migrations | tail -1; grep -c "focus_x" db/schema.sql; grep -c "CREATE TABLE trip_covers" db/schema.sql; git status --porcelain migrations
1795700000000_trip_cover_focus.sql
2
1
?? migrations/1795700000000_trip_cover_focus.sql
EXIT 0
```

### #13
```
$ git diff --name-only HEAD -- apps/web/lib/giftSurfaceRegistry.ts apps/web/app/api/v1/transactions migrations/1795600000000_trip_covers.sql packages/contracts/receipts.ts
EXIT 0
```

### #14 lint
```
$ npm run lint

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

EXIT 0
```

### #14 build
```
$ npm run build

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 67ms

  Creating an optimized production build ...
✓ Compiled successfully in 3.2s
  Running TypeScript ...
  Finished TypeScript in 5.3s ...
  Collecting page data using 7 workers ...
(node:39489) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39489) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:39486) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
[... 146 lines of the route table elided by the implementer; full file kept locally ...]


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

EXIT 0
```
