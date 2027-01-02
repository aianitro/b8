# TR1av-place-visit-range — contract surface (G1)

Author: contract-guardian. Lease was open. No shell: nothing below has been run; the orchestrator runs acceptance commands 1, 2, 4, 6, 9, 14, 15.

## Files changed
- `migrations/1796000000000_trip_place_visited_until.sql` (new). Up: `trip_places.visited_until DATE` (nullable, no default), CHECK `trip_places_visited_until_range` (NULL or 1900-01-01..2100-12-31), CHECK `trip_places_visited_until_after` (NULL, or `visited_on IS NOT NULL AND visited_until > visited_on`). Down: drops both CHECKs, then the column. Header carries the `\copy` backup command, the class, the reason no CHECK reads the period or the clock, the text wire format, and the note that an app-only rollback still needs the Down.
- `db/schema.sql`: column `visited_until DATE` (after `on_list`, the order a migrated database has), both CHECKs, a comment. Nothing else touched.
- `packages/contracts/trips.ts`: `visitedUntil` on `TripItemPlaceRequestSchema` (nullable, optional) and `TripItemPlaceSchema` (nullable, optional); `TripItemPlaceKey.visitedUntil`; new pure `tripPlaceRangeProblem(period, start, end, today)` and `tripPlaceRangeLabel(start, end)`; `bodyDateIssues` (same-body check) now also judges a text `visitedUntil`; header comment "PLACE RANGES".
- `packages/contracts/travelCities.ts`: `visitedUntil` on both city request forms (nullable, optional) and on `TripCitySchema` (nullable, optional); header comment. `TripCityOnListRequestSchema` deliberately untouched (it never carries a date).
- `packages/contracts/travel.ts`: `TravelMapItemCity.visitedUntil`; `factLabel` and the city-fact label build the label with `tripPlaceRangeLabel`; private `usableRangeEnd`; `tripPlaceDateLabel` import replaced by `tripPlaceRangeLabel`; header comment. `TravelMapFact` and `TravelMapCityFact` schemas unchanged.

## Classification (BUILD.md 9.2)
- Migration Up: widening. Every existing row reads NULL and satisfies both CHECKs; every request valid before is valid after. No backup needed for the Up.
- Migration Down: lossy (drops every range end). Backup command is in the header.
- `db/schema.sql`, `trips.ts`, `travelCities.ts`, `travel.ts`: additive. No required key is added to any request or response schema; `visitedUntil` is optional everywhere, exactly as `visitedOn`.

## Behaviour pinned in the contract
- `tripPlaceRangeProblem`: `end` null or absent returns exactly `tripPlaceDateProblem(period, start, today)` (a null start then gets that function's "must be a real day" message). With an end: null start refuses ("an end day needs a start day"); then start, then end, each by `tripPlaceDateProblem`; then end before start refuses; equal is accepted. Messages never echo a date. Non-string end (number, boolean) is refused by the same day rule.
- `tripPlaceRangeLabel`: null or equal end gives `tripPlaceDateLabel(start)`; same month `14–18 Mar 2026`; same year `28 Mar – 2 Apr 2026`; different year `30 Dec 2026 – 3 Jan 2027`; EN DASH U+2013; throws `RangeError` for non-day text or end before start. `tripPlaceDateLabel` is byte-identical.
- Same-body check (`bodyDateIssues`), only when the body restates a complete period: a text end is judged by `tripPlaceRangeProblem` against the entry's stated text start; start stated `null` with a text end is refused; start absent judges the end by its own day rule only (stored start is the store's). Issue path is `[places|cities, i, 'visitedUntil']`. If the stated start already failed, that issue stays on `visitedOn` and is not repeated on the end. A patch with only a list or only part of a period is not judged (unchanged).
- `deriveTravelMap` labels: among supporters with a usable start, earliest start wins, tie goes to the latest end (single day ends on its start); label is that one place's range. A city fact uses its own range. A malformed, equal or earlier end is ignored and the start alone shows. No range anywhere gives the old labels byte for byte.

## Deviations from the spec
None in behaviour. Choices the spec left open:
1. Signature `tripPlaceRangeProblem(period, start: string | null, end: string | null | undefined, today)`. `start` is nullable because truth table row "null start, end text" must return a message; `end` accepts `undefined` so absent behaves as null.
2. `tripPlaceRangeProblem(p, null, null, t)` returns the start-day message (follows the "end null equals `tripPlaceDateProblem`" property). The store must call it only for rows that have a start.
3. The keep-on-absent rule (R2), equal-end normalisation to NULL and the whole-range clear (R5) are the store's; the contract only states them in comments, since a body cannot see stored state.
4. `TripItemPlaceKey` (trips.ts) gained `visitedUntil` because `TravelMapItem.places` is typed by it; it is still no part of `compareTripItemPlaces` or the identity.

## For the implementer
- Read every end as `visited_until::text`, write it as text, never through a JS `Date`.
- Write NULL for an end equal to the resulting start; drop the end when a stated start differs from the stored one or is null and `visitedUntil` is absent (R2).
- Clear both columns in ONE statement in the R5 step; the CHECK `trip_places_visited_until_after` refuses a start cleared alone while an end remains (that would be a 500 and a rolled-back edit).
- The store's keep/refuse/clear decisions must call `tripPlaceRangeProblem` (I20).
- Existing contract tests that pin exact key sets of places or cities need `visitedUntil` added (spec "Existing tests that change").
