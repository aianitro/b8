# TV1a contract surface (contract-guardian, G1)

Sub-task TV1a of TV1-travel-unify. Authority: SPEC.md and its amendments A0a (needs_confirm), A0d (period year floor 1900,
fixture V9), A0e (explicit ids, `#8` is `1|1`, embedded name table). No shell was available to the guardian: nothing below
was executed. The orchestrator runs the commands in the last section.

## Change classification (BUILD.md section 9.2)

**Breaking (controlled).** Three `trips` columns (`precision`, `start_text`, `end_text`) go from NOT NULL to nullable and
every trip payload gains `went`, `needsConfirm`, `places`, `memberIds` with the period fields nullable. Every consumer is in
this repository; the implementer updates them in TV1a. New tables and columns are additive. `db/schema.sql` is in step.
No old table is dropped. The only writes to an old table are `plan_fare_watches.trip_id` (new column) and the
`destinations` of the one surviving watch on a trip that had several.

## Rationale

- **The item is the `trips` row (Q1).** Widening keeps the transaction link, the badge, the picker, dismissals and the roll-up.
- **Dates are nullable together (D5).** Three columns, one CHECK (`trips_period_all_or_none`), so a half-set period is
  unstorable and "unknown" is never an empty string or a sentinel year.
- **Year floor 1900 for periods (A0d).** `place_visits.first_year` allows 1900 to 2100 and real data holds visits from the
  1980s. The roll-up keeps 2000 to 2100 through the unchanged `TRIP_YEAR_MIN`; the period floor is the new
  `TRIP_PERIOD_YEAR_MIN`.
- **`went` and `needs_confirm` are stored, Past/Upcoming is not.** Past depends on `CURRENT_DATE` and changes every midnight.
  `went` exists because a visit of the current year is a year-period item that ends on 31 December. `needs_confirm` is the D11
  "Did you go?" state; only the migration sets it.
- **Places and members are child tables with cascades.** An item may have none of either (every existing trip).
- **No stored count, no stored map, no stored "current".** The map and per-member counts are derived (`deriveTravelMap`).
- **Explicit ids (A0e).** The conversion inserts `max(id)+row_number()` in the stated order and moves the sequence to at least
  the largest id; the Down moves it back to the remaining maximum. Up, down, up therefore yields the same ids.

## Files (all inside the contract surface)

| File | Change |
|---|---|
| `migrations/1794600000000_travel_items.sql` (new) | Up and Down, header with backups, conversion Q10/Q11/Q12, A0a, A0d, A0e |
| `db/schema.sql` | `trips` columns and CHECKs, `plan_fare_watches.trip_id` and its unique index, `trip_places`, `trip_members`, `trip_conversion_origins` |
| `packages/contracts/trips.ts` | nullable period, `went`, `needsConfirm`, `places`, `memberIds`, create/patch rules, suggestions window nullable, new constants and `compareTripItemPlaces` |
| `packages/contracts/travel.ts` (new) | `tripIsPast`, `travelPlaceLabel`, `deriveTravelMap`, the map schemas |
| `packages/contracts/index.ts` | one `export * from './travel'` line |
| `packages/contracts/travel.test.ts` (new) | TV1-C1, C1b, C4, C5, C6 (incl. migration name table vs catalog), C7, C8 |
| `packages/contracts/trips.test.ts` | adapted fixture, A0d year case, new TV1-C2 and TV1-C3 describes |
| `plan/tasks/TV1-travel-unify/CONTRACT.md` (new) | this file |

Not touched: `places.ts`, `placePlans.ts`, `fares.ts`, `placesCatalog.ts`, any committed migration, any store, route, component,
page or fixture file. `apps/web/lib/giftSurfaceRegistry.ts` (the one `travel/map` row) is the implementer's, not the contract's.

## Deviations from the spec, each with its reason

1. **New table `trip_conversion_origins (trip_id, source)`.** The spec leaves "the migration's own provenance" to the guardian.
   The Down must delete exactly the items the Up created and nothing the owner made before or after; ids alone cannot say
   that. The table records a past fact, not a derived value. Not read at run time; TV1d may drop it.
2. **Extra CHECK `trips_confirm_needs_date` (needs_confirm requires a date).** Without it "pending, upcoming, undated" is
   storable and contradicts Q5 (undated is past on every day). Consequence for the implementer: a PATCH that makes an item
   undated while `needs_confirm` is true must clear the flag in the same statement or answer 400; the database refuses
   otherwise. Also `trips_went_confirm_exclusive` as A0a states.
3. **Response schemas enforce coherence** (`checkTripCore`): undated or `went` implies tab `past`; `needsConfirm` implies tab
   `upcoming`; the label is `Date unknown` exactly when undated; both flags never true. Places must be in
   `compareTripItemPlaces` order and members ascending. This makes the store's ordering and flag handling checkable.
4. **Create accepts explicit `null` for precision/start/end** as well as absence (both mean undated); any other combination
   is refused on the first missing field. Patch undates with all three `null` and refuses every half-null, including a lone
   `start: null`.
5. **`needsConfirm` is accepted in a PATCH only as the literal `false`;** a create body refuses the key (strict object). So a
   request with `needsConfirm: true` fails on both.
6. **`TripSuggestionsResponseSchema`:** both window ends null together, and then `total` is 0 and both lists empty (Q13).
7. **Map members carry no display name** (`{ id, pinColor, counts }`), because C7 forbids a member name in the answer. The old
   `/places` answer carried names. TV1b/TV1d must give the page its names from somewhere else before `/api/v1/places` goes.
8. **`tripIsPast` takes the period's last day (`periodEnd`), `went`, `needsConfirm`** and today as a string; callers derive the
   last day with `tripPeriodBounds` or the stored `periodEnd`. This avoids a second end-of-month implementation.
9. **`travelPlaceLabel` delegates to `planPlaceLabel`** instead of copying it, so the two cannot drift (C6 still compares them).
10. **A converted name is cut to 80 characters** (then trimmed) when "typed name, parent name" is longer, because a trips name
    is limited to 80 and a typed name may be 60. The full typed name stays in `trip_places.place_name`.
11. **A watch alone on its item keeps its stored destination order.** Only a merge (several watches on one trip) sorts and
    unions. The spec's F2 says the union is ascending; for a single watch nothing is merged, so nothing is rewritten.
12. **An orphan plan linked to an existing trip contributes neither its place nor its members** (Q11: "its place and members
    are added"; with no valid place there is nothing to add, and a members-only link would claim a trip nobody can see).
13. **`trips.ts` now imports `./places` and `./placePlans`** (catalog lookup and the typed-name rule, shared not copied). Its
    layering comment is updated. If the repository has a layering test that pins `trips.ts` to `zod` only, it will fail and
    needs the same update; the guardian could not search for one.
14. **Period year-range message changed** from `year must be 2000 to 2100` to `year must be 1900 to 2100` (built from the
    constants). A route test or UI test that asserts the old text must be adapted by the implementer.
15. **The visit-item order uses kind order country, state, park** (the contract's `PLACE_KINDS` order), not alphabetical kind.

## Changes to pre-existing test cases (authorised by A0d, recorded as the spec requires)

- `trips.test.ts` case "refuses years outside 2000 to 2100" becomes "refuses period years outside 1900 to 2100": 1899 and
  2101 refused, 1900, 1984, 2000 and 2100 accepted. The roll-up cases (`1999` refused for the query and the response) are
  untouched and a new case pins them.
- The shared `core` fixture gains `went`, `needsConfirm`, `places`, `memberIds` (every trip payload now carries them).
  No assertion was deleted or weakened.

## Fixture and literal-count changes (A0d, A0a), for the implementer's `tv1a-seed.sql` and `tv1a-checksums.sql`

Add visit **V9: Bob, country `GB`, first year 1984** to the seed. Nothing else in the seed changes. New literal results:

| Quantity | Was | Now |
|---|---|---|
| `trips` rows after conversion | 10 | **11** (2 seeded + 6 visit items + 3 plan items) |
| undated items | 1 | 1 |
| items with `went` | 1 | 1 (`France`) |
| items with `needs_confirm` | (not in spec body) | 1 (`Germany`, from P5) |
| `place_visits` rows | 8 | **9** |
| `place_plans` rows | 6 | 6 |
| fare watches with `trip_id` / without | 3 / 1 | 3 / 1 |
| block D detail rows | 8 | **9**, one more: `country:GB::year:1984:false:ZQTV Bob` (sorts between FR and IT) |
| converted ids | 3 to 10 | **3 to 11** |
| acceptance #8 last line | `1\|2` in the table | **`1\|1`** (A0e; block E already said so) |

Converted ids follow the Ordering rule (visit items by kind country, state, park, then code in byte order, then year
ascending with undated last; then plan items by plan id), so with seeded trips 1 and 2 the six visit items are 3 to 8 in
the order country FR (3), GB (4), JP 2019 (5), JP undated (6); state TX (7); park yell (8); the plan items P1, P4, P5
are 9, 10 and 11. No command asserts an individual id; block F `same` compares two runs.

## Known open points for the orchestrator and the implementer

- Acceptance #1 (`tsc -p apps/web`) is expected to FAIL after this G1 step: consumers of `TripSummary` and `TripDetail`
  (stores, client, routes, components) still assume a non-null period and lack the four new keys. That is implementer work.
- The Down is not lossless: it deletes converted items and anything added to them since, every undated item, every dated item
  with a year before 2000, and all places, members and fare-watch mappings. The destinations of a merged watch are not split
  back. The header lists the `\copy` backups.
- After a Down, ids of removed items are issued again (the sequence goes back to the remaining maximum).

## G1 commands for the orchestrator (run from `/Users/andreianpilogov/Documents/b8/app`)

See the report that delivered this file for the literal list and expected output; it is repeated in `SPEC.md` terms below.

1. `(cd apps/web && npx vitest run ../../packages/contracts); echo "exit=$?"` expects `exit=0` (whole contracts suite, catches a
   layering test that pins `trips.ts`).
2. `(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts); echo "exit=$?"`
   expects `exit=0`, `travel.test.ts` at least 40 tests, `trips.test.ts` every pre-existing case green.
3. `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)` expects `0`.
4. `npx eslint packages/contracts/trips.ts packages/contracts/travel.ts packages/contracts/index.ts packages/contracts/trips.test.ts packages/contracts/travel.test.ts; echo "exit=$?"` expects `exit=0`.
5. Spec blocks C, D, E, F and #12 with the literal results in the table above.
