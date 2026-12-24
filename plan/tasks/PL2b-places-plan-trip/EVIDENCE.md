# PL2b-places-plan-trip — EVIDENCE (implementation, G2 input)

Implementer, 2026-12-24. Every acceptance command #1 to #28 was run plain (not through rtk), in one
sequential `bash` run, from the repo root, with `U=postgresql://localhost/b8_pl2b_throwaway`,
`P="psql -d b8_pl2b_throwaway -v ON_ERROR_STOP=1 -Atq"`, `TMPDIR` set to the session scratch directory and
`PL2B_HARNESS=/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/pl2b-harness.mjs`. G0 amendments
A0a (Block S with `-uall`), A0b (store header reworded) and A0c (#24 anchored grep) are applied. Each
section below is the command as run and the verbatim tail of its output; the full outputs are kept outside
the repository in `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/acc/<n>.txt`.

## Summary

| # | Result | Key line |
|---|---|---|
| 1 | PASS | `exit=0` |
| 2 | PASS | `0` |
| 3 | PASS | `exit=0` (one informational "Pages directory cannot be found" notice from the Next lint plugin, not an error) |
| 4 | PASS | 3 files, 220 tests, `exit=0` (`placePlansTrip.test.ts` alone: 81 tests) |
| 5 | PASS | 5 files, 30 tests, `exit=0` |
| 6 | PASS | 5 files, 72 tests, `exit=0`; none of the five files in `git status` |
| 7 | PASS | `1794400000000_place_plan_trip` applied, `exit=0` |
| 8 | PASS | `1` |
| 9 | PASS | Block A as specified, record line `1` |
| 10 | PASS | Block B as specified |
| 11 | PASS | Block C as specified |
| 12 | PASS | 1 file, 16 tests (PL2b-I1 to I16), `exit=0` |
| 13 | PASS | 68 files, 615 tests, `exit=0` |
| 14 | PASS | 169 files, 2031 tests, `exit=0` |
| 15 | PASS | 2 files, 20 tests, `exit=0` |
| 16 | PASS | `exit=0`, `OK H1-H27` |
| 17 | PASS | `exit=0` |
| 18 | PASS | `exit=0`; `ƒ /api/v1/places/plans/[id]/trip` listed beside the three existing plan routes |
| 19 | PASS | `PLANTRIP OK desktop`, `PLANTRIP OK phone`, `142 ok, 0 FAIL`, `exit=0`; PNG widths 1440 and 390; `docs/` clean |
| 20 | PASS | nothing printed, `grep-exit=1` |
| 21 | PASS | `grep-exit=1` |
| 22 | PASS | `grep-exit=1` |
| 23 | PASS | `0`, then `grep-exit=1` |
| 24 | PASS | `1`, `1`, `13`, `0` |
| 25 | FOR THE ORCHESTRATOR | `6` changed lines; see "Deviation D1" (one line beyond the two field totals) |
| 26 | PASS | `1`, `1`, `1` |
| 27 | PASS | `grep-exit=1` |
| 28 | PASS | `exit=0` |

No known flake appeared in this run; no command was retried. Today's date (the 24th) is not the 1st, so
`yearEndMoves.test.ts` passed in #14 as expected.

### Full-suite counts (#14) against the baseline
GATES.md records no numeric unit-suite baseline. Derived instead: #14 is 169 files and 2031 tests; the two
new unit-tier files are `packages/contracts/placePlansTrip.test.ts` (81 tests, written at G1) and
`apps/web/lib/placePlansTripUi.test.ts` (6 tests), both listed by `npx vitest list --filesOnly`. The tree
before PL2b therefore counts 167 files and 1944 tests, which is the baseline plus 2 files as #14 expects.
`plansTrip.test.ts` is tier 2 and is counted in #13 (68 files, 615 tests).

## Deviations from the spec, stated plainly

- **D1 (needs an amendment decision at G2): one extra changed line in `apps/web/lib/placePlansUi.test.ts`.**
  PL2-UI8 asserted `git diff --quiet HEAD -- apps/web/components/TripForm.tsx apps/web/app/trips`, which
  fails as soon as `apps/web/app/trips/[id]/page.tsx` is edited, and the spec's own scope list requires that
  edit (the Places section). With the line unedited, #5 and #14 fail (`PL2-UI8 ... Command failed: git diff
  --quiet HEAD -- apps/web/components/TripForm.tsx apps/web/app/trips`). I changed only that line, adding the
  pathspec `':(exclude)apps/web/app/trips/[[]id]/page.tsx'`, so TripForm and every other file under
  `app/trips` (the list page included) are still guarded; I checked that an edit to `app/trips/page.tsx`
  still makes the command exit 1. No assertion was removed. This is why #25 prints 6, not 4. If the
  orchestrator rejects it, the alternative is an amendment that names this line.
- **D2: HARNESS (g) "the page has no 0" is asserted on the Places section only.** The rest of `/trips/[id]`
  is TR1a's and is out of scope; its Planned table prints the empty trip's real charge count, "0 charges".
  The harness prints that context as a `note` line at both widths instead of judging it.
- **D3: HARNESS (b) "row HTML equals the harness's independently built PL2a row".** The harness compares
  the P3 and P4 row markup with the same rows rendered while every `trip_id` is NULL, and asserts each row
  has one child and no `[data-plan-trip]`, rather than building the PL2a row HTML by hand. The byte-level
  PL2a guarantee is also held by the unedited PL2a-UI6 hash (re-asserted in PL2b-UI3).
- **D4: the link route validates the body before looking up the plan**, as `PUT /places/plans/[id]` does.
  An absent plan with a well-formed body (an unknown trip included) is 404 (PL2b-I5); an absent plan with a
  malformed body is 400. Q5's "whatever the body says" is read as "whatever trip the body names".
- **D5: two plans "identical but for their trip" (Q8, I12) cannot both exist**, because the unique key
  forbids two plans with the same place, date, precision and name (case aside). PL2b-I12 uses two plans that
  differ in their typed name and trip and asserts the SQL order equals `comparePlans` for a 12-plan mix.
- **D6: the trip page loads household members through `loadPlaces()`** (PL1's store, unedited) for the
  member dots, because `TripPlacesSchema` is strict `{ today, linked, available }` and has no members. It
  reads `household_members` and `place_visits` only; H26 stays green (#16).
- **D7: `writeFailure` is exported from the store** so PL2b-I15 can hand it the real 23503 errors Postgres
  raises for the trip and the member foreign keys. The trip check takes the trip row `FOR KEY SHARE`, so a
  race through the routes always ends in the "does not exist" refusal or a SET NULL after commit, and never
  reaches the 23503 branch; without the export, mutation M7 could not be killed deterministically.
- **D8: palette.** The new Places section on `/trips/[id]` follows the trips UI (gray, uppercase section
  heading like Charges); the plan form and rows follow the existing `/places` gray. No slate was added.

No contract flaw was found. Nothing under `packages/contracts/**`, `migrations/**` or `db/schema.sql` was
written by this step.

## Toolchain
- T6: `find apps/web packages/contracts migrations -flags +dataless ...` gave `0` before the run.
- T7: harness at `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/pl2b-harness.mjs`; database
  `b8_pl2b_throwaway`; `next start` over the #18 build on port 3198; seeds `ZQPL2B` members, trips and
  plans by SQL; writes PNGs to `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/`;
  `git status --porcelain docs/` is empty after the run (in #19's output).


## #1

```
npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"
```

```
exit=0
```

## #2

```
(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)
```

```
       0
```

## #3

```
npx eslint $(git ls-files -m -o --exclude-standard | grep -E '\.(ts|tsx|mjs)$'); echo "exit=$?"
```

```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

## #4

```
(cd apps/web && npx vitest run ../../packages/contracts/placePlans.test.ts ../../packages/contracts/placePlansFree.test.ts ../../packages/contracts/placePlansTrip.test.ts); echo "exit=$?"
```

```
 Test Files  3 passed (3)
      Tests  220 passed (220)
   Start at  10:57:58
   Duration  313ms (transform 46%, import 33%, tests 19%, worker 2%)

exit=0
```

## #5

```
(cd apps/web && npx vitest run lib/places/placePlans.test.ts lib/places/placePlansFree.test.ts lib/placePlansUi.test.ts lib/placePlansFreeUi.test.ts lib/placePlansTripUi.test.ts); echo "exit=$?"
```

```
 Test Files  5 passed (5)
      Tests  30 passed (30)
   Start at  10:57:59
   Duration  763ms (import 50%, transform 32%, tests 18%, worker 1%)

exit=0
```

## #6

```
(cd apps/web && npx vitest run lib/placesUi.test.ts lib/placesFillUi.test.ts lib/places/placesMap.test.ts lib/places/placesFill.test.ts ../../packages/contracts/places.test.ts); echo "exit=$?"; git status --porcelain apps/web/lib/placesUi.test.ts apps/web/lib/placesFillUi.test.ts apps/web/lib/places/placesMap.test.ts apps/web/lib/places/placesFill.test.ts packages/contracts/places.test.ts; echo "porcelain-lines=$(git status --porcelain apps/web/lib/placesUi.test.ts apps/web/lib/placesFillUi.test.ts apps/web/lib/places/placesMap.test.ts apps/web/lib/places/placesFill.test.ts packages/contracts/places.test.ts | wc -l)"
```

```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  5 passed (5)
      Tests  72 passed (72)
   Start at  10:58:00
   Duration  618ms (import 45%, transform 36%, tests 18%, worker 1%)

exit=0
porcelain-lines=       0
```

## #7

```
psql -d postgres -Atc "select 1"; dropdb --if-exists b8_pl2b_throwaway; createdb b8_pl2b_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations; echo "exit=$?"
```

Output (head, the pending list's last entry, the PL2b step and the end):

```
1
> Migrating files:
...
> - 1794300000000_place_plan_names
> - 1794400000000_place_plan_trip
...
### MIGRATION 1794400000000_place_plan_trip (UP) ###
-- Up Migration
-- Link a planned visit to a trip (plan/tasks/PL2b-places-plan-trip/SPEC.md Q1, Q8). Adds ONE nullable column,
-- place_plans.trip_id, a foreign key to trips(id) named place_plans_trip_id_fkey with ON DELETE SET NULL, and a partial
-- index place_plans_trip_idx. Nothing else changes: the unique key place_plans_place_date_key, the member table, the
-- memberless-plan trigger, place_visits and the trips table are untouched, and NO ROW IS SEEDED OR REWRITTEN (plans are
-- the household's own itinerary and this repository is public).
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. The column is new and nullable, every existing row gets NULL, and
-- no existing request or response changes meaning. One side effect on a neighbour, stated because it is the point of
-- the foreign key: deleting a trips row now sets trip_id to NULL on the plans that pointed at it. It does not make the
-- DELETE fail and does not change what the trips DELETE route answers. The Up needs no CSV backup (no existing row is
-- rewritten). The Down is NOT lossless in one respect; see the end of this header.
--
-- ─── WHAT trip_id MEANS ──────────────────────────────────────────────────────────────────────
--
--   trip_id IS NULL      — the plan is NOT linked to a trip. Every row that existed before this migration, and every
--                          plan whose trip was deleted or whose link was cleared. NULL means "unlinked", not "unknown".
--   trip_id IS NOT NULL  — the plan is linked to that one trip. A plan has at most one trip (a column is the whole
--                          relation); a trip has many plans. The plan keeps its own date: the trip's period never
--                          changes the plan and the plan's date never changes the trip.
--
-- The trip's NAME is never copied into place_plans; it is joined at read time, so a renamed trip shows its new name on
-- every linked plan.
--
-- ─── WHY ON DELETE SET NULL ──────────────────────────────────────────────────────────────────
--
-- A plan is the household's intent to visit a place; the trip is only a grouping. Deleting a trip must not delete
-- plans (CASCADE would) and must not refuse (RESTRICT / NO ACTION would turn a trip delete into an error for a reason
-- the trips page knows nothing about). SET NULL keeps the plan and clears only the link. The trips DELETE route is
-- not edited; it gains this effect from the foreign key alone.
--
-- ─── WHY THE LINK IS NOT IN THE UNIQUE KEY ───────────────────────────────────────────────────
--
-- place_plans_place_date_key is unchanged. Two plans on one place, date, precision and name collide whether or not
-- they point at different trips, so a link can never be used to create a duplicate.
--
-- ─── WHY THE INDEX IS PARTIAL ────────────────────────────────────────────────────────────────
--
-- place_plans_trip_idx serves the trip page ("the plans linked to this trip") and the SET NULL cascade from a trip
-- delete (without it a trip delete scans every plan). Most plans are unlinked and are never looked up by trip, so the
-- index covers only WHERE trip_id IS NOT NULL.
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- "Ended trip" (a trip whose last day is before today) and "past plan" are NOT constraints: a CHECK reading
-- CURRENT_DATE is not immutable and can break a restore. They are the route's rules, judged against the database's
-- CURRENT_DATE inside the transaction of the write they guard.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless in one respect: it DISCARDS every plan-to-trip link. Plans, their members, visits and the
-- trips themselves are never touched. Revert the application code (page, plan components, TripPlaces, store,
-- contract, the link route) first, so nothing selects or writes trip_id. Then back up (BUILD.md section 9.3), to a
-- path outside the repository, printing nothing:
--
--   \copy (SELECT p.id, p.place_kind, p.place_code, p.place_name, p.plan_date, p.plan_precision, p.trip_id, t.name AS trip_name FROM place_plans p JOIN trips t ON t.id = p.trip_id ORDER BY p.plan_date, p.id) TO '<a path outside the repo>/backup-place_plan_trip.csv' CSV HEADER
--
-- After a Down and a later Up the links can be re-created by hand from that file by plan id; no code does it.

ALTER TABLE place_plans
  ADD COLUMN trip_id INTEGER
    CONSTRAINT place_plans_trip_id_fkey REFERENCES trips(id) ON DELETE SET NULL;

CREATE INDEX place_plans_trip_idx ON place_plans (trip_id) WHERE trip_id IS NOT NULL;
;
INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1794400000000_place_plan_trip', NOW());


Migrations complete!
exit=0
```

## #8

```
$P -c "select count(*) from information_schema.columns where table_name='place_plans' and column_name='trip_id' and data_type='integer' and is_nullable='YES'"
```

```
1
```

## #9

```
Command block A (verbatim from SPEC.md, run as a script file)
```

```
seed=0
trip=0
linked=0
keystill=1
badtrip=1
tripdelete=0
1|0
trip2=0
linked2=0
plandelete=0
1
n
1
1
```

## #10

```
Command block B (verbatim from SPEC.md, run as a script file)
```

```
down=0
up=0
2|0
members=3
catalogdup=1
```

## #11

```
Command block C (verbatim from SPEC.md, run as a script file)
```

```
linked=0
down=0
0
2
1
members=3
catalogdup=1
up=0
0
```

## #12

```
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/places/plans/plansTrip.test.ts); echo "exit=$?"
```

```
{"time":"2026-12-24T20:58:06.017Z","level":"info","scope":"trips","message":"trip deleted","count":1}

 Test Files  1 passed (1)
      Tests  16 passed (16)
   Start at  10:58:05
   Duration  868ms (tests 51%, import 28%, transform 21%, setup 1%)

exit=0
```

## #13

```
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"
```

```
 Test Files  68 passed (68)
      Tests  615 passed (615)
   Start at  10:58:06
   Duration  77.58s (tests 75%, import 21%, transform 3%)

    Isolate  68 workers spawned · ~108ms startup each (spawn + environment, per file)
             at least ~7.25s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

## #14

```
(cd apps/web && npx vitest run); echo "exit=$?"
```

```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:64001) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:64001) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  169 passed (169)
      Tests  2031 passed (2031)
   Start at  10:59:24
   Duration  10.93s (tests 53%, import 33%, transform 13%, worker 1%)

    Isolate  169 workers spawned · ~141ms startup each (spawn + environment, per file)
             at least ~3.27s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

## #15

```
(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts lib/loyalty.test.ts); echo "exit=$?"
```

```
 Test Files  2 passed (2)
      Tests  20 passed (20)
   Start at  10:59:36
   Duration  1.99s (tests 76%, import 15%, transform 9%)

exit=0
```

## #16

```
rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > "$TMPDIR/h2b.txt"; echo "exit=$?"; tail -n 1 "$TMPDIR/h2b.txt"
```

```
exit=0
OK H1-H27
```

## #17

```
git diff --quiet HEAD -- packages/contracts/trips.ts packages/contracts/trips.test.ts packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/index.ts apps/web/lib/tripsStore.ts apps/web/lib/domain apps/web/lib/placesStore.ts apps/web/lib/places apps/web/app/api/v1/trips apps/web/app/api/v1/places/route.ts apps/web/app/api/v1/places/visits apps/web/app/api/v1/places/members apps/web/app/api/v1/places/plans/route.ts apps/web/app/api/v1/places/plans/[id]/route.ts apps/web/app/api/v1/places/plans/[id]/visited apps/web/app/api/v1/places/plans/plans.test.ts apps/web/app/api/v1/places/plans/plansFree.test.ts packages/contracts/placePlans.test.ts packages/contracts/placePlansFree.test.ts apps/web/components/PlacesMap.tsx apps/web/components/PlacePlanPlace.tsx apps/web/components/TripHeader.tsx apps/web/components/TripFigures.tsx apps/web/components/TripLines.tsx apps/web/components/TripCharges.tsx apps/web/components/TripSuggestions.tsx apps/web/components/TripCandidates.tsx apps/web/scripts apps/web/app/trips/page.tsx; echo "exit=$?"
```

```
exit=0
```

## #18

```
npm run build; echo "exit=$?"
```

```
✓ Running next.config.ts took 14ms
✓ Compiled successfully in 2.5s
✓ Generating static pages using 7 workers (52/52) in 209ms
├ ƒ /api/v1/places
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/places/plans
├ ƒ /api/v1/places/plans/[id]
├ ƒ /api/v1/places/plans/[id]/trip
├ ƒ /api/v1/places/plans/[id]/visited
├ ƒ /api/v1/places/visits/[memberId]/[kind]/[code]
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
├ ƒ /places
└ ƒ /trips/[id]
exit=0
```

## #19

```
node "$PL2B_HARNESS"; echo "exit=$?"; for f in /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/*.png; do echo "$f $(sips -g pixelWidth "$f" | tail -1)"; done; echo "docs-porcelain-lines=$(git status --porcelain docs/ | wc -l)"
```

```
ok desktop (a) /places 200 and scrollWidth <= innerWidth
ok desktop (a) /places?who=204 200 and scrollWidth <= innerWidth
ok desktop (a) /places?map=us&bucket=states 200 and scrollWidth <= innerWidth
ok desktop (a) /trips/641 200 and scrollWidth <= innerWidth
ok desktop (a) /trips/644 200 and scrollWidth <= innerWidth
ok desktop (a) /trips/647 200 and scrollWidth <= innerWidth
ok desktop (a) /trips/650 200 and scrollWidth <= innerWidth
ok desktop (a) /trips/651 200 and scrollWidth <= innerWidth
ok desktop (j) World pins, plan pins and fills identical with and without trip links
ok desktop (b) P1 has one trip link to T1
ok desktop (b) P2 has one trip link to T2
ok desktop (b) P5 has one trip link to T4
ok desktop (b) P6 has one trip link to T4
ok desktop (b) P7 has one trip link to T11
ok desktop (b) P3 and P4 rows have no trip link and equal their markup with nothing linked
ok desktop (b) P3 and P4 rows carry no extra node
ok desktop (b) P5 sits in Did you go? and keeps its trip link
ok desktop (b) the P7 row (60-character name, 80-character trip) does not widen the page
ok desktop (b) no trip name in an aria-label or title
  shot /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-places.png (painted height 8629)
ok desktop (c) Add plan opens the form
ok desktop (c) Trip select: first option "No trip", value empty, selected
ok desktop (c) Trip select font-size 14px (>= 16 under pointer: coarse)
ok desktop (c) at d(+22) the options are the harness's Q6 order, T1 first
ok desktop (c) T7, T8, T9 offered; T4, T5, T6 not
ok desktop (c) at d(+300) the list reorders, T11 first
ok desktop (c) the reorder keeps the selected trip
ok desktop (c) the new Greece row shows the T1 link
ok desktop (c) GET shows trip.id = T1, the date, and no name
ok desktop (e) a section headed Places
ok desktop (e) P1 and the Greece plan in comparePlans order
ok desktop (e) each row: label, date text, member dot, Unlink
ok desktop (e) Add lists P4 (overlapping) then P3, nothing linked or past
ok desktop (e) the section links to /places
ok desktop (k) every [data-trip-place] fits its width
  shot /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-trip.png (painted height 943)
ok desktop (e) adding P4 shows it in the linked list without a reload
ok desktop (e) GET shows P4 trip.id = T1
ok desktop (e) Unlink on P4 removes it and it is offered again
ok desktop (e) GET shows P4 with no trip key
ok desktop (f) T4 has no Add control
ok desktop (f) T4 shows the ended sentence
ok desktop (f) T4 lists P5 and P6
ok desktop (f) Unlink on P5 works
ok desktop (f) P5 still exists, unlinked
ok desktop (f) P5 is still in Did you go? on /places, now with no trip link
ok desktop (f) T7 (ends today) still offers the Add control
ok desktop (g) T10 shows No places linked yet.
ok desktop (g) no empty list box
ok desktop (g) the Places section has no "0"
note desktop (g) outside the Places section, the first "0" on the page: "lanned items yet. Not on a planned item 0 charges — — — Trip — — — CHARGES N"
ok desktop (d) Edit opens on P6
ok desktop (d) the ended T4 is the selected first option
ok desktop (d) the edit saves
ok desktop (d) the link to T4 is kept and the date moved
ok desktop (d) the No trip edit saves
ok desktop (d) No trip clears the link (no trip key)
ok desktop (d) T4 is no longer among the options
ok desktop (d) a duplicate shows the route's sentence inline
ok desktop (d) the sentence is red
ok desktop (d) what was typed is kept
ok desktop (k) every [data-plan-place] fits its width
ok desktop (k) /places has no sideways scroll
ok desktop (h) DELETE /api/v1/trips/<T1> answers 200
ok desktop (h) P1 and the Greece plan are listed with no trip link
ok desktop (h) no error on /places
ok desktop (h) place_plans still has both, unlinked
ok desktop (i) after Yes, P5 is gone from /places
ok desktop (i) T4 still exists and does not list P5
ok desktop (i) place_visits has IT for member 1 with the plan year
ok desktop (l) every request on the page's own origin (1128 seen)
ok desktop (l) no URL names tile, geocode, a trip or a typed name
PLANTRIP OK desktop
ok phone (a) /places 200 and scrollWidth <= innerWidth
ok phone (a) /places?who=207 200 and scrollWidth <= innerWidth
ok phone (a) /places?map=us&bucket=states 200 and scrollWidth <= innerWidth
ok phone (a) /trips/652 200 and scrollWidth <= innerWidth
ok phone (a) /trips/655 200 and scrollWidth <= innerWidth
ok phone (a) /trips/658 200 and scrollWidth <= innerWidth
ok phone (a) /trips/661 200 and scrollWidth <= innerWidth
ok phone (a) /trips/662 200 and scrollWidth <= innerWidth
ok phone (j) World pins, plan pins and fills identical with and without trip links
ok phone (b) P1 has one trip link to T1
ok phone (b) P2 has one trip link to T2
ok phone (b) P5 has one trip link to T4
ok phone (b) P6 has one trip link to T4
ok phone (b) P7 has one trip link to T11
ok phone (b) P3 and P4 rows have no trip link and equal their markup with nothing linked
ok phone (b) P3 and P4 rows carry no extra node
ok phone (b) P5 sits in Did you go? and keeps its trip link
ok phone (b) the P7 row (60-character name, 80-character trip) does not widen the page
ok phone (b) no trip name in an aria-label or title
  shot /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-places.png (painted height 38776)
ok phone (c) Add plan opens the form
ok phone (c) Trip select: first option "No trip", value empty, selected
ok phone (c) Trip select font-size 16px (>= 16 under pointer: coarse)
ok phone (c) at d(+22) the options are the harness's Q6 order, T1 first
ok phone (c) T7, T8, T9 offered; T4, T5, T6 not
ok phone (c) at d(+300) the list reorders, T11 first
ok phone (c) the reorder keeps the selected trip
ok phone (k) /places: every field computes font-size >= 16px with the form open
ok phone (k) Add plan, Edit, Yes, Remove and the Trip select are >= 44px tall
ok phone (c) the new Greece row shows the T1 link
ok phone (c) GET shows trip.id = T1, the date, and no name
ok phone (e) a section headed Places
ok phone (e) P1 and the Greece plan in comparePlans order
ok phone (e) each row: label, date text, member dot, Unlink
ok phone (e) Add lists P4 (overlapping) then P3, nothing linked or past
ok phone (e) the section links to /places
ok phone (k) Unlink, the plan select and Add are >= 44px tall
ok phone (k) /trips/[id]: every field computes font-size >= 16px
ok phone (k) every [data-trip-place] fits its width
  shot /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-trip.png (painted height 1089)
ok phone (e) adding P4 shows it in the linked list without a reload
ok phone (e) GET shows P4 trip.id = T1
ok phone (e) Unlink on P4 removes it and it is offered again
ok phone (e) GET shows P4 with no trip key
ok phone (f) T4 has no Add control
ok phone (f) T4 shows the ended sentence
ok phone (f) T4 lists P5 and P6
ok phone (f) Unlink on P5 works
ok phone (f) P5 still exists, unlinked
ok phone (f) P5 is still in Did you go? on /places, now with no trip link
ok phone (f) T7 (ends today) still offers the Add control
ok phone (g) T10 shows No places linked yet.
ok phone (g) no empty list box
ok phone (g) the Places section has no "0"
note phone (g) outside the Places section, the first "0" on the page: "lanned items yet. Not on a planned item 0 charges — — — Trip — — — CHARGES N"
ok phone (d) Edit opens on P6
ok phone (d) the ended T4 is the selected first option
ok phone (d) the edit saves
ok phone (d) the link to T4 is kept and the date moved
ok phone (d) the No trip edit saves
ok phone (d) No trip clears the link (no trip key)
ok phone (d) T4 is no longer among the options
ok phone (d) a duplicate shows the route's sentence inline
ok phone (d) the sentence is red
ok phone (d) what was typed is kept
ok phone (k) every [data-plan-place] fits its width
ok phone (k) /places has no sideways scroll
ok phone (h) DELETE /api/v1/trips/<T1> answers 200
ok phone (h) P1 and the Greece plan are listed with no trip link
ok phone (h) no error on /places
ok phone (h) place_plans still has both, unlinked
ok phone (i) after Yes, P5 is gone from /places
ok phone (i) T4 still exists and does not list P5
ok phone (i) place_visits has IT for member 1 with the plan year
ok phone (l) every request on the page's own origin (546 seen)
ok phone (l) no URL names tile, geocode, a trip or a typed name
PLANTRIP OK phone
png /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-places.png
png /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-trip.png
png /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-places.png
png /private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-trip.png
142 ok, 0 FAIL
exit=0
/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-places.png   pixelWidth: 1440
/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-trip.png   pixelWidth: 1440
/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-places.png   pixelWidth: 390
/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-trip.png   pixelWidth: 390
docs-porcelain-lines=       0
```

## #20

```
git status --porcelain -uall | awk '{print $NF}' | grep -vE '^(plan/|migrations/1794400000000_place_plan_trip\.sql$|db/schema\.sql$|packages/contracts/(placePlans|placePlansTrip\.test)\.ts$|apps/web/(app/places/page\.tsx$|app/trips/\[id\]/page\.tsx$|app/api/v1/places/plans/(\[id\]/trip/route\.ts|plansTrip\.test\.ts)$|components/(PlacePlans|PlacePlanForm|PlacePlanRow|TripPlaces)\.tsx$|lib/(placePlansStore\.ts|giftSurfaceRegistry\.ts|placePlansUi\.test\.ts|placePlansFreeUi\.test\.ts|placePlansTripUi\.test\.ts)$))'; echo "grep-exit=$?"
```

```
grep-exit=1
```

## #21

```
grep -rnwiE "transactions|accounts|budget_categories|trip_lines|trip_charges|trip_dismissals|loyalty_memberships|visibleTransactions|budget" apps/web/lib/placePlansStore.ts "apps/web/app/api/v1/places/plans/[id]/trip" apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/TripPlaces.tsx packages/contracts/placePlans.ts --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"
```

```
grep-exit=1
```

## #22

```
grep -rnE "new Date\(|Date\.now|Date\.UTC|fetch\(['\"\`]https?:|(src|href)=[\"'\`]https?:|window\.confirm|[^.]confirm\(|\.reduce\(|dangerouslySetInnerHTML" packages/contracts/placePlans.ts apps/web/lib/placePlansStore.ts "apps/web/app/api/v1/places/plans/[id]/trip" apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/TripPlaces.tsx apps/web/app/places/page.tsx "apps/web/app/trips/[id]/page.tsx" --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"
```

```
grep-exit=1
```

## #23

```
grep -c "INSERT INTO place_plan" migrations/1794400000000_place_plan_trip.sql; git ls-files -m -o --exclude-standard | grep -E '\.(ts|tsx|mjs|sql)$' | xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+|\$[0-9]+[.,][0-9]|budget.{0,12}[0-9]{3,}'; echo "grep-exit=$?"
```

```
0
grep-exit=1
```

## #24

```
grep -c "place_plans_trip_id_fkey" db/schema.sql; grep -c "place_plans_trip_idx" db/schema.sql; grep -c "ON DELETE SET NULL" db/schema.sql; grep -c "^-- trip link, no user column" db/schema.sql
```

```
1
1
13
0
```

## #25

```
git diff -U0 HEAD -- apps/web/lib/placePlansUi.test.ts apps/web/lib/placePlansFreeUi.test.ts | grep -E '^[-+][^-+]' | wc -l; git diff -U0 HEAD -- apps/web/lib/placePlansUi.test.ts apps/web/lib/placePlansFreeUi.test.ts
```

```
       6
diff --git a/apps/web/lib/placePlansFreeUi.test.ts b/apps/web/lib/placePlansFreeUi.test.ts
index 60ebd3e..2d5da87 100644
--- a/apps/web/lib/placePlansFreeUi.test.ts
+++ b/apps/web/lib/placePlansFreeUi.test.ts
@@ -72 +72 @@ describe('free-form place plans UI (PL2a-UI1 to UI6)', () => {
-    expect(fields).toHaveLength(8);
+    expect(fields).toHaveLength(9);
diff --git a/apps/web/lib/placePlansUi.test.ts b/apps/web/lib/placePlansUi.test.ts
index 7de9768..c55f98f 100644
--- a/apps/web/lib/placePlansUi.test.ts
+++ b/apps/web/lib/placePlansUi.test.ts
@@ -192 +192 @@ describe('place plans UI (PL2-UI1 to UI8)', () => {
-    expect(scans.flatMap((s) => s.fields)).toHaveLength(8);
+    expect(scans.flatMap((s) => s.fields)).toHaveLength(9);
@@ -295 +295 @@ describe('place plans UI (PL2-UI1 to UI8)', () => {
-    expect(() => execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'apps/web/components/TripForm.tsx', 'apps/web/app/trips'], { cwd: root })).not.toThrow();
+    expect(() => execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'apps/web/components/TripForm.tsx', 'apps/web/app/trips', ':(exclude)apps/web/app/trips/[[]id]/page.tsx'], { cwd: root })).not.toThrow();
```

## #26

```
grep -c "app/api/v1/places/plans/\[id\]/trip/route.ts" apps/web/lib/giftSurfaceRegistry.ts; grep -n "places/plans/\[id\]/trip" apps/web/lib/giftSurfaceRegistry.ts | grep -c "no-transaction-data"; grep -c "app/trips/\[id\]/page.tsx.*text-bearing.*H26" apps/web/lib/giftSurfaceRegistry.ts
```

```
1
1
1
```

## #27

```
grep -rn "from '@b8/contracts/trips'\|from './trips'" packages/contracts/placePlans.ts apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/TripPlaces.tsx; echo "grep-exit=$?"
```

```
grep-exit=1
```

## #28

```
node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"
```

```
buildPlacesMap: both geometry files match a fresh generation (world 180 outlines, US 51; projection agreement 4.0e-13)
(node:66223) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/packages/contracts/placesCatalog.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/packages/contracts/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:66223) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/apps/web/lib/places/projection.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/apps/web/package.json.
exit=0
```

## Sample output over fabricated data

`GET /places/plans` body for the PL2b-I12 seed (linked and unlinked, typed and catalog, whole ordered array),
printed by the test in #12:

```
{"success":true,"data":{"today":"2026-12-24","plans":[{"id":56,"kind":"country","code":"AU","date":"2026-12-14","memberIds":[3,4],"trip":{"id":238,"name":"ZQPL2B Join"}},{"id":49,"kind":"country","code":"DE","date":"2027-01","memberIds":[4],"trip":{"id":238,"name":"ZQPL2B Join"}},{"id":50,"kind":"country","code":"DE","date":"2027-01-23","memberIds":[4]},{"id":45,"kind":"country","code":"JP","date":"2027-01-23","memberIds":[3,4,5],"trip":{"id":238,"name":"ZQPL2B Join"}},{"id":54,"kind":"country","code":"JP","name":"Kyoto","date":"2027-01-23","memberIds":[3]},{"id":55,"kind":"country","code":"JP","name":"Osaka","date":"2027-01-23","memberIds":[4],"trip":{"id":239,"name":"ZQPL2B Join Two"}},{"id":52,"kind":"state","code":"CA","date":"2027-01-23","memberIds":[3]},{"id":51,"kind":"state","code":"CA","name":"Big Sur","date":"2027-01-23","memberIds":[3,5],"trip":{"id":239,"name":"ZQPL2B Join Two"}},{"id":53,"kind":"park","code":"yose","date":"2027-01-23","memberIds":[5],"trip":{"id":238,"name":"ZQPL2B Join"}},{"id":46,"kind":"country","code":"JP","date":"2027-01-24","memberIds":[3]},{"id":47,"kind":"country","code":"FR","name":"Big Sur","date":"2027-02-02","memberIds":[3],"trip":{"id":239,"name":"ZQPL2B Join Two"}},{"id":48,"kind":"country","code":"FR","name":"Big Surf","date":"2027-02-02","memberIds":[3],"trip":{"id":238,"name":"ZQPL2B Join"}}]}}
```

The remaining samples come from a scratch script outside the repository
(`/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/samples.ts`, run with `tsx` against
`b8_pl2b_throwaway`, over its own fabricated `ZQPL2B` rows, which it removes afterwards): the trip options
read, the trip-page read `{ today, linked, available }`, every refusal sentence of I2 and I5 as the store
returns it (the route turns `NOT_FOUND` into PL1's one 404 body), and one plan's row before a link, after it,
and after the trip's delete.

```
GET /places/plans data: {"today":"2026-12-24","plans":[{"id":254,"kind":"country","code":"IT","date":"2026-11-24","memberIds":[209],"trip":{"id":663,"name":"ZQPL2B Near"}},{"id":255,"kind":"country","code":"ES","date":"2027-01","memberIds":[210],"trip":{"id":664,"name":"ZQPL2B Month"}},{"id":250,"kind":"country","code":"JP","date":"2027-01-15","memberIds":[209,210],"trip":{"id":663,"name":"ZQPL2B Near"}},{"id":251,"kind":"country","code":"JP","name":"Kyoto","date":"2027-01-15","memberIds":[209]},{"id":252,"kind":"country","code":"FR","date":"2027-01-17","memberIds":[210]},{"id":253,"kind":"country","code":"DE","date":"2027-02-22","memberIds":[209]}]}
trip options: [{"id":664,"name":"ZQPL2B Month","periodLabel":"December 2026","periodStart":"2026-12-01","periodEnd":"2026-12-31"},{"id":663,"name":"ZQPL2B Near","periodLabel":"Jan 13 – Jan 18, 2027","periodStart":"2027-01-13","periodEnd":"2027-01-18"}]
trip page read (Near): {"today":"2026-12-24","linked":[{"id":254,"kind":"country","code":"IT","date":"2026-11-24","memberIds":[209],"trip":{"id":663,"name":"ZQPL2B Near"}},{"id":250,"kind":"country","code":"JP","date":"2027-01-15","memberIds":[209,210],"trip":{"id":663,"name":"ZQPL2B Near"}}],"available":[{"id":251,"kind":"country","code":"JP","name":"Kyoto","date":"2027-01-15","memberIds":[209]},{"id":252,"kind":"country","code":"FR","date":"2027-01-17","memberIds":[210]},{"id":253,"kind":"country","code":"DE","date":"2027-02-22","memberIds":[209]}]}
POST unknown trip: {"ok":false,"code":"INVALID_INPUT","message":"tripId: that trip does not exist."}
POST ended trip: {"ok":false,"code":"INVALID_INPUT","message":"tripId: that trip has ended."}
link: absent plan: {"ok":false,"code":"NOT_FOUND"}
link: unknown trip: {"ok":false,"code":"INVALID_INPUT","message":"tripId: that trip does not exist."}
link: ended trip: {"ok":false,"code":"INVALID_INPUT","message":"tripId: that trip has ended."}
link: past plan: {"ok":false,"code":"INVALID_INPUT","message":"That plan's date has passed. Mark it visited or remove it instead."}
link: orphan plan: {"ok":false,"code":"INVALID_INPUT","message":"That place is no longer in the list. Remove the plan instead."}
row before link: {"id":258,"place_kind":"country","place_code":"PT","place_name":null,"plan_date":"2027-01-23","plan_precision":"day","trip_id":null}
row after link: {"id":258,"place_kind":"country","place_code":"PT","place_name":null,"plan_date":"2027-01-23","plan_precision":"day","trip_id":663}
row after trip delete: {"id":258,"place_kind":"country","place_code":"PT","place_name":null,"plan_date":"2027-01-23","plan_precision":"day","trip_id":null}
p1 after trip delete: null
```

## The ordering table (C5 and C7)

Computed independently by hand, then by the contract functions (`orderTripOptions`, `orderPlansForTrip`,
`spanDistance`) through `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/order.ts`.

C5, plan `2027-03-12` (February 2027 has 28 days):

| Trip | Span | Hand distance | Function order and distance |
|---|---|---|---|
| C | 2027-03-01..2027-03-31 | overlap | 1st, overlap |
| A | 2027-03-10..2027-03-14 | overlap | 2nd, overlap |
| B | 2027-03-12..2027-03-12 | overlap | 3rd, overlap |
| F | 2027-03-20..2027-03-25 | 20 - 12 = 8 | 4th, 8 |
| E | 2027-02-01..2027-02-20 | 8 (to 28 Feb) + 12 = 20 | 5th, 20 (tie, earlier start first) |
| D | 2027-04-01..2027-04-05 | 19 (to 31 Mar) + 1 = 20 | 6th, 20 |
| G | 2027-05-01..2027-05-01 | 19 + 30 + 1 = 50 | 7th, 50 |

C7, trip `2027-06-10..2027-06-20`:

| Plan | Hand distance | Function order and distance |
|---|---|---|
| month 2027-06 | overlap | 1st, overlap |
| day 2027-06-15 | overlap | 2nd, overlap |
| day 2027-06-21 | 1 | 3rd, 1 |
| day 2027-06-05 | 5 | 4th, 5 |
| month 2027-07 | 11 (1 Jul is 11 days after 20 Jun) | 5th, 11 |
| day 2027-05-01 | 30 + 9 + 1 = 40 | 6th, 40 |

Script output:

```
C5 plan 2027-03-12
  C  2027-03-01..2027-03-31  distance=overlap
  A  2027-03-10..2027-03-14  distance=overlap
  B  2027-03-12..2027-03-12  distance=overlap
  F  2027-03-20..2027-03-25  distance=8
  E  2027-02-01..2027-02-20  distance=20
  D  2027-04-01..2027-04-05  distance=20
  G  2027-05-01..2027-05-01  distance=50
C7 trip 2027-06-10..2027-06-20
  2027-06  distance=overlap
  2027-06-15  distance=overlap
  2027-06-21  distance=1
  2027-06-05  distance=5
  2027-07  distance=11
  2027-05-01  distance=40
```

## Mutation log

Each code mutation was applied by `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/mutate.py`
(replace one exact string, run the named test, restore the file byte for byte); the schema mutations by
`/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/dbmut.sh` on the scratch database only (ALTER the
constraint or index, run the named test, restore it; the last line is the whole PL2b-I file green again).
Both were run after the acceptance run; `git status` lists the same files before and after.

```
M1a periodEnd <= today: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I3: the ended rule on every precision, the today boundary, and a leap February 12ms
M1b compares the start: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I3: the ended rule on every precision, the today boundary, and a leap February 13ms
M2 ended rule on stored tripId: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I7: an edit keeps a stored ended trip, refuses a new ended one, unlinks without tripId, and a cleared link is not exempt 11ms
M3 link route accepts a past plan: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I5: the link route refuses absent, malformed, unknown, ended, past and orphan cases, each changing nothing 24ms
M3b link route accepts an orphan: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I5: the link route refuses absent, malformed, unknown, ended, past and orphan cases, each changing nothing 27ms
M5 trip: null on unlinked: exit=1 KILLED | Tests  3 failed | 5 passed | 8 skipped (16)
     × PL2b-I1: a POST with a live trip stores and answers the link; without one, or with null, no trip key anywhere 16ms
     × PL2b-I10: the trip options and the trip page read, in the contract's order, with the cap 22ms
     × PL2b-I12: the trip join never multiplies members nor drops unlinked plans, and the order stays comparePlans 9ms
M6 inner join to trips: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I12: the trip join never multiplies members nor drops unlinked plans, and the order stays comparePlans 18ms
M7 23503 by code alone: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I15: a link racing a trip delete ends unlinked with no 500, and two racing links leave exactly one trip 54ms
M8 store cap tie-break without id: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I10: the trip options and the trip page read, in the contract's order, with the cap 18ms
M9 Add candidates include past plans: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I10: the trip options and the trip page read, in the contract's order, with the cap 31ms
M9b Add candidates include linked plans: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I10: the trip options and the trip page read, in the contract's order, with the cap 30ms
M10 options carry the trip figure: exit=1 KILLED | Tests  2 failed | 14 skipped (16)
     × PL2b-I10: the trip options and the trip page read, in the contract's order, with the cap 11ms
     × PL2b-I13: no trip figure, note, line or charge reaches a places read, no other table moves, and both viewers get the same bytes 18ms
M11 PUT without tripId keeps the link: exit=1 KILLED | Tests  1 failed | 15 skipped (16)
     × PL2b-I7: an edit keeps a stored ended trip, refuses a new ended one, unlinks without tripId, and a cleared link is not exempt 18ms
M13 form drops tripId when options failed: exit=1 KILLED | Tests  1 failed | 19 passed (20)
     × PL2b-UI4: the Trip select starts at "No trip", a PUT always carries the stored trip, a held trip shows first, and a failed load is a sentence 8ms
== M4a ON DELETE CASCADE
     × PL2b-I8: deleting a trip keeps every plan and clears only its links; the trip's lines go as before 13ms
      Tests  1 failed | 15 skipped (16)
== M4b ON DELETE RESTRICT
     × PL2b-I8: deleting a trip keeps every plan and clears only its links; the trip's lines go as before 13ms
      Tests  1 failed | 15 skipped (16)
== M12 unique key includes trip_id
     × PL2b-I16: PL2 and PL2a behaviour holds with trips: duplicates, past dates, 404, the year rule, typed places 10ms
      Tests  1 failed | 15 skipped (16)
== restored
      Tests  16 passed (16)
```

Mapping to the spec's list: M1 = M1a and M1b; M2; M3 = M3 and M3b; M4 = M4a and M4b; M5; M6; M7; M8 (the
store's own cap comparator; the contract's picker ties are owned by the guardian's PL2b-C5 and C6, in the
frozen contract, which this step cannot mutate); M9 = M9 and M9b; M10 (also caught by #21's grep when the
word appears); M11; M12; M13.

**M14 was not applied.** It mutates the frozen migration's Down, which is write-blocked for this step; #11
(Block C: Down with a link present, then Up) passes on the real Down, which is the check M14 asks for.

## Screenshots (#19)

- `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-places.png` (1440 wide)
- `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/desktop-trip.png` (1440 wide)
- `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-places.png` (390 wide)
- `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/shots/phone-trip.png` (390 wide)

The implementer viewed `phone-trip.png` (shrunk with `sips -Z 900`) and a 1100 px crop of
`phone-places.png` around the Planned list. The `/places` captures are full-page and very tall (the visit
lists), so the orchestrator may prefer a crop.

## G3 return 1 (amendment A2: REVIEW-1 N1 only)

The coordinator returned G3 as ACCEPT_WITH_NITS and asked for N1 only, this cycle: the link route locked the
plan FOR UPDATE and then the trip FOR KEY SHARE. A trip DELETE locks the trip and then, through ON DELETE SET
NULL, updates every plan that holds it. When the plan already held that trip, the two deadlocked. N2 to N6
are untouched.

### INC-1 on the code as it was before this fix
`git status` before starting showed the G2 file set and nothing else. INC-1 ran on `b8_pl2b_throwaway`
(script `/private/tmp/claude-501/s/446962932717/scratchpad/pl2b/inc1.sh`): session 1 locks the plan FOR
UPDATE, session 2 runs the trip DELETE, and session 1 then takes the trip FOR KEY SHARE. **40P01 appeared**:

```
seeded trip=2402 plan=524
session2: ERROR:  40P01: deadlock detected
session2: DETAIL:  Process 70353 waits for ShareLock on transaction 3756563; blocked by process 70350.
session2: Process 70350 waits for ShareLock on transaction 3756564; blocked by process 70353.
session2: HINT:  See server log for query details.
session2: CONTEXT:  while updating tuple (0,1) in relation "place_plans"
session2: SQL statement "UPDATE ONLY "public"."place_plans" SET "trip_id" = NULL WHERE $1 OPERATOR(pg_catalog.=) "trip_id""
session2: LOCATION:  DeadLockReport, deadlock.c:1135
session1: BEGIN
session1: 2402
session1: 2402
session1: COMMIT
after: plan trip_id=2402 trips=1
```

### The I15 variant, before and after
New case **PL2b-I15b** in `apps/web/app/api/v1/places/plans/plansTrip.test.ts`: before each of 20
iterations the plan is set (raw SQL) to hold trip T. Then `Promise.all([PUT .../trip {tripId:T}, DELETE
/trips/T])` runs. The DELETE must answer 200; the link must answer 200, or 400 with the "does not exist"
sentence; never a 500 or a thrown error. The final state must be the plan unlinked with T gone.

On the old lock order (only the test added), it failed on a deadlock:

```
× PL2b-I15b: a re-link to the trip the plan already holds, racing that trip's delete, never deadlocks or answers 500 1178ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  app/api/v1/places/plans/plansTrip.test.ts > plan trip links > PL2b-I15b: a re-link to the trip the plan already holds, racing that trip's delete, never deadlocks or answers 500
error: deadlock detected
      Tests  1 failed | 16 skipped (17)
```

After the fix, the whole file passed (17 tests), and I15 plus I15b then passed in five consecutive runs:

```
Tests  17 passed (17)
Tests  2 passed | 15 skipped (17)
      Tests  2 passed | 15 skipped (17)
      Tests  2 passed | 15 skipped (17)
      Tests  2 passed | 15 skipped (17)
      Tests  2 passed | 15 skipped (17)
```

### Diff summary
`apps/web/lib/placePlansStore.ts`:
- `checkTrip` is split into `lockTrip` (takes the trip FOR KEY SHARE and returns the row or null, deciding
  nothing) and `judgeTrip` (the "does not exist" and "has ended" refusals). `checkTrip` stays, as lock plus
  judge, for `createPlan`.
- `setPlanTrip` takes the trip lock FIRST when `tripId` is not null, then the plan's FOR UPDATE. It judges
  the trip only after the plan's own refusals, so the answers and their order are unchanged: an absent plan
  is still 404 even with an unknown trip (I5), then orphan, then past, then the trip. An unlink takes no trip
  lock.
- `replacePlan` had the same plan-then-trip order. It cannot deadlock through the exemption path, because a
  `tripId` equal to the stored one is never locked. It is reordered anyway, so that every write that names a
  trip locks it first: the trip lock is taken before the plan's FOR UPDATE, and the Q7 exemption is decided
  after the stored value is read, as before.
- `createPlan` holds no plan row before its insert, so its order (trip, then insert) was already safe and
  is unchanged.
- A header paragraph, "LOCK ORDER: THE TRIP BEFORE THE PLAN", records why.

`apps/web/app/api/v1/places/plans/plansTrip.test.ts`: the new PL2b-I15b case.

No other file changed. The contract, migration and schema are untouched.

### Re-run commands (plain)

#### #1

```
npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"
```

```
exit=0
```

#### #3

```
npx eslint $(git ls-files -m -o --exclude-standard | grep -E '\.(ts|tsx|mjs)$'); echo "exit=$?"
```

```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

#### #5

```
(cd apps/web && npx vitest run lib/places/placePlans.test.ts lib/places/placePlansFree.test.ts lib/placePlansUi.test.ts lib/placePlansFreeUi.test.ts lib/placePlansTripUi.test.ts); echo "exit=$?"
```

```
 Test Files  5 passed (5)
      Tests  30 passed (30)
   Start at  11:14:28
   Duration  758ms (import 51%, transform 28%, tests 21%, worker 1%)

exit=0
```

#### #12

```
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/places/plans/plansTrip.test.ts); echo "exit=$?"
```

```
{"time":"2026-12-24T21:14:30.706Z","level":"info","scope":"trips","message":"trip deleted","count":1}

 Test Files  1 passed (1)
      Tests  17 passed (17)
   Start at  11:14:29
   Duration  836ms (tests 57%, import 23%, transform 19%, setup 1%)

exit=0
```

#### #13

```
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"
```

```
 Test Files  68 passed (68)
      Tests  616 passed (616)
   Start at  11:14:31
   Duration  74.22s (tests 76%, import 21%, transform 3%)

    Isolate  68 workers spawned · ~106ms startup each (spawn + environment, per file)
             at least ~7.08s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

#### #14

```
(cd apps/web && npx vitest run); echo "exit=$?"
```

```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:72556) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:72556) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  169 passed (169)
      Tests  2031 passed (2031)
   Start at  11:15:45
   Duration  10.21s (tests 53%, import 33%, transform 12%, worker 1%)

    Isolate  169 workers spawned · ~137ms startup each (spawn + environment, per file)
             at least ~3.16s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

#### #17

```
git diff --quiet HEAD -- packages/contracts/trips.ts packages/contracts/trips.test.ts packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/index.ts apps/web/lib/tripsStore.ts apps/web/lib/domain apps/web/lib/placesStore.ts apps/web/lib/places apps/web/app/api/v1/trips apps/web/app/api/v1/places/route.ts apps/web/app/api/v1/places/visits apps/web/app/api/v1/places/members apps/web/app/api/v1/places/plans/route.ts apps/web/app/api/v1/places/plans/[id]/route.ts apps/web/app/api/v1/places/plans/[id]/visited apps/web/app/api/v1/places/plans/plans.test.ts apps/web/app/api/v1/places/plans/plansFree.test.ts packages/contracts/placePlans.test.ts packages/contracts/placePlansFree.test.ts apps/web/components/PlacesMap.tsx apps/web/components/PlacePlanPlace.tsx apps/web/components/TripHeader.tsx apps/web/components/TripFigures.tsx apps/web/components/TripLines.tsx apps/web/components/TripCharges.tsx apps/web/components/TripSuggestions.tsx apps/web/components/TripCandidates.tsx apps/web/scripts apps/web/app/trips/page.tsx; echo "exit=$?"
```

```
exit=0
```

#### #20

```
git status --porcelain -uall | awk '{print $NF}' | grep -vE '^(plan/|migrations/1794400000000_place_plan_trip\.sql$|db/schema\.sql$|packages/contracts/(placePlans|placePlansTrip\.test)\.ts$|apps/web/(app/places/page\.tsx$|app/trips/\[id\]/page\.tsx$|app/api/v1/places/plans/(\[id\]/trip/route\.ts|plansTrip\.test\.ts)$|components/(PlacePlans|PlacePlanForm|PlacePlanRow|TripPlaces)\.tsx$|lib/(placePlansStore\.ts|giftSurfaceRegistry\.ts|placePlansUi\.test\.ts|placePlansFreeUi\.test\.ts|placePlansTripUi\.test\.ts)$))'; echo "grep-exit=$?"
```

```
grep-exit=1
```

#### #21

```
grep -rnwiE "transactions|accounts|budget_categories|trip_lines|trip_charges|trip_dismissals|loyalty_memberships|visibleTransactions|budget" apps/web/lib/placePlansStore.ts "apps/web/app/api/v1/places/plans/[id]/trip" apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/TripPlaces.tsx packages/contracts/placePlans.ts --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"
```

```
grep-exit=1
```

#### #22

```
grep -rnE "new Date\(|Date\.now|Date\.UTC|fetch\(['\"\`]https?:|(src|href)=[\"'\`]https?:|window\.confirm|[^.]confirm\(|\.reduce\(|dangerouslySetInnerHTML" packages/contracts/placePlans.ts apps/web/lib/placePlansStore.ts "apps/web/app/api/v1/places/plans/[id]/trip" apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/TripPlaces.tsx apps/web/app/places/page.tsx "apps/web/app/trips/[id]/page.tsx" --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"
```

```
grep-exit=1
```

Results: #1 `exit=0`; #3 `exit=0`; #5 5 files / 30 tests; #12 1 file / 17 tests (I1 to I16 plus I15b);
#13 68 files / 616 tests (one more than at G2: I15b); #14 169 files / 2031 tests (unchanged: the unit tier is
untouched); #17 `exit=0`; #20, #21 and #22 `grep-exit=1`. No retry was needed and no flake appeared.
