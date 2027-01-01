# EVIDENCE — TR1ag-trip-cover-photo (implementer)

Every command was run by the implementer on 2026-12-31 from the repo root, with
`DATABASE_URL=postgres://localhost/b8_tr1ag_throwaway` exported for every database command (PostgreSQL 16.14). Output is
pasted verbatim except where a block is marked as filtered to its result lines (the full logs stay in the implementer's
scratchpad). All data is fabricated (`ZQ1AG …` names); no figure in this file comes from the owner's ledger.

## Summary

| # | Command | Result |
|---|---|---|
| 1 | `npx tsc --noEmit -p apps/web` | exit 0 |
| 2 | `npm test -w @b8/web` | **exit 1: 10 failures in 3 files under `packages/contracts/`** (see below; not fixed, reported upward) |
| 3 | migrate up → down → up + `to_regclass` | exit 0; after down `t` (null); after second up `t` |
| 4 | constraint list + three inserts | four names; svg, empty and oversize inserts each `violates check constraint` |
| 5 | `vitest … tripCover.test.ts` (integration) | exit 0, 18 passed |
| 6 | `npm test -w @b8/web -- lib/travel/coverPhoto.test.ts` | exit 0, 12 passed |
| 7 | `npm test -w @b8/web -- lib/travel/coverUi.test.ts` | exit 0, 15 passed |
| 8 | `npm test -w @b8/web -- lib/giftSurfaceWiring.test.ts` | exit 0, 13 passed |
| 9 | `grep -c "CREATE TABLE trip_covers" db/schema.sql` | `1` |
| 10 | the five UI suites | exit 0, 130 passed (one assertion changed, listed below) |
| 11 | `npm run lint`, `npm run build` | both exit 0 (lint: 5 pre-existing warnings, none in a touched file) |
| 14c | `vitest … proxy.test.ts` (integration) | exit 0, 8 passed |

### The acceptance #2 failure (BLOCKER for G2, not worked around)

The contract made `coverVersion` a REQUIRED key of `TripSummarySchema` / `TripDetailSchema`. Three contract test files
under `packages/contracts/` build a summary or detail fixture without it, so their `safeParse(...).success` assertions now
fail. The G1 tsc check did not catch them because `tsc -p apps/web` does not type-check those fixtures (they are untyped
object literals parsed at run time). The fix is the same one-key fixture addition G1 A1 allows (`coverVersion: null` in
`core` of `trips.test.ts`, in the summary literal of `placesTerritories.test.ts` PL5-C6, and in the summary literal of
`travelCities.test.ts`), but it lies under `packages/contracts/**`. The implementer's attempt to make that edit was refused
by the permission layer, so it was not made and not routed around. It needs the contract-guardian (or the orchestrator).

Proof the key is the only cause (a scratch parse of the `trips.test.ts` `core` summary, test file deleted after):

```
WITHOUT false [["coverVersion","Invalid input: expected number, received undefined"]]
WITH true
```

`npm test -w @b8/web`, result lines (filtered):

```
⎯⎯⎯⎯⎯⎯ Failed Tests 10 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  ../../packages/contracts/placesTerritories.test.ts > PL5-C6 places are ordered country, state, park, territory, then code in byte order > a response lists them in that order and refuses another
 FAIL  ../../packages/contracts/travelCities.test.ts > PL4 trips.ts: cities beside places > a response needs cities (an empty array is a real answer) and takes the entry shape
 FAIL  ../../packages/contracts/trips.test.ts > T1A-C4 strict response schemas > accepts well-formed line, charge, summary and detail payloads
 FAIL  ../../packages/contracts/trips.test.ts > T1A-C4 strict response schemas > a detail holds at most 50 lines
 FAIL  ../../packages/contracts/trips.test.ts > T1B-C4 TR1a shapes are unchanged > a trip summary refuses a suggestionCount key and a detail refuses a suggestions key
 FAIL  ../../packages/contracts/trips.test.ts > T1C-C3 response shape > parses null and null, a set budget, and a zero budget with a negative difference
 FAIL  ../../packages/contracts/trips.test.ts > TV1-C2 trip schemas > a response of a dated item parses with the new keys; every new key is required
 FAIL  ../../packages/contracts/trips.test.ts > TV1-C2 trip schemas > TripSummary of an undated item parses with null period fields and the label Date unknown
 FAIL  ../../packages/contracts/trips.test.ts > TV1-C2 trip schemas > flags and tab agree: undated or went is past, needsConfirm is upcoming and dated, never both flags
 FAIL  ../../packages/contracts/trips.test.ts > TV1-C2 trip schemas > response places: catalog-valid, in the fixed order, distinct; member ids ascending and distinct
 Test Files  3 failed | 211 passed (214)
      Tests  10 failed | 4404 passed (4414)
exit=1
```

## 1 — tsc

```
$ npx tsc --noEmit -p apps/web
exit=0
```

## 3 — migrate up / down / up (throwaway DB)

The first `up` had nothing to run because the orchestrator had already applied 1795600000000 to the throwaway DB at G1.

```
$ npm run migrate:up
> b8@0.1.0 migrate:up
> node-pg-migrate up --envPath apps/web/.env.local
No migrations to run!
Migrations complete!
exit=0
$ npm run migrate:down
> b8@0.1.0 migrate:down
> node-pg-migrate down --envPath apps/web/.env.local
> Migrating files:
> - 1795600000000_trip_covers
### MIGRATION 1795600000000_trip_covers (DOWN) ###
-- Down Migration
-- NOT LOSSLESS: every stored cover photo is discarded with the table, and the version sequence with it (it is owned by the
-- column). The photos have no other copy. Back the table up as CSV first if any matter.
DROP TABLE trip_covers;
;
DELETE FROM "public"."pgmigrations" WHERE name='1795600000000_trip_covers';
Migrations complete!
exit=0
$ psql "$DATABASE_URL" -Atc "select to_regclass('trip_covers') is null"
t
$ npm run migrate:up && psql "$DATABASE_URL" -Atc "select to_regclass('trip_covers') is not null"
> b8@0.1.0 migrate:up
> node-pg-migrate up --envPath apps/web/.env.local
> Migrating files:
> - 1795600000000_trip_covers
### MIGRATION 1795600000000_trip_covers (UP) ###
-- Up Migration
-- ONE COVER PHOTO PER TRAVEL ITEM (TR1ag, plan/tasks/TR1ag-trip-cover-photo/). Adds one sequence and one table; alters
-- nothing that exists.
--
-- IN POSTGRES, NOT ON A DISK BESIDE IT, for the reason transaction_receipts gives (1792500000000_transaction-receipts.sql):
-- the nightly pg_dump is this app's one backup, and a photo kept as a file would need a second backup and a reconciliation
-- between row and file. The cost is dump size, which the size bound below keeps small: the browser shrinks the photo to
-- 2000 px on the long edge and re-encodes it as JPEG before it is sent.
--
-- The sequence is created first because the table's default reads it, and it is handed to the column (OWNED BY) after the
-- table exists so that dropping the table drops it too.
--
-- ONE PER ITEM. The primary key is the item, so uploading again replaces. There is no gallery.
--
-- ON DELETE CASCADE: a cover for an item that no longer exists is an orphan nobody can reach. Deleting the PHOTO never
-- deletes the item (the foreign key points from the photo to the item, not back).
--
-- NULL MEANS NO PHOTO, AS ABSENCE OF A ROW. There is no nullable image column and no "has_cover" flag on trips: an item has
-- a photo exactly when a row exists here, so the two can never disagree.
CREATE SEQUENCE trip_cover_version_seq AS BIGINT MINVALUE 1 START 1;
CREATE TABLE trip_covers (
  trip_id     INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  -- What the bytes are, checked against their magic number by the route before the write (the request header is ignored).
  -- Served back verbatim as the response's Content-Type, so only image types a browser renders inertly. SVG is not listed.
  content_type TEXT NOT NULL
                 CONSTRAINT trip_covers_content_type CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image        BYTEA NOT NULL
                 -- 4 MiB. The browser sends far less; this is the backstop against a raw camera file posted by hand, and
                 -- it sits under the proxy's 10 MB body buffer so a body the route reads is always a whole one.
                 CONSTRAINT trip_covers_image_size CHECK (octet_length(image) BETWEEN 1 AND 4194304),
  -- WHEN it was stored. Information only: it is NOT the cache token, because two replaces within one clock tick (or after a
  -- clock step) can share a timestamp, and a repeated token keeps the old picture in the browser.
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- THE CACHE TOKEN the item payloads expose as `coverVersion`, and the only thing the list and detail loaders read from this
  -- table (never `image`). It comes from a sequence, so it is strictly greater on every successful write, even two in the
  -- same millisecond, and it is NEVER REUSED: a per-row counter (`version + 1`) would restart at 1 after a photo is removed
  -- and a new one added, so the page would ask for `?v=1` again and the browser would serve the first, deleted photo from its
  -- cache. The route's upsert must set `version = nextval('trip_cover_version_seq')` in its DO UPDATE branch; a read never
  -- changes it. Gaps are harmless (a rolled-back write burns a number): consumers compare for equality only. It is an opaque
  -- positive integer, not a count, and not derived from any other column. No CHECK on it, by design: the sequence starts at 1.
  version      BIGINT NOT NULL DEFAULT nextval('trip_cover_version_seq')
);
ALTER SEQUENCE trip_cover_version_seq OWNED BY trip_covers.version;
;
INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1795600000000_trip_covers', NOW());
Migrations complete!
t
exit=0
```

## 4 and 9 — constraints, failing inserts, schema grep

```
PostgreSQL 16.14 (Homebrew) on aarch64-apple-darwin25.4.0, compiled by Apple clang version 21.0.0 (clang-2100.0.123.102), 64-bit
$ select conname from pg_constraint where conrelid=trip_covers order by 1
trip_covers_content_type
trip_covers_image_size
trip_covers_pkey
trip_covers_trip_id_fkey
$ svg insert
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_content_type"
DETAIL:  Failing row contains (50, image/svg+xml, \x00, 2026-12-31 20:05:03.339745-08, 1).
$ empty insert
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_image_size"
DETAIL:  Failing row contains (50, image/jpeg, \x, 2026-12-31 20:05:03.35929-08, 2).
$ oversize insert (4194305 bytes)
ERROR:  new row for relation "trip_covers" violates check constraint "trip_covers_image_size"
DETAIL:  Failing row contains (50, image/jpeg, \x00000000000000000000000000000000000000000000000000000000000000..., 2026-12-31 20:05:03.378875-08, 3).
$ rows
0
$ grep -c "CREATE TABLE trip_covers" db/schema.sql
1
```

The same three refusals, and the four-name list (filtered on `contype <> 'n'`), are also asserted inside
`tripCover.test.ts` in rolled-back transactions.

## 5 — route integration suite (verbose)

```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/tripCover.test.ts --reporter=verbose
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #1: an HTML body labelled image/jpeg is refused with a sentence and stores nothing 10ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #2: PNG bytes labelled image/jpeg are stored and served as image/png 60ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #3: SVG is refused and stores nothing 8ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #4: exactly 4 MiB is stored whole; one byte more is 413 with a sentence and stores nothing 113ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #5: an empty body is refused with a sentence and stores nothing 4ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #6: an unknown item is 404 NOT_FOUND on PUT, GET and DELETE, and nothing is inserted 3ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #7: malformed ids are 404 on PUT, GET and DELETE, never 500 9ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #8: an existing item with no photo is 404 with the same body as an unknown item 2ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #9: a second PUT replaces (one row, the second bytes), and every version is new; six in a row are pairwise distinct 27ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #10: GET carries the stored type, the exact length, nosniff, the sandbox CSP and a private (never public) cache 4ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #11: DELETE removes the photo (row gone, GET 404, version null) and keeps the item; a second DELETE is 200 9ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #12: deleting the item through DELETE /api/v1/trips/[id] leaves no cover row for it 3ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #13: the list carries a numeric version and never the bytes, with a 1 MiB photo stored 17ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #14: a photo changes no figure of an item with 2 lines and 3 charges, in the list or the detail 15ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #14b: a rename answers the current version, not null; a new item answers null 14ms
 ✓ app/api/v1/trips/tripCover.test.ts > cover photo route (TR1ag) > #14c: with no credential every method is 401, and a read-scope token may read but not write 4ms
 ✓ app/api/v1/trips/tripCover.test.ts > trip_covers constraints (acceptance #4) > has exactly the primary key, the foreign key, the content-type CHECK and the size CHECK 1ms
 ✓ app/api/v1/trips/tripCover.test.ts > trip_covers constraints (acceptance #4) > refuses an SVG type, an empty image and one byte over 4 MiB (each in a rolled-back transaction) 10ms
 Test Files  1 passed (1)
      Tests  18 passed (18)
exit=0
```

Mutation probes (each reverted immediately; the file was restored from a copy and diffed):
- Upsert's DO UPDATE set `version = trip_covers.version` instead of `nextval(...)`: `#9` fails (1 failed, 17 passed).
- PUT deletes the row right after writing it (a stub that answers 200 and stores nothing): 9 cases fail (#2, #4, #9, #10,
  #12, #13, #14, #14b, #14c).
- Registry line for `app/api/v1/trips/[id]/cover/route.ts` removed: `giftSurfaceWiring.test.ts` W4 fails with
  `"unclassified app/api/v1/trips/[id]/cover/route.ts"`.

## 6, 7, 8, 10 — pure suites

```
$ npm test -w @b8/web -- lib/travel/coverPhoto.test.ts
 Test Files  1 passed (1)
      Tests  12 passed (12)
exit=0
$ npm test -w @b8/web -- lib/travel/coverUi.test.ts
 Test Files  1 passed (1)
      Tests  15 passed (15)
exit=0
$ npm test -w @b8/web -- lib/giftSurfaceWiring.test.ts
 Test Files  1 passed (1)
      Tests  13 passed (13)
exit=0
$ npm test -w @b8/web -- lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/travel/newPlacesUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts
 Test Files  5 passed (5)
      Tests  130 passed (130)
exit=0
```

## 11 — lint and build

```
$ npm run lint
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
$ npm run build   (filtered to the result lines)
▲ Next.js 16.3.0 (Turbopack)
✓ Compiled successfully in 2.2s
  Running TypeScript ...
  Finished TypeScript in 2.1s ...
  Generating static pages using 7 workers (0/54) ...
  Generating static pages using 7 workers (13/54) 
  Generating static pages using 7 workers (26/54) 
  Generating static pages using 7 workers (40/54) 
✓ Generating static pages using 7 workers (54/54) in 189ms
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/cover
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/fare-watch
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
exit=0
```

The first build attempt failed type-checking on the implementer's own edit to `placeDateUi.test.ts` (`add[0]` possibly
undefined under the build's stricter check); fixed with `?? ''` and the build above is the rerun.

## 14c — proxy

```
$ npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts proxy.test.ts
 Test Files  1 passed (1)
      Tests  8 passed (8)
exit=0
```

The route calls `callerOf` first in every handler, exactly as every other trip handler does (it runs the boundary's own
`authorize`, so a handler reached directly refuses what the proxy would). It adds no rule of its own. `tripCover.test.ts`
#14c pins 401 for no credential on all three methods and 403 for a read-scope token on PUT and DELETE.

## Sample item responses (fabricated data, one with a photo and one without)

```
GET /api/v1/trips/<id> -> 200 {"name":"ZQ1AG sample with","coverVersion":82,"estimate":"12.50","actual":"0.00","difference":"12.50","chargeCount":0,"budget":null,"budgetDifference":null}
GET /api/v1/trips/<id> -> 200 {"name":"ZQ1AG sample without","coverVersion":null,"estimate":"12.50","actual":"0.00","difference":"12.50","chargeCount":0,"budget":null,"budgetDifference":null}
```

## Headless probe (desktop 1440×900 and phone 390×844, CDP, scratch DB `b8_tr1ag_probe`, dropped afterwards)

Dev server on the probe DB with a temporary `distDir`/`allowedDevOrigins` patch to `next.config.ts`, reverted afterwards
(`git diff next.config.ts` empty). Images were generated in the page (a 4000×3000 JPEG of gradients and circles, a
3000×4000 one for Replace, a transparent 80×40 PNG) and handed to the real file input; the chooser opened by Add/Replace
was intercepted. Screenshots stay in the scratchpad and are not committed.

```
PASS desktop no-photo: no hero, no img, one Add cover photo
PASS unreadable file: one sentence shown, no request sent, item unchanged — That file could not be read as an image. Try a JPEG or PNG.
PASS upload 4000x3000 (12 MP): hero shows without a reload — picked 1080418 bytes, stored 141407 image/jpeg 1, drawn 2000x1500
PASS stored size under 1 MiB and 2000x1500
PASS name edited in place on top of the hero (field is the topmost element) and saved
PASS hero still shown after the rename
PASS dates panel opens from the hero and is on top (not clipped, not under the photo)
PASS ⋯ menu on the hero offers Replace photo and Remove photo, on top
PASS Replace: new URL version, new picture shown, still one row — /api/v1/trips/2/cover?v=1 -> /api/v1/trips/2/cover?v=3, drawn 1500x2000
PASS Remove photo asks "Remove cover photo?" first; no DELETE sent before it is accepted
PASS Remove: hero gone, Add back, row deleted, item kept
PASS transparent PNG stored as JPEG with white, not black, under the transparency — pixel 255,255,255,255
PASS list: the row with a photo has one lazy thumbnail, the row without has none — 2:0:- 1:1:lazy
PASS 390 px /travel: no sideways scroll — scrollWidth 390
PASS 390 px /travel/[id] with a photo: no sideways scroll — scrollWidth 390
PASS 390 px: ⋯ on the hero is at least 44 px tall — 44px; hero 192px tall
PASS 390 px no photo: Add cover photo visible and at least 44 px; ⋯ at least 44 px — Add 44px, ⋯ 44px
PASS 390 px /travel/[id] without a photo: no sideways scroll
cover requests seen: 10
18/18 checks passed
```

Stored byte size after the client shrink of the fabricated 12-megapixel (4000×3000) photo: **141407 bytes** (under 1 MiB),
drawn back at 2000×1500. Versions seen in the URL went 1 → 3 on Replace: an upsert that takes the DO UPDATE branch also
burns the column default's `nextval` for the row it did not insert. That is a gap, and gaps are harmless by CONTRACT.md
(consumers compare for equality only); #9 proves every version is distinct.

## Changed assertions in existing suites

Fixture additions of `coverVersion: null` only (G1 A1, not assertion changes): `lib/places/antarcticaUi.test.ts`,
`lib/places/placeSearchUi.test.ts`, `lib/places/territoryUi.test.ts`, `lib/places/travelCitiesUi.test.ts`,
`lib/travel/inlineEdit.test.ts`, `lib/travel/newPlacesUi.test.ts` (2), `lib/travel/placeDateUi.test.ts`,
`lib/travel/travelPage.test.ts`, `lib/travel/travelPageUi.test.ts` (2), `lib/travel/travelUndatedUi.test.ts`,
`lib/travel/tripItemFormMarkup.test.ts`, `lib/tripBudgetUi.test.ts` (2), `lib/tripSuggestUi.test.ts`, `lib/tripsUi.test.ts`,
and `lib/domain/travelItems.test.ts` (runtime parse, not a tsc error).

Assertions changed:
1. `lib/travel/placeDateUi.test.ts` TR1U-U1 "equals the T6 hash measured before any edit" (acceptance #10 suite). The head
   of an item with no photo now carries the spec-required "Add cover photo" button and its hidden file input. The test now
   asserts exactly one of each, cuts both out, and compares the rest against the SAME pinned hash `30737f2b…` (unchanged).
   This is stronger than a re-pin: it proves everything else in the no-photo head is byte-identical to before.
2. Exact key-list pins gain `'coverVersion'` (integration suites, not in the acceptance list, run as a regression check):
   `app/api/v1/trips/trips.test.ts` T1A-I1, `app/api/v1/trips/travelItems.test.ts` TV1-I2 (two cases: `coverVersion: null`
   in the expected object and in the key list), `app/api/v1/trips/tripBudget.test.ts` T1C-I8,
   `app/api/v1/trips/tripSuggest.test.ts` T1B-I14. Each pinned the exact response keys, which the contract's new required key
   changes by design.

Integration regression run over `app/api/v1/trips`, `app/api/v1/travel` and `app/api/v1/transactions/[id]/trip` after those
edits: 342 passed, 54 failed, all 54 in `travel/travelPage.test.ts` (32) and `travel/travelYear.test.ts` (22) with
`` `cookies` was called outside a request scope `` — the pre-existing hold H-TR1ae-a (54 failures since TR1x/TR1ab), not
caused by this task.

## Scope and palette notes

- Receipts untouched: `lib/receipt.ts` (`checkReceipt`) is reused unchanged by the route; `lib/receiptUpload.ts` is not
  used because the spec asks for the size rule as a pure tested function and that helper inlines it. `coverPhoto.ts`
  follows it step for step (EXIF orientation, white under transparency, lower-quality retry over ~3 MiB, plus one more pass
  and a refusal before any request if still over 4 MiB).
- Both pages stay server components; the hero lives in the already-client `TripItemHeader`.
- Palette: the item page head and the list rows are `gray-*` (as the files are); the new controls follow that, not
  `slate-*`. On the photo: white text, `white/15` hovers, `black/80 → black/5` gradient.
- `TripNameEdit` and `TripDatesEdit` gained an optional `onPhoto` prop (default off renders exactly the old classes) so the
  title hover, the title field and the "add dates" hint stay readable on a dark photo.
- Registry diff is one line; no HTTP PAGES entry (no new page).
- `AGENTS.md` did not reappear dirty.
