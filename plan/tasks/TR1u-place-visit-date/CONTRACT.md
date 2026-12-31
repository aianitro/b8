# TR1u-place-visit-date — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for TR1u-place-visit-date BEFORE dispatching the guardian (CONTINUITY lesson, 2026-12-11). Date: 2026-12-30. Revised after owner answers A0a (clear stale dates on period edits; day-first `14 Mar 2026`).

## Change class (BUILD.md §9.2)
- Migration `1795400000000_trip_place_visited_on.sql`: **widening**. Every row and request valid before is valid after. The Up rewrites no row; existing rows read NULL. The Down is NOT lossless (it drops every place date); its header carries the `\copy` backup of dated rows.
- `packages/contracts/trips.ts`, `travelCities.ts`, `travel.ts`: **additive** (new optional request key, new nullable response key, two new pure functions; no required request key is added).
- State the chosen class per file in what you return.

## Files changed
- `migrations/1795400000000_trip_place_visited_on.sql` (new; `-- Up Migration` and `-- Down Migration`; next free timestamp after `1795300000000_retirement_ssa_benefits.sql`)
- `db/schema.sql` (mirror column, CHECK, and the explanatory comment block on `trip_places`)
- `packages/contracts/trips.ts`, `travelCities.ts`, `travel.ts` (edited)
- `packages/contracts/tripPlaceDates.test.ts` (new; cases TR1U-C1 to TR1U-C8 of SPEC.md "Named test cases", including both truth tables, every row an assertion); `trips.test.ts`, `travelCities.test.ts`, `travel.test.ts` edited minimally where an assertion pins an exact key set (report each edit)
- `packages/contracts/index.ts`: touched only if the new functions must be re-exported (check how `tripUnitProblem` is exported)
Not touched: `places.ts`, `placesCatalog.ts`, `placePlans.ts`, route files, stores, components, and `apps/web/lib/domain/trips.ts` (`dayLabel`, `periodLabel` stay byte-identical; the new format is a contract function, not a change to them).

## Database
`trip_places` gains:
- `visited_on DATE` NULL, no DEFAULT, no NOT NULL. Comment in the migration and in `schema.sql`: NULL means "no date given" (never today, never a sentinel); set only through the item write; whether a date lies inside the item's period or not after the current day is the store's rule, applied both to refuse a stated date and to clear a stale one when the period is edited (no CHECK reads the clock, no trigger reads `trips`, no trigger clears); applies to every `place_kind` including `city`; inherits nothing from the item.
- CHECK `trip_places_visited_on_range`: `visited_on IS NULL OR visited_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'` (the years a trip period admits; plain boolean, no NULL pass-by-accident beyond the explicit `IS NULL`).
- No index (the column is read with its item's rows only), no change to `trip_places_trip_place_key` (a date is not part of a place's identity), no change to any existing constraint.
- Up: `ALTER TABLE ... ADD COLUMN`, then `ADD CONSTRAINT`. Down: drop the constraint and the column; header carries `\copy (SELECT trip_id, place_kind, place_code, place_name, parent_kind, visited_on FROM trip_places WHERE visited_on IS NOT NULL) TO '<path outside the repository>/trip_place_dates.csv' CSV HEADER` and the sentence that the Down loses all place dates and the Up needs no backup. CI runs up, down, up.
- State in the header that node-pg returns DATE as a JavaScript Date and every reader must select `visited_on::text`.

## `packages/contracts/trips.ts`
- New exported pure function, name fixed so the acceptance table can call it: `tripPlaceDateProblem(period: { precision: TripPrecision; start: string; end: string } | null, date: string, today: string): string | null`. Returns `null` when the date is acceptable, else a short message that echoes neither the date nor a place. Rules exactly as SPEC.md R4 and truth table 1: the date is a real `YYYY-MM-DD` day (reuse `tripUnitProblem('day', date)`), year 1900 to 2100; with a period, `first day of start unit <= date <= last day of end unit` (month and year units expanded, leap years honoured via `tripDaysInMonth`); with `null` (undated), `date <= today` (text comparison, equal allowed). Pure: no `Date`, no clock, `today` is a parameter. This ONE function is the predicate for refusing a stated date (contract schemas and store) and for deciding which stored dates the store clears on a period edit (a date is kept exactly when it returns `null`); do not write a second comparison anywhere.
- New exported pure function `tripPlaceDateLabel(day: string): string`: `14 Mar 2026` for `2026-03-14`. English three-letter month (Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec), day as a number without leading zero, one space between parts, no comma, four-digit year. String mapping from the validated `YYYY-MM-DD` text only: no `Date`, no `Intl`, no `toLocale*`. Throws `RangeError` on text that is not `YYYY-MM-DD` (callers pass only validated days). It is the single source of the place-date display format for the item page and `deriveTravelMap`; the app must import it rather than copy it. Truth table 2 in SPEC.md. If `travel.ts` cannot import a value from `trips.ts` without a cycle (today it imports only a type), place the function in the leaf both can import and say so.
- `TripItemPlaceRequestSchema`: add `visitedOn: <day text>.nullable().optional()`. Distinguish absent from `null` in the parsed type (do not transform `null` to `undefined`). Shape refusal (wrong layout, nonexistent day, outside 1900 to 2100, empty string, non-string) is the schema's. The strict object still refuses every other unknown key.
- `TripItemPlaceSchema` (response): add `visitedOn` as `<day text>.nullable()` ALWAYS present from the server; accept absent too for older fixtures (`.optional()`), i.e. additive. Order rules (`compareTripItemPlaces`, distinct) unchanged: the date is not part of the order or of `itemPlaceKey`.
- `TripCreateRequestSchema` superRefine: when the body carries a complete period AND a place or city carries a text `visitedOn`, run `tripPlaceDateProblem` against that body's period and report on `places` or `cities` (the path of the entry, never the value). An undated create body is judged only on shape here (the "not after today" half needs the database day, so it is the store's). `TripPatchRequestSchema`: the same check only when the patch restates the whole period (`precision`, `start`, `end` all present as text) together with a list that carries a text date; a patch that cannot see the stored period or the stored dates is judged by the store. A patch that carries a period and NO list is never refused for dates by the contract (stored dates are cleared by the store, not refused). Say so in a comment.
- `TripDetailSchema` / `TripSummarySchema` pick the new keys up through `TripItemPlacesResponseSchema` and `TripCitiesResponseSchema`; no other response key changes. No response key reports cleared dates.
- Header comment: add the PLACE DATES paragraph (the three-state write semantics of SPEC.md R2, the range rule in one sentence, that a period edit clears stored dates it leaves outside the range while a stated date outside is refused, that dates never change the response order).

## `packages/contracts/travelCities.ts`
- `TripCityListRequestSchema` (`{ listKey }`) and `TripCityTypedRequestSchema` (`{ parentKind, code, name }`): add `visitedOn` as above (day text, nullable, optional). The union stays "exactly one of the two forms"; `visitedOn` is not a form selector. The same-city duplicate rule (`TripCitiesRequestSchema`) ignores `visitedOn`.
- `TripCitySchema` (response): `visitedOn` nullable, present from the server, optional in the schema. `compareTripCities`, `cityIdentity` unchanged (a date is not part of an identity). Coordinates still never travel.
- Share the day-text schema with `trips.ts` rather than copying it (layering: `travelCities.ts` already imports from `places`/`placePlans`; check the import direction does not cycle with `trips.ts`, which imports `travelCities.ts`; if it would, define the day-text schema in `travelCities.ts` or a tiny leaf and import it from both, and say so).

## `packages/contracts/travel.ts`
- `TravelMapItem.places` entries (type `TripItemPlaceKey` today) and `TravelMapItemCity` may carry `visitedOn?: string | null`. `TripItemPlaceKey` gains an optional `visitedOn` only if that does not change `compareTripItemPlaces` or `itemPlaceKey` (it must not); otherwise give `TravelMapItem.places` its own element type. Say which.
- `deriveTravelMap`: item selection, `plain` / `pinless`, counts and ordering unchanged. The fact `label` becomes, for the chosen item: the earliest `visitedOn` among the places that support the fact (the place, a typed place with that parent, each city with that parent), formatted with `tripPlaceDateLabel` (`14 Mar 2026`); else the unchanged `item.periodStart === null ? null : item.periodLabel`. A city fact's `label`: its own `visitedOn` formatted, else unchanged. No other field of any fact changes.
- `TravelMapFactSchema`, `TravelMapCityFactSchema`, `TravelMapResponseSchema`: unchanged (`label` is already `z.string().min(1).nullable()`); state that you checked.
- Header comment: one sentence on the label rule.

## Store requirements the guardian must know (the implementer's work, listed so the contract is shaped for it)
- The clearing on a period edit is ONE statement in the patch transaction after the period UPDATE and the list replacements, filtered by `trip_id`, deciding keep or clear with `tripPlaceDateProblem` (so rows are read as text, judged in JavaScript, and only failing rows updated to NULL). No trigger. This is why the contract needs no new key for it.
- Absent-key keep reads the stored dates inside the transaction (the trips row is already locked `FOR UPDATE`) before the delete and re-insert.

## Rationale per invariant
- **A date column on the place row, not a side table.** A place already is a row with its own identity; the date has no identity of its own, is at most one per place, and dies with the row. A side table would need its own cascade and its own replace-wholesale handling.
- **Absent keeps, null clears.** The lists are replaced wholesale by an existing contract rule; an older client or a builder that omits the key must not erase data it never saw. The repo already does this for `budget` (absent keeps, `null` clears).
- **No CHECK or trigger against the period or the clock.** The period lives on another table and can change independently; `CURRENT_DATE` in a CHECK is forbidden by the schema's own rule (the Upcoming / Past split is a read-time rule). The store judges the final state in one transaction (refusing stated dates, clearing stale ones); the CHECK only bounds the years.
- **Stated dates refuse, stored dates clear.** A user who types a wrong date has made a mistake worth telling them about; a user who moves a trip has not, and refusing would block the move. The one predicate keeps both honest.
- **Text on the wire.** `DATE` read through a driver `Date` shifts a day by time zone; text cannot. The display format is built from the text by string mapping for the same reason.
- **A new formatter, not `dayLabel`.** `dayLabel` is `Apr 12, 2027` and is used by other surfaces; the owner wants day-first only for place dates, so the existing formats stay byte-identical (acceptance #22).
- **The label is the one tooltip surface.** Pin and outline tips both print `fact.label`; changing the derivation changes both and nothing else, so the map components stay untouched.

## Verification (run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)
| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_tr1u_g1; createdb b8_tr1u_g1; DATABASE_URL=postgresql://localhost/b8_tr1u_g1 npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1795400000000_trip_place_visited_on` applied |
| 2 | `DATABASE_URL=postgresql://localhost/b8_tr1u_g1 npx node-pg-migrate down 1 -m migrations && DATABASE_URL=postgresql://localhost/b8_tr1u_g1 npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0` |
| 3 | SPEC.md Block A with `b8_tr1u_g1` substituted | `0`, `1|0`, `date|YES|none`, `0 1 1 0 `, `2`, `0`, `3`, `1` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/tripPlaceDates.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts)` | passes |
| 5 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0`; list any consumer outside `packages/contracts` that stops compiling (expected: none, every key is optional) |
| 6 | `git diff --quiet HEAD -- packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/placePlans.ts apps/web/lib/domain/trips.ts; echo "exit=$?"` | `exit=0` |
| 7 | `grep -c "visited_on" db/schema.sql` | at least `2` |
| 8 | `grep -rn "trip_places" apps/web/lib packages --include=*.ts \| grep -v test` | read every reader (`tripsStore.ts` `PLACES_OF`, `CITIES_OF`, `replacePlaces`, `replaceCities`, `storedCities`; `travelStore.ts`; `domain/travelItems.ts`; `geocodeCacheStore.ts`) and tell the implementer which must now select, keep, write or clear `visited_on` |
| 9 | `dropdb b8_tr1u_g1` | exit 0 |

Check first: `psql -Atc "show server_version"`; that the zod 4 forms you use typecheck as in the rest of `packages/contracts`; that no import cycle appears between `trips.ts` and `travelCities.ts` or between `travel.ts` and `trips.ts`; and whether `TripItemPlaceKey` (used by `compareTripItemPlaces`, `travelPlaceLabel` and `TravelMapItem`) can gain an optional field without touching its order and identity.
