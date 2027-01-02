# TR1aw-trip-mode — contract surface (G1)

Author: contract-guardian. Lease was open. No shell: nothing below has been run. The orchestrator runs acceptance commands 1, 2, 4, 6, 9, 10, 14, 15, 16.

## Files changed
- `migrations/1796100000000_trip_mode_home.sql` (new). Up: `trips.trip_mode TEXT` and `trips.departure_airport TEXT` (both nullable, no default); CHECKs `trips_trip_mode_check`, `trips_departure_airport_shape`, `trips_departure_needs_air`; new singleton table `travel_settings` (`singleton BOOLEAN PRIMARY KEY DEFAULT TRUE` with CHECK `travel_settings_singleton_check`, `home_city_key TEXT` with CHECK `travel_settings_home_city_key_shape`). No row seeded. Down: drops the table, the three CHECKs, then the two columns. The header carries both `\copy` backup commands, the class, the reason for each CHECK and the note that an app-only rollback is safe.
- `db/schema.sql`: both columns and the three CHECKs added inside `CREATE TABLE trips` after `needs_confirm` (the order a migrated database has, since the migration appends); `travel_settings` appended at the end of the file after `trip_flights`.
- `packages/contracts/trips.ts`: `TRIP_MODES`, `TripModeSchema`, `TripMode`; private `TripDepartureAirportStoredSchema`; `mode` and `departureAirport` optional-nullable on `TripCreateRequestSchema` and `TripPatchRequestSchema`; required-nullable `mode` and `departureAirport` in `TripCoreShape`; cross-field rules in both request `superRefine`s and in `checkTripCore`; header comment "TRIP TYPE AND DEPARTURE AIRPORT" and the layering line now names `./fares`.
- `packages/contracts/travelHome.ts` (new): `TRAVEL_HOME_INVALID_MESSAGE`, `TravelHomeResponseSchema`, `TravelHomePutRequestSchema` and their types.
- `packages/contracts/index.ts`: one `export * from './travelHome'` line (with a comment).

## Classification (BUILD.md 9.2)
- Migration Up: additive. Every existing row reads NULL in both columns and satisfies all three CHECKs; every request valid before is valid after. No backup for the Up.
- Migration Down: lossy (drops every stored type, airport and the home city). Both backup commands are in the header.
- `db/schema.sql`: additive (mirror).
- `travelHome.ts`, `index.ts`: additive (new file, one export line).
- `trips.ts` request keys: additive (optional, nullable). `trips.ts` response keys: new and always sent, and REQUIRED, so every `TripSummary` / `TripDetail` fixture parsed at run time gains two keys. That is a widening on the wire (clients ignore unknown keys of a strict server payload only if they do not parse strictly; the repo's own fixtures do) and a narrowing for a producer (a reply missing either key no longer parses). Intended (spec DQ11, the `coverVersion` precedent). Existing contract tests and any fixture built in `apps/web` that parses a summary or detail need `mode: null, departureAirport: null`; `tsc -p apps/web` does not see the contract tests' runtime fixtures, so run the vitest commands (acceptance 6, 9).

## Behaviour pinned in the contract
- Request `mode`: absent / `null` / `'air'` / `'car'`. `'AIR'`, `'boat'`, `''`, numbers, booleans are refused by the enum. Request `departureAirport`: absent / `null` / a string normalised by the imported `FareAirportSchema` (`' sfo '` becomes `'SFO'`; `'SF'`, `''`, `'SFOX'`, `7` refused). The airport rule is not restated in trips.ts.
- Create: a string airport with `mode` other than `'air'` (absent, null, car) is refused on path `departureAirport`. A create with `departureAirport: null` and no type is accepted (nothing is being set).
- Patch: a string airport with `mode` stated and not `'air'` (`'car'` or `null`) is refused. With `mode` absent the stored type decides, so the contract accepts and the store refuses on a non-air item (Truth table 1 row 7). `{ mode: null }` and `{ departureAirport: null }` alone are changes. The check runs before the period branches and falls through, so it never hides a period issue. Unknown keys still refused (strict).
- Response: `departureAirport` non-null with `mode` other than `'air'` is refused by `checkTripCore`, on both summary and detail. The response airport is the stored form only (validated through `normalizeFareAirport(s) === s`, so lower-case or padded text is refused).
- `GET/PUT /travel/home`: `{ home: CitySearchResult | null }` and `{ key: <list key> | null }`, strict, `key` required (an empty body is refused). `''`, a malformed key and an extra key are refused; no coordinates anywhere. The message a refused PUT carries is the exported `TRAVEL_HOME_INVALID_MESSAGE`. Whether the bundled list holds a well-formed key is the server's check.

## Deviations from the spec
None in behaviour. Choices the spec left open:
1. The migration also names the singleton CHECK `travel_settings_singleton_check` (spec names four constraints; this is a fifth, following `fare_settings_singleton_check`). Acceptance 10's `pg_constraint` count and 16's name scan use only the four named ones, so they are unaffected.
2. `trips_departure_needs_air` is `departure_airport IS NULL OR COALESCE(trip_mode = 'air', FALSE)`. The spec did not give the body. The bare `trip_mode = 'air'` form is a bug: with `trip_mode` NULL the OR is NULL and a CHECK that is NULL passes, so Block A's `upd "NULL" "'SFO'"` would be accepted (expected refused). COALESCE keeps it a plain boolean.
3. The response airport check reuses `normalizeFareAirport` instead of a second regex, so the airport rule exists once (spec C2 scans for it not being restated).
4. `travel_settings` has no `updated_at`, as `fare_settings`; the spec did not ask for one.
5. `TRAVEL_HOME_INVALID_MESSAGE` is exported so the route and its tests share one sentence. It is a constant, not a schema.
6. The spec's fixed refusal `Pick one of your home airports.` (R4) is the store's message and is not exported from the contract: it depends on fare_settings.

## For the implementer
- Read and write `departure_airport` and `trip_mode` in every item select (summary, detail, create and patch replies) and emit both keys on every item, even when NULL. `GET /api/v1/travel/map` must not carry them.
- Write both columns in the SAME transaction as every other key of the request; read `fare_settings.home_airports` in that transaction. Truth table 1 is the store's matrix: the contract settles only rows 6, 16, 17, 19, 21 (create), 23. Absent keeps; `null` clears; `mode: car` or `null` writes a NULL airport; `mode: air` from none or car with no airport stated writes the first home airport (ascending by code, NULL when none); `mode: air` stored already `air` with no airport stated keeps the stored one.
- A non-home airport is the store's 400 with `Pick one of your home airports.`; the contract's own refusal messages (`a departure airport needs an air trip`) echo nothing either.
- `home_city_key` is the only thing stored for the home; resolve it with `cityByKey` on every read and treat a stale key as `{ home: null }`. The route's 400 body is `TRAVEL_HOME_INVALID_MESSAGE` for every refusal, including a body that fails `TravelHomePutRequestSchema`.
- Registry entry for `app/api/v1/travel/home/route.ts` is `no-transaction-data` (not mine).

## Checks wanted (I have no shell)
1. Acceptance 1, 2, 4, 6, 9, 14: tsc and the contract tests. Watch for an export-name clash: `TripMode`, `TRIP_MODES` or `TravelHome*` already exported from another contract file via `index.ts` would fail tsc.
2. Acceptance 10 (Block A) on a throwaway database; expected line 6 `0 0 0 1 1 1 1 1 1 ` and line 7 `0 1 1 1 0 `.
3. Acceptance 15 and 16.
4. `grep -c "\[A-Z\]{3}" packages/contracts/trips.ts` should print 0 if TR1AW-C2's not-restated scan is literal.
