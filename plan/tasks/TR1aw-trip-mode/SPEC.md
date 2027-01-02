# TR1aw-trip-mode — A travel item is an Air trip or a Car trip, and its Route starts and ends at home
**Roadmap item:** outside ROADMAP §5 (owner request 2027-01-01: "travel: add 2 types of trip - air and car, which defines route (from some airport or home)"). The brief and owner decisions D1 to D4 are in `plan/tasks/TR1aw-trip-mode/ITEM.md` and are binding. Builds on the Route map (TR1as `76615fb`), flights on an item (TR1at `03adb59`, Route stops from airports) and the inline edit of TR1w.
**Status:** FROZEN (G0 2027-01-01)
**Author:** spec-writer

## Goal
A travel item (`trips` row) gains an optional **trip type**: `air`, `car`, or none. An Air item also carries an optional **departure airport**, one of the household's fare-watch home airports. The household gets ONE **home city**, set once on /travel from the bundled city list. The Route on `/travel/[id]` then starts and ends at home.

- **Car item:** the Route's first stop and last stop are the home city (`Home · <City>`). Every leg is an ordinary place arc.
- **Air item:** the Route's first stop and last stop are the departure airport (`<CODE> · <City>`). The legs that touch them are drawn as flight arcs (dashed, plane glyph) under the rules of R9.
- **Untyped item (the default, no backfill):** its Route is byte-identical to today's, every stop, arc and byte of markup.
- **Typed item, start not available:** an item whose start cannot be drawn (Car with no home city set, Air with no departure airport) gets today's Route plus one short inline hint saying what to set. It never gets a point at (0, 0).
- **Round trip is always drawn (D3):** a typed item with a start always has a last stop at the same point.
- **Where it is edited:** the type and airport are edited in the Add form and inline on `/travel/[id]` (TR1w pattern, saved per field through the existing item PATCH). The home city is set in a dialog on /travel, beside the fare-watch plane icon.

Fare watch, flights, places, cities, counts, the /travel map, pins, tooltips, money, the chat agent tool and gift masking are unchanged.

## Owner decisions (binding, from ITEM.md)
- **D1** Car trips start at ONE household home city, set once on /travel, picked from the bundled city search (`GET /api/v1/travel/cities/search`).
- **D2** Each Air trip picks ONE of the fare-watch home airports (default: the first in the list). The Route starts at that airport even before any flight is added.
- **D3** The Route always closes with a last leg back to the start (home city for Car, departure airport for Air). Air legs are drawn as flight arcs (TR1at style); Car legs as place arcs.
- **D4** Type is optional: no backfill. An untyped item's Route is exactly today's. The Add form and the item page offer Air / Car / none.

## Decisions made here (every "spec decides" point in ITEM.md; the orchestrator may overrule at G0, see Open questions)
- **DQ1 Storage.** Item type in `trips.trip_mode` (nullable TEXT, CHECK `'air'` or `'car'`); departure airport in `trips.departure_airport` (nullable TEXT, CHECK `^[A-Z]{3}$`); CHECK that an airport exists only when the type is `air`. The home city in a NEW singleton table `travel_settings` (one row, `home_city_key` nullable, same boolean-primary-key pattern as `fare_settings`). `fare_settings` is not altered.
- **DQ2 Home city is stored as its bundled list key only.** The name, label and point are derived from the bundled list on every read (`cityByKey`). So the home point is, by construction, the same point a `{ listKey }` city on an item stores, and a home city equal to an item's city collapses with it on the Route. A stored key the bundled list no longer holds reads as "not set".
- **DQ3 Airport acceptance.** A stated non-null departure airport is accepted only if the item's resulting type is `air` AND the code is one of the CURRENT fare-watch home airports OR is exactly the code already stored on this item (so restating a stored code whose airport later left fare watch is accepted). Otherwise `400 INVALID_INPUT` with one fixed sentence that echoes no code and nothing is written.
- **DQ4 Stored airport later removed from fare watch: kept.** It is still a real airport. The picker lists the current home airports plus the stored code if it is not among them. Nothing rewrites a stored code when fare watch changes.
- **DQ5 Default airport, written at write time.** When an item becomes `air` (from none or from `car`), or is created as `air`, and the request states no airport, the store writes the FIRST home airport in the order fare watch stores them (ascending by code). With no home airports it writes NULL. An explicit `departureAirport: null` is stored as NULL (no default applied). NULL is never turned into "the first home airport" at read time, so changing fare watch never silently moves an old item's Route.
- **DQ6 Changing type resets the airport.** `car` or `null` stores a NULL airport (a non-null airport in the same request is refused). Going `air` to `car` to `air` therefore lands on the default again. No Undo.
- **DQ7 Unavailable start.** Car with no home city (or a stored key the list no longer holds), Air with a NULL airport, and Air whose stored airport has no point in the airport table (`airportByCode` answers null): the Route is today's Route for the item, plus a hint (R10). A code with no point is never placed at (0, 0).
- **DQ8 Failed read is not "not set".** If the home-city read throws for a Car item, the page logs one fixed line `travel home load failed` (error class and Postgres code only) and draws NEITHER the Route NOR the hint for that item (a Route drawn without its start would be partial). An Air item is not affected by that read.
- **DQ9 Home city is bundled-list only.** No typed town, no geocoder call, no network for the home setting. A town not in the list cannot be the home city (the owner may pick the nearest listed city).
- **DQ10 No list-row icon.** The /travel list rows carry no plane or car mark (rows are hash-pinned and the owner did not ask for one).
- **DQ11 Item response keys.** `trip_mode` and `departure_airport` appear on EVERY item response (summary, detail, create, patch) as required nullable keys `mode` and `departureAirport`, the TR1ag `coverVersion` precedent: an optional key would let a reply omit it and a client that replaces its copy with that reply would lose the value.
- **DQ12 Mode and flights are independent.** Typed or linked flights are allowed on an item of any type (or none). Nothing validates a flight against the type or the departure airport.

## Non-goals
The adversarial reviewer enforces each as a defect if present.
- **No road routing, driving distances, durations, real flight paths or great-circle arcs.** Car legs are the same quadratic arcs as every arc.
- **No second home city, per-member home, per-item home override, home address, or home city typed or geocoded** (DQ9). No change to `geocode_cache`, the geocoder or the city search route.
- **No mixed Air and Car legs on one item, no one-way trips, no "return to somewhere else"** (D3 says always return).
- **No change to fare watch:** `fare_settings`, `fareWatch.ts`, `fareWatchStore.ts`, `FareHomeAirports.tsx`, `FareWatchDialog.tsx`, `packages/contracts/fares.ts`, `app/api/v1/fares/**` are byte-identical to HEAD. Fare watch's behaviour, search keys, deals and push are unchanged; the home-airport list is only READ.
- **No change to flights:** `tripFlights.ts`, `TripFlights*.tsx`, `flightEdit.ts`, the flights store and routes, `airportData.ts`, `airportLookup.ts` are byte-identical. No validation that a flight matches the type or the airport (DQ12).
- **No change to places, cities, visit dates or ranges, counts, fill, pins, tooltips, `newPlaces.ts`, `deriveTravelMap`, `GET /api/v1/travel/map`, the year roll-up, budget, planned lines, charges, suggestions, cover photo, or the /travel list rows** (DQ10).
- **No new page.** No change to `gifts-surface-check.mjs` (its PAGES table gains nothing). One new route file (R5) and one registry entry for it.
- **No backfill and no inference:** no item is given a type because of its flights, places or name. A past item stays untyped until a person sets it.
- **No change to map geometry or its generators** (`mapWorld.ts`, `mapUs.ts`, `routeMap.ts` frame and crop logic) beyond what R9 needs to mark a leg as a flight arc.
- **No new npm dependency, no lockfile or `package.json` change, no edit to a committed migration, no `.gitleaksignore` change, no `globals.css` change.**
- **The owner's real home city, real towns or real airports in tracked files.** Fixtures use fabricated towns (`Zqville`, `Zqtown`, `Zqdale`) and fabricated airport codes (`ZQA`, `ZQB`, `ZQC`) in pure tests. Integration tests that need a real bundled key derive it at run time from the list (`CITY_LIST`, first entry of kind `country`, never hard-coded). Real IATA codes (`ATL`, `SFO`, `ORD`, `DEN`) appear only as public airport facts in fare-watch fixtures. No money figure anywhere.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1796100000000_trip_mode_home.sql` | `trips.trip_mode TEXT NULL` (CHECK `trips_trip_mode_check`), `trips.departure_airport TEXT NULL` (CHECKs `trips_departure_airport_shape`, `trips_departure_needs_air`); new singleton table `travel_settings` (`singleton BOOLEAN PRIMARY KEY DEFAULT TRUE` with CHECK, `home_city_key TEXT NULL` with CHECK `travel_settings_home_city_key_shape`, the `CITY_LIST_KEY_PATTERN` shape); no row seeded. Down drops the table, the three CHECKs and the two columns; header carries a `\copy` backup | additive (Up: every existing row and request valid before is valid after; existing rows read NULL); Down lossy |
| `db/schema.sql` | mirror of both columns, the three trip CHECKs, the new table and its CHECK | additive |
| `packages/contracts/trips.ts` | `TRIP_MODES`, `TripModeSchema`; `mode` and `departureAirport` optional-nullable on `TripCreateRequestSchema` and `TripPatchRequestSchema` (airport via the imported `FareAirportSchema` rule, not restated); required-nullable `mode` and `departureAirport` in `TripCoreShape` (summary and detail); cross-field rules in the request superRefines and in `checkTripCore` | additive on the wire (request keys optional; response keys new and always sent); the response keys are required, so existing fixtures parsed by `TripSummarySchema` / `TripDetailSchema` gain two keys (contract-guardian classifies per §9.2) |
| `packages/contracts/travelHome.ts` (new) | `TravelHomeResponseSchema` = `{ home: CitySearchResult \| null }` (reuses `CitySearchResultSchema`), `TravelHomePutRequestSchema` = `{ key: <list key> \| null }` | additive (new file) |
| `packages/contracts/index.ts` | one line exporting `travelHome` | additive |
| `apps/web/lib/giftSurfaceRegistry.ts` | one `no-transaction-data` entry for `app/api/v1/travel/home/route.ts` | registry (not a contract) |

No required key is added to any request. The new route is `GET` and `PUT /api/v1/travel/home`. `travel.ts` (`TravelMapItem`, `deriveTravelMap`) is NOT touched.

Pinned only so tests can import (nothing else about internals is prescribed):
- Migration file name `1796100000000_trip_mode_home.sql`; column names `trip_mode`, `departure_airport`, `home_city_key`; table `travel_settings`; the four constraint names above.
- New store file `apps/web/lib/travelHomeStore.ts`.
- `routeStops(trip, points, flights = [], start?: RouteStart | null)` in `apps/web/lib/travel/routeStops.ts`, where `RouteStart = { mode: 'car'; name: string; parentKind: CityParentKind; code: string; lat: number; lon: number } | { mode: 'air'; airport: RouteAirport }`. With `start` absent or `null` the function is today's, line for line.
- Markup attributes: `data-trip-mode` (the control), `data-trip-mode-option="none|air|car"`, `data-trip-airport` (the airport select), `data-route-hint="home|airport|airport-unknown"`, `data-home-city` (the /travel button), `data-home-city-search` (the dialog's field).

## Rules (numbered; acceptance commands reference these ids)
**R1. Storage.**
- `trip_mode` is NULL, `'air'` or `'car'`, no default. `departure_airport` is NULL or three upper-case letters, no default, and is non-NULL only when `trip_mode = 'air'` (DB CHECK). Every existing row reads NULL in both after the migration.
- `travel_settings` holds at most one row (`singleton` must be true). `home_city_key` NULL or a string matching `CITY_LIST_KEY_PATTERN`. NULL and "no row" both mean "not set".
- The household data is the same for both users. No column holds a name, a label or a coordinate of the home city (DQ2).

**R2. Item write semantics** (create, and `PATCH /api/v1/trips/[id]`; Truth table 1). Both keys are three-state:
- **Absent:** keep the stored value (an older client that knows neither key cannot wipe them; a rename, a period edit, a lists edit, a budget edit, `went`, `needsConfirm`, `memberIds`, a cover upload or a flight add/remove never changes either column).
- **`null`:** clear it. `mode: null` also clears the airport (DQ6).
- **Value:** set it (subject to R4).

Further rules:
- `mode: 'car'` stores a NULL airport. A non-null `departureAirport` in the same request, or stated with a resulting type other than `air`, is refused (`400 INVALID_INPUT`, nothing written).
- `mode: 'air'` with `departureAirport` absent: keep the stored airport when the stored type was already `air`; otherwise write the default (DQ5). `mode: 'air'` with `departureAirport: null` stores NULL.
- `departureAirport` stated while the request leaves `mode` absent applies to the stored type: accepted only if the stored type is `air`.
- A create with `departureAirport` and no `mode: 'air'` is refused.
- A PATCH of only `mode` or only `departureAirport` (including `null`) is a change, not "nothing to change".
- The type, the airport and every other key of one request are written in ONE transaction. A refused request writes nothing. The home airports are read inside that transaction.

**R3. Item read.** Every item response (`GET /trips`, `GET /trips/[id]`, create, patch, and any reply that returns an item) carries `mode` (`'air' | 'car' | null`) and `departureAirport` (three letters or `null`) on every item, with the key present. The schema refuses an airport with a type other than `air`. Neither key appears in `GET /api/v1/travel/map`.

**R4. Airport rule.** A stated airport is normalised by the existing fare-watch airport rule (trimmed, upper-cased, three letters) and then judged by DQ3. A code that is a valid shape but not a current home airport, and not the item's own stored code, is refused with the fixed sentence `Pick one of your home airports.`, with no code echoed.

**R5. Home city setting.** `GET /api/v1/travel/home` answers `{ home: CitySearchResult | null }` (`key`, `name`, `parentKind`, `code`, `label`, exactly the search result shape; no coordinates). `PUT` takes `{ key: <list key> | null }` and answers the same body.
- A key is accepted only if it is a well-formed list key AND `cityByKey` holds it. A malformed key, a well-formed key the list does not hold, an extra body key, a non-string and an empty string are `400 INVALID_INPUT` with ONE fixed sentence (`Pick a city from the list.`) that echoes nothing.
- `null` clears. The same `PUT` twice is idempotent.
- The caller check is `callerOf` FIRST (as `fares/settings`): a read-scope token may `GET` and is refused `403` on `PUT` before the body is read; no token is refused as `fares/settings` refuses.
- A stored key the list no longer holds answers `{ home: null }` (DQ2).
- Both household users read the identical body. The route answers no transaction data and reads no ledger table.

**R6. Home point.** The Route's home point is `cityByKey(home key)`'s latitude and longitude, unrounded. For the same key, it is exactly the point a city created on an item with `{ listKey: <same key> }` stores (`loadTripRoutePoints` reads it). Coordinates are compared at 4 decimals for the collapse (S5) and the dots, unchanged.

**R7. Route presence.** For an item with a type and an available start (R8 conditions), the Route's stops are `[start, ...today's stops, end]` with `end` at the start's point, then collapsed (R8).
- **The "two or more stops" rule counts the start and the end after the collapse.** A Car item with a home and ONE place shows a Route of three stops. A Car item whose stops are all at the home point, or with no place, collapses to ONE stop and draws no Route (`routeShown` false, `routeMap` null).
- An untyped item, or a typed item whose start is unavailable (DQ7), has today's stops exactly.
- The start and end count for the frame rule (routeMap F1) like any stop. A home city in a US state is US-kind, a home city in a country or territory is not (so a Car trip from a non-US home to a US state draws the World frame). An airport is US-kind exactly when its ISO country is `US` (unchanged).

**R8. Start and end stops.**
- **Order.** The start is stop 1 and the end is the last stop, whatever the dates of the other stops, flights or whether the item is dated. The start carries no date of its own.
- **Car labels.** `Home · <name>` (the bundled city's bare name), legend icon by the same rule as a city with that parent (flag for a country or territory parent, none for a state), `short` (the svg accessible name) the word `Home`. **Air labels.** `<CODE> · <City>` (the name when the table has no city), the country flag, `short` the bare code: the same as an airport stop of a flight.
- **Same-point collapse (S5, across kinds, unchanged).** Two adjacent stops at the same point (4 decimals) are one. Two bookend-specific rules apply ONLY when the start or the end takes part in a collapse:
  - The merged stop keeps the bookend's label (so a Car home equal to a listed city reads `Home · <name>`, never the city's own label), and takes the date (`visitedOn`, `visitedUntil`, `dateLabel`) of the real stop it absorbed.
  - A start that absorbs a first real stop takes that stop's `flightOut` (none else). An end that absorbs a last real stop takes that stop's `flightIn` and has no `flightOut`. So an Air start equal to a first flight's origin reads exactly as the first flight's origin does on an untyped item.
- A point reached again later (`A, B, A`) is one dot carrying every stop number; the start and the end share one dot (`numbers` `[1, n]`). Numbers are assigned after the collapse.
- The svg's accessible name reads `Route: 1 Home, 2 <name>, ..., <n> Home` for Car and the bare codes for the Air ends, no dates.

**R9. Arcs.**
- **Car:** the legs from the start and to the end are ordinary place arcs (chevron, solid). No leg is a flight arc unless it is a real flight leg of the item, as today.
- **Air:** a leg of the bookend that is not collapsed away is drawn as a flight arc (dashed, plane glyph, no chevron, the TR1at geometry) under these rules, and only these:
  - **The return leg** (last real stop to the end) is ALWAYS a flight arc, whatever kind the last real stop is.
  - **The outbound leg** (the start to the first real stop) is a flight arc UNLESS the first real stop is an airport stop. An airport stop at another point than the start is a ground transfer (the first flight departs elsewhere): that leg is a place arc, and no flight arc is invented between the start and that airport.
  - A real flight's own arc stays a flight arc exactly as today (the roles of the stops at its two ends).
- A model with at least one flight arc carries the existing `flights` list (each entry's `arc` is the arc's index); a model with none has no `flights` key (TR1at D5). `[data-route-arc]` equals `[data-route-dir]` plus `[data-route-plane]` (TR1at D5).
- The frame, the crop, the outline clipping and every number's rounding are unchanged.

**R10. Hints and unavailable start** (`data-route-hint`; Truth table 3). The hint is one short paragraph in the Route section's place (drawn even when the Route is not), shown only for a typed item:
- `home`: Car and no usable home city. Text `Set a home city on Travel to start this route from home.`, with a link to `/travel`.
- `airport`: Air and a NULL departure airport. Text `Pick a departure airport to start this route from it.`
- `airport-unknown`: Air and a stored code the airport table has no point for. Text `The departure airport is not on the map yet.`, naming no other text.
- An untyped item never shows a hint. A typed item whose start is available shows none. A failed home read (DQ8) shows none and draws no Route.
- A hint is never drawn as a stop, never as a point, and never changes the stops.

**R11. Item page control** (`/travel/[id]`, `TripItemHeader` area, TR1w pattern).
- A `data-trip-mode` radio group named `Trip type` with the three options `None`, `Air`, `Car` (`data-trip-mode-option`), saved per field through the existing item PATCH. Choosing `None` sends exactly `{ "mode": null }`, `Car` sends `{ "mode": "car" }`, `Air` sends `{ "mode": "air", "departureAirport": "<code>" }` when the airport list is known and non-empty (the select's current option, DQ5's default) and `{ "mode": "air" }` otherwise.
- The airport select (`data-trip-airport`, accessible name `Departure airport`) is drawn only while the type is Air. Its options are the current home airports in stored order plus the stored code if it is not among them (DQ4). Changing it sends exactly `{ "departureAirport": "<code>" }`. With no home airports and no stored code, no select is drawn and one line says so (`Add home airports in fare watch to pick one.`); the type can still be saved.
- The home airports are read for an item of ANY tab (Upcoming and Past), by the same loader fare watch uses; a failed read draws no select and keeps the stored code shown as text, and never breaks the page.
- On a failed save the control returns to the stored value and shows the existing field status (TR1w). Fields are `text-base sm:text-sm`, `min-h-11` on a phone.
- The control is drawn for every item, typed or not.

**R12. Add form** (`TripItemForm.tsx`, body builder in `travelPage.ts`).
- The same three-option control and the airport select (same options rule, same default). The create body carries `mode` only when it is not None, and `departureAirport` only for Air with a chosen airport. An untouched form sends exactly today's body (no `mode`, no `departureAirport` key).

**R13. Home city dialog** (`/travel`, `data-home-city`).
- A house icon button beside the fare-watch plane icon in the header opens a dialog. It shows the current home (`label`), a search field (`data-home-city-search`, `text-base sm:text-sm`) that uses `GET /api/v1/travel/cities/search`, a result list (pick one to save with `PUT`), and a Clear control (`PUT { key: null }`). Failure shows a status and keeps the stored value.
- The header layout keeps the same single row at desktop and the existing phone arrangement, with no sideways scroll at 390 px.
- The /travel page reads the home city server-side; a failed read shows the button with no current value and never breaks the page.

**R14. Untyped items are byte-identical.** For an item with `mode` null (or a typed item whose start is unavailable, DQ7) the following equal HEAD byte for byte: `routeStops` output, `routeMap` output, the `TripRouteMap` markup. The Route section carries no new element, attribute or placeholder for an untyped item. The header and the Add form gain the type control (R11, R12) for every item, so only their hash-pinned tests may re-pin (see "Existing tests that change").

**R15. Masking, registry and untouched surfaces.** The home city, the type and the airport are household data, identical for both users, and derive from no ledger table. The new route is registered `no-transaction-data` and calls `callerOf` first. No new page exists, so the HTTP script's PAGES table is unchanged. `mode`, `departureAirport`, `home_city_key` appear in no fare-watch, flights, loyalty, chat-tool, map or `travel.ts` file. The fare-watch settings response and row are byte-identical before and after any home-city write.

**R16. Phone.** At 390 px `/travel/[id]` (type control, airport select, hint, Route) and `/travel` (home dialog button and dialog) do not scroll sideways (`document.documentElement.scrollWidth <= 390`). The hint wraps rather than overflows.

**R17. Privacy and money.** No money figure in any tracked file or commit message. No amount, budget or transaction is read or written by any new path. Budget, planned lines and charges are byte-identical across any type, airport or home change.

## Conventions this task must honor
- **Sign:** no money. No amount or sign is read, written or shown.
- **Rounding:** none of the new fields is a computed figure. Coordinates are stored and compared as today: unrounded in the list, a COPY rounded to 4 decimals only for the collapse and the dots (S5 and `pointKey`); every emitted map number is rounded once to 2 decimals as today.
- **Landscape and exclusions:** not applicable; no transaction and no `hidden` or `exclude_from_budget` flag is read.
- **Null semantics:**
  - `mode: null` means "untyped" and `departureAirport: null` means "no airport chosen". Never `""`, never a default string.
  - **Absent means keep; `null` means clear.** The contract and the store must distinguish them.
  - "Not set" home is `null`, never a point at (0, 0). A real coordinate of 0 is valid (zero is never tested for truthiness).
  - A stored airport code with no point is skipped, never placed at (0, 0).
- **Time:** no wall clock in any new pure function or test (no `Date.now()`, no `new Date()`).
- **Wire format:** codes are upper-case three letters, modes are lower-case words, the home key is the existing `CITY_LIST_KEY_PATTERN` text.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB on the tree before the task | **yes** | devDependency | `createdb b8_tr1aw_probe && DATABASE_URL=postgresql://localhost/b8_tr1aw_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_tr1aw_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_tr1aw_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts`, `apps/web/vitest.integration.config.mts` | `dropdb --if-exists b8_tr1aw_throwaway; createdb b8_tr1aw_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1aw_throwaway npx node-pg-migrate up -m migrations >/dev/null && (cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1aw_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeRanges.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | None of the new columns, table, route, contract or test files exists yet; newest migration is `1796000000000_trip_place_visited_until.sql` | **yes** (created by this task) | n/a | `grep -c "trip_mode" db/schema.sql` prints `0`; `ls migrations \| tail -1` prints `1796000000000_trip_place_visited_until.sql`; `ls packages/contracts/tripMode.test.ts packages/contracts/travelHome.ts apps/web/lib/travel/tripModeRoute.test.ts apps/web/lib/travel/tripModeUi.test.ts apps/web/app/api/v1/trips/tripMode.test.ts apps/web/app/api/v1/travel/travelHome.test.ts apps/web/app/api/v1/travel/home/route.ts 2>&1 \| grep -c "No such file"` prints `7` | filled at G0 |
| T5 | HEAD baseline of the untyped Route (byte identity, R14) | **yes** | the implementer FIRST, on the UNCHANGED tree, renders the six baseline fixtures of TR1AW-R1 (fixture list in that test's description below), computes the SHA-256 of `JSON.stringify({ stops, model })` for each and of the SSR markup of `TripRouteMap` for fixture 3, and pastes the hashes with `git rev-parse HEAD` into `EVIDENCE.md`; TR1AW-R1 and TR1AW-U1 then pin the literals | TR1AW-R1 and TR1AW-U1 fail only on the literal until pinned | filled before any other edit |
| T6 | A fare-watch home-airport list can be seeded in the throwaway DB | **yes** | existing `saveHomeAirports` (`fare_settings`) used through `PUT /api/v1/fares/settings` handler in the test harness | the integration test seeds it itself (TR1AW-I3) | n/a |
| T7 | Network access, live geocoder, SerpApi, any browser for the unit and integration tests | **NO** | no command may need it (the home route reads the bundled list only) | n/a | n/a |

## Acceptance commands
Bash from the repo root `/Users/andreianpilogov/Documents/b8/app`. Set once: `U=postgresql://localhost/b8_tr1aw_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. Test ids are `TR1AW-<kind><n>`. Counts are read from the vitest summary line.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/tripMode.test.ts); echo "exit=$?"` | `exit=0`; TR1AW-C1..C7 pass (new, at least 50 tests); each table row its own assertion |
| 5 | `grep -c "TR1AW-C" packages/contracts/tripMode.test.ts` | at least `7` |
| 6 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/tripFlights.test.ts ../../packages/contracts/fares.test.ts); echo "exit=$?"` | `exit=0`; edits to existing assertions limited to "Existing tests that change" |
| 7 | `(cd apps/web && npx vitest run lib/travel/tripModeRoute.test.ts); echo "exit=$?"` | `exit=0`; TR1AW-R1..R9 pass (new, at least 45 tests) |
| 8 | `(cd apps/web && npx vitest run lib/travel/tripModeUi.test.ts); echo "exit=$?"` | `exit=0`; TR1AW-U1..U9 pass (new, at least 30 tests) |
| 9 | `(cd apps/web && npx vitest run lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/routeMapUi.test.ts lib/places/routeMap.test.ts lib/places/routeMapFlights.test.ts lib/travel/inlineEdit.test.ts lib/travel/travelPage.test.ts lib/travel/tripItemFormMarkup.test.ts lib/travel/flightsUi.test.ts lib/travel/travelPageUi.test.ts lib/travel/placeRangeUi.test.ts lib/travel/newPlacesUi.test.ts); echo "exit=$?"` | `exit=0`; edits to existing tests limited to the named list |
| 10 | Block A (database up / down / up, defaults, CHECKs, singleton) | prints exactly the expected lines |
| 11 | `dropdb --if-exists b8_tr1aw_throwaway; createdb b8_tr1aw_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/tripMode.test.ts); echo "exit=$?"` | `exit=0`; TR1AW-I1..I12 pass (new, at least 45 tests) |
| 12 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelHome.test.ts); echo "exit=$?"` | `exit=0`; TR1AW-H1..H11 pass (new, at least 25 tests) |
| 13 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips app/api/v1/travel app/api/v1/fares); echo "exit=$?"` | `exit=0`, no failed file; fare-watch files included and green unedited. Recorded as known pre-existing and nothing else: `travelYear.test.ts` (H-PL4-a), `travelPage.test.ts` TB-P3/TB-P7/TB-P10 and the cookies-outside-request-scope group (H-TR1ae-a, H-TR1u-a) |
| 14 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record exact `Test Files` and `Tests` counts against the GATES.md baseline plus new files. Known: `yearEndMoves.test.ts` on the 1st of a month; `loyaltyRedemptions.test.ts` `22.22` flake; source-scan timeouts under load pass on retry |
| 15 | `git status --porcelain -- migrations \| grep -c "1796100000000_trip_mode_home.sql"; git status --porcelain -- migrations \| wc -l; git diff --quiet HEAD -- $(git ls-files migrations); echo "exit=$?"` | `1`, then `1`, then `exit=0` (exactly one new migration; no committed migration edited) |
| 16 | `node -e "const fs=require('fs');const names=['trips_trip_mode_check','trips_departure_airport_shape','trips_departure_needs_air','travel_settings_home_city_key_shape'];let bad=0;for(const f of process.argv.slice(1)){const s=fs.readFileSync(f,'utf8');for(const n of names)if(!s.includes(n)){bad++;console.log('missing',n,'in',f)}if(f.endsWith('.sql')\&\&!/-- Down Migration/.test(s)){bad++;console.log('no down in',f)}}console.log('bad='+bad)" migrations/1796100000000_trip_mode_home.sql db/schema.sql` | `bad=0` (all four constraint names in the migration and in `db/schema.sql`; the migration has a Down section) |
| 17 | `git diff --quiet HEAD -- apps/web/lib/fareWatch.ts apps/web/lib/fareWatchStore.ts packages/contracts/fares.ts apps/web/components/FareHomeAirports.tsx apps/web/components/FareWatchDialog.tsx apps/web/components/FareWatchSummary.tsx apps/web/app/api/v1/fares packages/contracts/tripFlights.ts apps/web/components/TripFlights.tsx apps/web/components/TripFlightsEdit.tsx apps/web/lib/travel/flightEdit.ts apps/web/lib/travel/airportData.ts apps/web/lib/travel/airportLookup.ts packages/contracts/travel.ts apps/web/lib/travel/newPlaces.ts apps/web/lib/travelStore.ts apps/web/scripts/gifts-surface-check.mjs apps/web/app/globals.css apps/web/components/PlacesMapZoom.tsx; echo "exit=$?"` | `exit=0` (fare watch, flights, airport table, map contract and store, gift script, css untouched) |
| 18 | `grep -rlE "trip_mode\|tripMode\|departure_airport\|departureAirport\|home_city_key\|travel_settings" apps/web/lib/fareWatch.ts apps/web/lib/fareWatchStore.ts packages/contracts/fares.ts packages/contracts/travel.ts packages/contracts/tripFlights.ts apps/web/lib/travelStore.ts apps/web/lib/loyalty* apps/web/lib/agent* apps/web/lib/chat* 2>/dev/null \| wc -l` | `0` |
| 19 | `grep -c "app/api/v1/travel/home/route.ts" apps/web/lib/giftSurfaceRegistry.ts; git status --porcelain -- apps/web/app/api \| grep -E "route\.ts" \| wc -l; git diff --name-only HEAD -- apps/web/app/api \| grep -c "route\.ts"` | `1`, then `1` (the one new route file, untracked), then `0` (no existing route file edited) |
| 20 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 21 | `git status --porcelain \| grep -v "^??" \| awk '{print $2}' \| grep -E "\.(ts\|tsx\|sql\|md\|mjs)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no money figure in a tracked file; the new files are checked once staged) |
| 22 | `grep -rn "Date.now\|new Date(" packages/contracts/tripMode.test.ts apps/web/lib/travel/tripModeRoute.test.ts apps/web/lib/travel/tripModeUi.test.ts apps/web/app/api/v1/trips/tripMode.test.ts apps/web/app/api/v1/travel/travelHome.test.ts apps/web/lib/travelHomeStore.ts apps/web/lib/travel/routeStops.ts \| wc -l` | `0` |
| 23 | `grep -nE "fetch\(\|https?://\|geocode" apps/web/lib/travelHomeStore.ts apps/web/app/api/v1/travel/home/route.ts \| wc -l` | `0` (the home setting reads the bundled list only, DQ9) |
| 24 | `npm run build; echo "exit=$?"` | `exit=0` |

**Block A (database)**
```
U=postgresql://localhost/b8_tr1aw_throwaway
P="psql -d b8_tr1aw_throwaway -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tr1aw_throwaway; createdb b8_tr1aw_throwaway
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trips' AND column_name IN ('trip_mode','departure_airport')"
$P -c "SELECT count(*) FROM information_schema.tables WHERE table_name='travel_settings'"
$P -c "INSERT INTO trips (name) VALUES ('ZQTR1AW')"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT (trip_mode IS NULL AND departure_airport IS NULL) FROM trips WHERE name='ZQTR1AW'"
$P -c "SELECT data_type || '|' || is_nullable || '|' || coalesce(column_default,'none') FROM information_schema.columns WHERE table_name='trips' AND column_name='trip_mode'"
$P -c "SELECT data_type || '|' || is_nullable || '|' || coalesce(column_default,'none') FROM information_schema.columns WHERE table_name='trips' AND column_name='departure_airport'"
upd(){ $P -c "UPDATE trips SET trip_mode=$1, departure_airport=$2 WHERE name='ZQTR1AW'" >/dev/null 2>&1; echo -n "$? "; }
upd "'air'" "'ZQA'"     # air with an airport: valid
upd "'air'" "NULL"      # air with no airport: valid
upd "'car'" "NULL"      # car: valid
upd "'car'" "'SFO'"     # an airport on a car trip: refused
upd "NULL" "'SFO'"      # an airport on an untyped trip: refused
upd "'boat'" "NULL"     # unknown type: refused
upd "'air'" "'sfo'"     # lower-case airport: refused
upd "'air'" "'SFOX'"    # four letters: refused
upd "'AIR'" "NULL"      # upper-case type: refused
echo
ins(){ $P -c "INSERT INTO travel_settings (singleton, home_city_key) VALUES ($1,$2)" >/dev/null 2>&1; echo -n "$? "; }
ins TRUE "'c:FR:4885:235'"   # a well-formed key: valid
ins TRUE "'c:FR:4885:235'"   # a second row: refused (primary key)
$P -c "DELETE FROM travel_settings" >/dev/null
ins FALSE "'c:FR:1:1'"       # singleton false: refused
ins TRUE "'paris'"           # not a list key: refused
ins TRUE "NULL"              # not set: valid
echo
$P -c "SELECT count(*) FROM travel_settings"
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trips' AND column_name IN ('trip_mode','departure_airport')"
$P -c "SELECT count(*) FROM information_schema.tables WHERE table_name='travel_settings'"
$P -c "SELECT count(*) FROM trips WHERE name='ZQTR1AW'"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trips' AND column_name IN ('trip_mode','departure_airport')"
$P -c "SELECT count(*) FROM information_schema.tables WHERE table_name='travel_settings'"
$P -c "SELECT count(*) FROM pg_constraint WHERE conname IN ('trips_trip_mode_check','trips_departure_airport_shape','trips_departure_needs_air','travel_settings_home_city_key_shape')"
```
Expected output, one line each, in this order: `0`, `0`, `t`, `text|YES|none`, `text|YES|none`, `0 0 0 1 1 1 1 1 1 `, `0 1 1 1 0 `, `1`, `0`, `0`, `1`, `2`, `1`, `4`.

Meaning:
- The first Down removed both columns and the table.
- The trip inserted on the old schema survived the Up and reads NULL in both columns.
- Both columns are nullable text with no default.
- Valid combinations were stored; an airport on a car or untyped trip, an unknown, upper-case type and a lower-case or four-letter airport were refused.
- The singleton accepts one well-formed key, refuses a second row, a false singleton and a non-key, and accepts "not set" (NULL) once the table is empty.
- The second Down removed the columns and the table but kept the trip.
- The third Up restored both columns, the table and all four constraints.

A stub that adds no CHECKs prints `0 0 0 0 0 0 0 0 0 ` on line 6. A migration with no "airport needs air" CHECK prints `0 0 0 0 1 ...` (fourth and fifth are accepted). A default-valued column prints a default on lines 4 and 5. A missing Down fails at the first `down`.

**Truth table 1: item write matrix** (TR1AW-I2 to I7 on the store; contract-level rows marked C are also TR1AW-C2). `Home airports` are those stored in `fare_settings` in ascending order (`ATL`, `SFO`, `ORD` are public airport facts). Every 400 writes nothing (the stored pair after the request equals the pair before).

| # | Stored (type, airport) | Home airports | Request body | Result |
|---|---|---|---|---|
| 1 | (none, none) | ATL, SFO | `{ mode: 'air' }` | 200, (air, ATL): the default |
| 2 | (none, none) | no row | `{ mode: 'air' }` | 200, (air, null) |
| 3 | (none, none) | ATL, SFO | `{ mode: 'air', departureAirport: 'SFO' }` | 200, (air, SFO) |
| 4 | (none, none) | ATL, SFO | `{ mode: 'air', departureAirport: 'ORD' }` | 400, not a home airport |
| 5 | (none, none) | ATL, SFO | `{ mode: 'car' }` | 200, (car, null) |
| 6 | (none, none) | ATL, SFO | `{ mode: 'car', departureAirport: 'SFO' }` | 400 (C) |
| 7 | (none, none) | ATL, SFO | `{ departureAirport: 'SFO' }` | 400: stored type is not air |
| 8 | (air, SFO) | ATL only (SFO left) | `{ name: <other> }` | 200, (air, SFO) kept (DQ4) |
| 9 | (air, SFO) | ATL only | `{ departureAirport: 'SFO' }` | 200, (air, SFO): restating the stored code |
| 10 | (air, SFO) | ATL only | `{ departureAirport: 'ORD' }` | 400 |
| 11 | (air, SFO) | ATL, SFO | `{ mode: 'air' }` | 200, (air, SFO): kept, no default applied |
| 12 | (air, SFO) | any | `{ mode: 'car' }` | 200, (car, null) |
| 13 | (air, SFO) | any | `{ mode: null }` | 200, (none, null) |
| 14 | (air, SFO) | any | `{ departureAirport: null }` | 200, (air, null) |
| 15 | (car, null) | ATL, SFO | `{ mode: 'air' }` | 200, (air, ATL) |
| 16 | (air, SFO) | any | `{ mode: null, departureAirport: 'SFO' }` | 400 (C) |
| 17 | (air, SFO) | any | `{ mode: 'AIR' }`, `{ mode: 'boat' }`, `{ mode: '' }`, `{ mode: 1 }`, `{ mode: true }` | each 400 (C), unchanged |
| 18 | (air, SFO) | ATL, SFO | `{ departureAirport: ' sfo ' }` | 200, (air, SFO) normalised |
| 19 | (air, SFO) | any | `{ departureAirport: 'SF' }`, `{ departureAirport: '' }`, `{ departureAirport: 'SFOX' }`, `{ departureAirport: 7 }` | each 400 (C) |
| 20 | (air, SFO) | any | a period patch, a `places` patch, a `cities` patch, a budget patch, `went`, `needsConfirm: false`, `memberIds`, a cover upload, a flight added and removed | each keeps (air, SFO) |
| 21 | (none, none) | ATL, SFO | create `{ name, mode: 'car' }`; create `{ name, mode: 'air' }`; create `{ name, departureAirport: 'SFO' }` | 201 (car, null); 201 (air, ATL); 400 (C) |
| 22 | (none, none) | any | `{ mode: null }` | 200, (none, null): a change, not "nothing to change" |
| 23 | (air, SFO) | any | `{ unknownKey: 1 }`, `{ mode: 'car', extra: 1 }` | 400 (C): still strict |

**Truth table 2: Route stops and arcs** (TR1AW-R2 to R5; pure; fabricated towns; `routeStops` then `routeMap`). `H` is a fabricated home at a point no other fixture stop uses. Expected stop lists are written as `n label (roles)`. "arcs" lists each arc as `place` (chevron) or `flight` (plane). Each row is its own assertion. `A`, `B` are fabricated resolved cities with distinct dated visits (A earlier); `ZQA`, `ZQB`, `ZQC` are fabricated `RouteAirport`s at distinct points.

| # | Start | Item | Expected stops | Expected arcs |
|---|---|---|---|---|
| 1 | car, home `Zqville` | cities A then B | 1 `Home · Zqville`; 2 A; 3 B; 4 `Home · Zqville` | place, place, place; dots: three, the first `[1,4]` |
| 2 | car | no places, no flights | one stop (`Home · Zqville`); `routeShown` false; `routeMap` null | none |
| 3 | car | one city A | 1 Home; 2 A; 3 Home | place, place; Route shown |
| 4 | car | cities A (at the home point, dated) then B | 1 `Home · Zqville` carrying A's date; 2 B; 3 Home | place, place; A's own label does not appear |
| 5 | car | cities A then B (at the home point, dated last) | 1 Home; 2 A; 3 `Home · Zqville` carrying B's date | place, place |
| 6 | car | city A visited, home point reached again in the middle (A, C at home point, B) | 1 Home; 2 A; 3 C; 4 B; 5 Home: C is a stop on the start's dot | five stops; dot `[1,3,5]` |
| 7 | none | any of the fixtures above | exactly the untyped stops (equal to the no-`start` call) | exactly the untyped arcs |
| 8 | `null` explicit | the same | byte-equal to row 7 | byte-equal |
| 9 | air `ZQA` | cities A then B, no flights | 1 `ZQA · <City>`; 2 A; 3 B; 4 `ZQA · <City>` | flight (return leg 4 is `3→4`, outbound `1→2`), place (`2→3`), flight; `flights` arcs `[0, 2]` |
| 10 | air `ZQA` | one typed flight `ZQA` to `ZQB`, dated, then city B | 1 `ZQA` carrying the flight's date and `flightOut`; 2 `ZQB`; 3 city B; 4 `ZQA` | flight (the real one), place, flight (return); `[0, 2]` |
| 11 | air `ZQA` | one flight `ZQC` to `ZQB` (first flight departs elsewhere) | 1 `ZQA`; 2 `ZQC`; 3 `ZQB`; 4 `ZQA` | place (1→2, a ground transfer; no invented flight arc), flight (the real one), flight (return); `[1, 2]` |
| 12 | air `ZQA` | flights `ZQA` to `ZQB` then `ZQB` to `ZQA` | 1 `ZQA`; 2 `ZQB` (both roles); 3 `ZQA` | flight, flight; no extra stop |
| 13 | air `ZQA` | only one flight `ZQA` to `ZQB`, no places | 1 `ZQA` (flightOut); 2 `ZQB`; 3 `ZQA` | flight, flight |
| 14 | air `ZQA` | no places, no flights | one stop; no Route | none |
| 15 | air `ZQA` | a flight whose other airport has no point (one known end) | stops follow the untyped rule for that flight plus the bookends | the one-known-end arcs are place arcs |
| 16 | air `ZQA` | country-only stops (France, Germany) | 1 `ZQA`; 2 France; 3 Germany; 4 `ZQA` | flight, place, flight |
| 17 | car | typed flight `ZQB` to `ZQC` on the item | 1 Home; 2 `ZQB`; 3 `ZQC`; 4 Home | place (1→2), flight (real), place (3→4); `[1]` |

Plus property assertions on every row:
- Numbers run `1..n` with no gap.
- The last stop's point equals the first stop's point whenever both exist.
- `routeStops` never mutates its input and is deterministic.
- For Car, `routeMap(...).flights` is absent unless the item has a real flight (rows 1 to 6).
- For every row with `start` absent, the output equals the same call made before this task (TR1AW-R1).
- No stop ever carries latitude 0 with longitude 0 unless a fixture point has them (a start with no point is simply absent).

**Truth table 3: hints and availability** (TR1AW-U8 through the Route section markup; TR1AW-R8 for the pure part):

| Type | Home city | Departure airport | Point of the airport | Hint | Route |
|---|---|---|---|---|---|
| none | set | (n/a) | (n/a) | none | today's |
| none | not set | (n/a) | (n/a) | none | today's |
| car | set | (n/a) | (n/a) | none | with Home start and end |
| car | not set | (n/a) | (n/a) | `home` | today's |
| car | stored key not in the list | (n/a) | (n/a) | `home` | today's |
| car | read failed | (n/a) | (n/a) | none | none drawn (DQ8) |
| air | (n/a) | `ZQA` | known | none | with `ZQA` start and end |
| air | (n/a) | null | (n/a) | `airport` | today's |
| air | (n/a) | `ZQX` | none (`airportByCode` null) | `airport-unknown` | today's |
| air | read failed | `ZQA` | known | none | with `ZQA` start (DQ8 applies to Car only) |

The `home` hint carries a link whose `href` is `/travel`. An untyped item's Route section markup is byte-equal to HEAD (R14).

## Existing tests that change (each edit reported in EVIDENCE.md; nothing else in an existing test changes)
- `packages/contracts/trips.test.ts` and any other contract test that builds a `TripSummary` or `TripDetail` fixture parsed at run time: the fixtures gain `mode: null` and `departureAirport: null`. Assertions pinning the exact key set of a summary or detail gain the two keys. Unknown-key refusals still refuse an unknown key.
- `packages/contracts/tripFlights.test.ts`, `travel.test.ts`, `travelCities.test.ts`, `fares.test.ts`: change only if a fixture builds a `TripSummary` or `TripDetail`; only the two keys are added.
- `apps/web/lib/travel/travelPage.test.ts`, `inlineEdit.test.ts`, `tripItemFormMarkup.test.ts`, `travelPageUi.test.ts`, `flightsUi.test.ts`, `placeRangeUi.test.ts`, `newPlacesUi.test.ts` and any SSR hash covering the item header or the Add form: re-pins are allowed ONLY where the region hashed contains the new type control. Each re-pin is listed with its reason. A re-pin of the Route section's markup, of `routeStops`/`routeMap` output, or of a `/travel` list row for an untyped item is NOT allowed (R14).
- `routeStops.test.ts`, `routeFlights.test.ts`, `routeMapUi.test.ts`, `routeMap.test.ts`, `routeMapFlights.test.ts`: unchanged (they exercise the no-`start` call). If one must change, the reason is reported in EVIDENCE.md.
- Any integration fixture that builds a trip through SQL `INSERT INTO trips` keeps working with no new column stated (both are nullable).

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Untyped Route unchanged (R14) | the six T5 baseline fixtures rendered with `start` absent, with `start: null`, and through the page path for an item with `mode` null: any added stop, reorder, arc, element, attribute or byte differs from the pinned hash | #7 (R1), #8 (U1) |
| 2 | Type and airport are validated (R2, R4) | `'AIR'`, `'boat'`, `''`, `1`, `true` for `mode`; `'SF'`, `''`, `'SFOX'`, `7` for the airport; an unknown key; each 400, nothing written | #4 (C2), #11 (I2) |
| 3 | Airport only on Air (R2) | `{ mode: 'car', departureAirport: 'SFO' }`, `{ mode: null, departureAirport: 'SFO' }`, `{ departureAirport: 'SFO' }` on an untyped or car item, and a create with an airport and no type: 400; the DB also refuses `('car','SFO')` and `(NULL,'SFO')` | #4 (C2), #11 (I3), #10 (Block A) |
| 4 | Airport must be a current home airport (DQ3, R4) | a well-formed code that is not in `fare_settings` and not the stored one: 400 with the fixed sentence echoing no code; nothing written | #11 (I3) |
| 5 | Stored airport survives fare-watch changes (DQ4) | a stored code removed from fare watch, then a rename, a period patch and a restate of the same code: the code is kept and accepted; a NEW other non-home code is refused | #11 (I4) |
| 6 | Default written, never read-resolved (DQ5) | a NULL airport on an Air item after fare watch gains home airports: stays NULL (no silent default); `mode: 'air'` with `departureAirport: null` stores NULL | #11 (I5) |
| 7 | Keep-on-absent (R2) | a body with neither key (rename, period, lists, budget, went, needsConfirm, memberIds, cover upload, flight add/remove): the pair is byte-identical after each | #11 (I6) |
| 8 | Type change clears the airport (DQ6) | `{ mode: 'car' }` or `{ mode: null }` leaves a non-NULL airport | #11 (I7) |
| 9 | A refused request writes nothing (R2) | a body with a valid name change and an invalid airport: 400 and the name unchanged | #11 (I8) |
| 10 | Response carries both keys everywhere (R3) | an item reply (create, patch, detail, list) missing `mode` or `departureAirport`, an airport with a non-`air` type, or either key on `GET /travel/map` | #4 (C3), #11 (I9) |
| 11 | Home route validation (R5) | a malformed key, a well-formed key the list lacks, an empty string, a number, an extra key: 400 `Pick a city from the list.`, echoing nothing; nothing stored | #12 (H3) |
| 12 | Home route caller rules (R5) | no token; a read-scope token on `PUT` (403 before the body is read) | #12 (H5) |
| 13 | Home point equals an item city's point (R6, DQ2) | a home key K and a city created with `{ listKey: K }` resolving to different points, or the two not collapsing in `routeStops` | #12 (H7) |
| 14 | A stale home key is "not set" (DQ2) | a key stored directly that the bundled list lacks answering as a home, or throwing | #12 (H10) |
| 15 | The fare-watch settings are untouched (R15) | any change to `fare_settings`, or to `GET /api/v1/fares/settings`'s body, after a `PUT /travel/home` | #12 (H9), #17 |
| 16 | Home city and type reach no other surface (R15) | the keys or the value in fare watch, flights, loyalty, chat, map, `travel.ts` | #18 |
| 17 | Start and end present for a typed item with a start (R7) | Car or Air fixtures of Truth table 2 producing fewer than three stops where three are required, or a last stop at another point than the first | #7 (R2, R3) |
| 18 | Unavailable start never invents a point (DQ7) | Car with no home, Air with null or unknown airport drawing a first stop at (0, 0) or any added stop | #7 (R8), #8 (U8) |
| 19 | Single stop draws no Route (R7) | Car with a home and no place; Air with an airport and no place and no flight: a Route drawn with one stop | #7 (R2, R3), row 2 and 14 |
| 20 | Bookend label wins, the real stop's date is kept (R8) | rows 4 and 5: the city's own label shown instead of `Home · Zqville`, or the absorbed stop's date lost, or a date invented for the start | #7 (R3) |
| 21 | Air legs (R9) | rows 9 to 13: the return leg drawn as a place arc; an outbound leg into an airport stop drawn as a flight arc (row 11); a flight arc invented between the start and a different first-flight origin | #7 (R4) |
| 22 | Car legs are never flights (R9) | rows 1 to 6: a plane on a Car bookend leg; a `flights` key on a Car item with no real flight | #7 (R4) |
| 23 | Frame rule counts the bookends (R7) | a Car item with a non-US home and all-US stops drawn on the US frame; a US-state home with US stops drawn on the World frame | #7 (R6) |
| 24 | Hints (R10) | a hint on an untyped item; a hint for an available start; a missing hint for rows of Truth table 3; a hint for a failed home read; a Route drawn for a failed home read on a Car item | #8 (U8) |
| 25 | Control saves exact bodies (R11, R12) | `None` sending `{}` or omitting `mode`; an airport change sending `mode`; Air sending no airport when one is chosen; an untouched Add form sending `mode` or `departureAirport` | #8 (U3, U5) |
| 26 | Airport select rules (R11, DQ4) | the select drawn for Car or None; a stored code missing from the options; a non-home code offered; the select drawn with no options | #8 (U4) |
| 27 | Field size and phone (R11, R13, R16) | a field under 16 px at 390 px; `min-h-11` missing; `scrollWidth > 390` | #8 (U6), evidence probe |
| 28 | Registry and masking (R15) | the new route absent from the registry, classified other than `no-transaction-data`, not calling `callerOf` first, or reading a ledger table | #12 (H8, H11), #19 |
| 29 | No network, no geocoder (DQ9) | `fetch(`, a URL or a geocoder import in the home store or route | #23 |
| 30 | Money untouched (R17) | budget, planned lines, charges or links changed by any type, airport or home write | #11 (I10) |
| 31 | One item, one transaction (R2) | a type change and a period change in one body landing half-written after a forced failure | #11 (I8) |
| 32 | No wall clock (Conventions) | `Date.now` or `new Date(` in the new tests, store or stop code | #22 |

## Evidence required
- Block A output verbatim with its commands.
- The T5 hashes measured on the unchanged tree (with `git rev-parse HEAD`) and equal after the change.
- One `GET /api/v1/trips/<id>` body and one `GET /api/v1/trips` item over fabricated data, for an untyped, an Air (with an airport) and a Car item, each validated by `TripDetailSchema` and `TripSummarySchema`.
- One `GET` and one `PUT` `/api/v1/travel/home` exchange with a key derived at run time (the first country-kind entry of `CITY_LIST`), validated by `TravelHomeResponseSchema`, and the refusal body of each case of negative control 11 verbatim (to show none echoes its input).
- Truth table 2 as actually computed: for each row, the stop list (`n`, label, date label, roles) and the arc kinds, printed from the pure functions over the fabricated fixtures.
- The Truth table 1 rows as actually answered by the store: before and after pair for each, with the home airports that applied.
- A headless probe at 390 px and at desktop width on a fabricated database: `/travel/[id]` for an untyped, a Car (home set), a Car (home not set, hint), an Air and an Air (no airport, hint) item, the type control with each option chosen and the airport select open, and `/travel` with the home dialog open. It states `document.documentElement.scrollWidth <= 390` on both pages and the computed font size of the airport select, the type control and the dialog field (16px at 390 px). One screenshot per width, shrunk with `sips -Z 900` before reading. The fixture uses fabricated towns, with the home key derived as above; the owner's real city is never used.
- The list of existing tests edited, each with its reason, and the list of hashes re-pinned.

## Failure modes to test
- **Untyped drift.** The bookend logic running for an untyped item, or leaving an extra element, attribute, `flights` key or reorder (R14). A stub that always adds a bookend passes the typed rows but fails the baseline hashes; a stub that ignores the type passes the baseline but fails rows 1 to 17.
- **Sign-like inversion of the two legs.** The outbound and return legs swapped in the Air rule (the return is always a flight arc; the outbound is not when the first real stop is an airport stop).
- **Absorption.** The bookend's label losing to a real stop's label, or the absorbed stop's date or `flightOut`/`flightIn` lost; a start that absorbs a first flight origin dropping that flight's date from the legend.
- **Collapse off by rounding.** A home point from the list and the same city's stored item point differing in the 5th decimal so they do not collapse (R6, DQ2).
- **Wipe on re-save.** A PATCH that sends neither key clearing the type or the airport; a lists, period, budget, `went`, cover or flight write touching them; the Add form or an older client sending `mode: null` by default.
- **Default timing.** The default airport resolved at read time, moving an old item's Route when fare watch changes; the default applied on `departureAirport: null`; the default applied when the type was already `air`.
- **Stale airport.** A stored code removed from fare watch being refused on a restate, dropped from the picker, or rewritten; or a brand-new non-home code being accepted because the check read the wrong list.
- **Airport on a car item.** A `car` request leaving the old airport (violating the DB CHECK as a 500), or a 500 instead of a 400 for an airport stated with no air type.
- **Empty and null cases.** No `fare_settings` row (no home airports): `air` stored with a NULL airport, no select drawn, not a 500; `{ home: null }` for an unset or stale key; a home city whose coordinate is 0 treated as missing (never test a coordinate for truthiness).
- **Failed read is not "not set".** A home read that throws drawing the `home` hint, or a Route without its start (DQ8); a failed airport list read breaking the page.
- **Hint drawing as a stop.** A hint or an unavailable start becoming a point at (0, 0), or the hint shown on an untyped item.
- **Frame.** A home in a non-US place placed on the US frame because the bookend was skipped in the frame rule, or a US-state home on the World frame with only US stops.
- **Single stop.** A Route drawn for one collapsed stop; a Car item with home and one place not drawn (it must be).
- **Revisit.** The start, a middle revisit and the end on one dot drawn as two dots on top of each other (R8 dots).
- **Home route.** A key the bundled list lacks accepted; a body echo in the 400; `PUT` honoured for a read-scope token; the response carrying coordinates; a second row created.
- **Masking.** The home city, type or airport appearing in a gift-masked response or in a response for one user and not the other.
- **Fare watch.** A home-city write touching `fare_settings`; fare-watch home airports edited as a side effect of reading them; the fare-watch dialog markup changing.
- **Type-control saves.** `None` sending `{}`; two saves for one change; a failed save leaving the control on the new value; the airport select changing the type; the airport sent for Car.
- **Phone.** The hint, the select or the dialog wider than 390 px; fields under 16 px (iOS focus zoom).
- **Privacy.** The owner's real home city, towns or airports in a fixture, a test name, a comment or a note; a money figure in a comment.

## Scope guard (files allowed)
Create or edit:
- **Contract surface** (contract-guardian, lease opened BEFORE dispatch): `migrations/1796100000000_trip_mode_home.sql`, `db/schema.sql`, `packages/contracts/trips.ts`, `packages/contracts/travelHome.ts` (new), `packages/contracts/index.ts`, and the existing contract tests named above.
- `apps/web/lib/tripsStore.ts` (type and airport read, write, default, DQ3 check), `apps/web/lib/travelHomeStore.ts` (new), `apps/web/app/api/v1/travel/home/route.ts` (new), `apps/web/lib/giftSurfaceRegistry.ts` (the one entry).
- `apps/web/lib/travel/routeStops.ts` (the bookends), `apps/web/lib/places/routeMap.ts` (only what R9 needs to mark an implied flight leg; the existing `flights` model shape stays), `apps/web/lib/travel/travelPage.ts` (form body), `apps/web/lib/travel/inlineEdit.ts` and `useTripSaves.ts` (the type and airport saves).
- `apps/web/app/travel/[id]/page.tsx` (reads the home, airports and the airport table; passes the start to `routeStops`; the hint), `apps/web/app/travel/page.tsx` (the home button), `apps/web/components/TripItemHeader.tsx`, `TripItemForm.tsx`, `TripRouteMap.tsx` (the hint), and new components for the type control and the home dialog.
- New tests `packages/contracts/tripMode.test.ts`, `apps/web/lib/travel/tripModeRoute.test.ts`, `apps/web/lib/travel/tripModeUi.test.ts`, `apps/web/app/api/v1/trips/tripMode.test.ts`, `apps/web/app/api/v1/travel/travelHome.test.ts`; edits to the existing tests named in "Existing tests that change".

Not allowed: any existing route file, fare-watch files, flights files, `airportData.ts`, `airportLookup.ts`, `travel.ts`, `travelStore.ts`, `newPlaces.ts`, `gifts-surface-check.mjs`, `globals.css`, `PlacesMapZoom.tsx`, map geometry and its generators, any `package.json`, lockfile, `.gitleaksignore`, `.claude/**`, `plan/**` other than this task's own folder.

## Named test cases
Contract, `packages/contracts/tripMode.test.ts`:
- TR1AW-C1: `TRIP_MODES` and `TripModeSchema`: accepted `'air'`, `'car'`; refused `'AIR'`, `'boat'`, `''`, `null` (in the bare schema), numbers, booleans.
- TR1AW-C2: request schemas. The write matrix rows marked C in Truth table 1 on both create and patch; strictness (unknown key refused); `{ mode: null }` alone counts as a change on patch; the airport normalised by the imported fare-watch rule (`' sfo '` to `'SFO'`) and the rule is not restated (source scan).
- TR1AW-C3: response schemas. `mode` and `departureAirport` required nullable on `TripSummarySchema` and `TripDetailSchema`; an airport with a type other than `air` refused; a summary missing either key refused.
- TR1AW-C4: the existing key set of a summary and a detail plus exactly the two new keys (regression table).
- TR1AW-C5: `TravelHomeResponseSchema` and `TravelHomePutRequestSchema`: the list key accepted, `null` accepted, `''`, a malformed key, extra key refused; the response reuses `CitySearchResultSchema` (no coordinates).
- TR1AW-C6: no other contract changes: `TripCitySchema`, `TripItemPlaceSchema`, flights and fares key sets byte-equal to a pinned table.
- TR1AW-C7: `index.ts` exports `travelHome` and nothing was removed.

Pure route, `apps/web/lib/travel/tripModeRoute.test.ts`:
- TR1AW-R1: the six baseline fixtures (1. two cities, no flights; 2. country, state and park on the US frame; 3. two flights with roles, kept for the markup hash; 4. one flight, two airports, no places; 5. a ranged place (TR1av) and a flight dated inside it; 6. a single stop) give the pinned SHA-256 of `{ stops, model }` with `start` absent and with `start: null`.
- TR1AW-R2: Truth table 2 rows 1 to 8, Car.
- TR1AW-R3: rows 9 to 17, Air, stops.
- TR1AW-R4: arcs of every row (`routeMap(stops).flights` arcs, chevron count, `[data-route-arc]` identity).
- TR1AW-R5: absorption rows 4, 5, 10, 12: label, date, roles.
- TR1AW-R6: frame rule (US and non-US homes, US and non-US airports).
- TR1AW-R7: dots and numbers; the start and end share one dot; the `aria` label.
- TR1AW-R8: availability. A `start` with an invalid point (NaN, out of range) is skipped and the result equals the untyped result; a real 0 coordinate is kept.
- TR1AW-R9: source scan of `routeStops.ts`: no `new Date(`, no `Date.now(`, no `.reduce(`, no `'use client'`, no airport data import.

UI, `apps/web/lib/travel/tripModeUi.test.ts`:
- TR1AW-U1: the `TripRouteMap` markup for the T5 fixture 3 (no hint) equals the pinned hash, and no `data-route-hint` for an untyped item.
- TR1AW-U2: the item header markup: the `data-trip-mode` group with the three options and their accessible names, checked state per stored type, for an untyped, Air and Car item, on Upcoming and Past items.
- TR1AW-U3: `createItemBody`: untouched form sends today's exact body; Car sends `mode` only; Air with a chosen airport sends both; Air with no airports sends `mode` only.
- TR1AW-U4: the airport select: drawn only for Air; options are the home airports in stored order plus the stored code if absent; the no-airports line; the failed-read fallback (stored code as text).
- TR1AW-U5: inline save bodies: `None` is `{ mode: null }`, `Car` is `{ mode: 'car' }`, `Air` is `{ mode: 'air', departureAirport }`, an airport change is `{ departureAirport }` only; a failed save returns to the stored value with the field status.
- TR1AW-U6: fields are `text-base sm:text-sm`, `min-h-11` on a phone; the home dialog field likewise.
- TR1AW-U7: the /travel header: the home button beside the fare-watch button, its accessible name, the dialog with the current home, the search field, the pick and Clear actions.
- TR1AW-U8: the hint table (Truth table 3), text and `href`.
- TR1AW-U9: source scan of the new components: no `dangerouslySetInnerHTML`, no `confirm(`, no import of `airportData` or `cityList` into a `'use client'` file.

Integration, `apps/web/app/api/v1/trips/tripMode.test.ts` (scratch DB; each test seeds what it asserts):
- TR1AW-I1: create with each type, read back in detail and list.
- TR1AW-I2: shape refusals of negative control 2, on create and patch.
- TR1AW-I3: airport rules (DQ3 and R4): current home airports accepted, others refused, an airport without `air` refused, the fixed sentence echoing no code.
- TR1AW-I4: a stored code removed from fare watch (DQ4, control 5).
- TR1AW-I5: default timing (DQ5, control 6), with and without home airports.
- TR1AW-I6: keep-on-absent across the ten writes of Truth table 1 row 20.
- TR1AW-I7: type change clears the airport (control 8).
- TR1AW-I8: atomicity (controls 9 and 31).
- TR1AW-I9: response shape in every reply; `GET /travel/map` unchanged.
- TR1AW-I10: money byte-identical across a type, an airport and a home change.
- TR1AW-I11: deleting an item removes its type and airport with the row; another item untouched.
- TR1AW-I12: source scan of `tripsStore.ts`: the airport check reads the home airports inside the same transaction; no `new Date(`; both columns named in every item select.

Integration, `apps/web/app/api/v1/travel/travelHome.test.ts`:
- TR1AW-H1: `GET` with nothing stored answers `{ home: null }`.
- TR1AW-H2: `PUT` a key derived from the list, `GET` returns the search-result shape for it, no coordinates.
- TR1AW-H3: the refusals of control 11, each fixed sentence, nothing stored.
- TR1AW-H4: `PUT { key: null }` clears; the same `PUT` twice is idempotent.
- TR1AW-H5: caller rules (no token, read-scope token on `PUT`).
- TR1AW-H6: both household users get the identical body.
- TR1AW-H7: the home point equals the point of a city created with `{ listKey }` of the same key, and `routeStops` collapses them.
- TR1AW-H8: the registry entry is `no-transaction-data`, and the route calls `callerOf` before anything else (source scan).
- TR1AW-H9: `fare_settings` and the `GET /fares/settings` body are byte-equal before and after a home write.
- TR1AW-H10: a key stored directly that the list lacks answers `{ home: null }`.
- TR1AW-H11: source scan of the route and the store: no network, no ledger table name, no `new Date(`.

## Open questions for the owner (recommended default each; the defaults are what this spec states)
1. **Default airport timing (DQ5):** written at write time (first home airport, ascending by code), never resolved at read. Alternative: resolve at read so an untouched Air item follows fare watch. Rejected because it silently moves old Routes.
2. **Stored airport later removed from fare watch (DQ4):** kept and still offered. Alternative: refuse or drop it.
3. **No list-row mark (DQ10):** a plane or car icon on /travel rows is not drawn. Say so if the owner wants it (it would re-pin row hashes).
4. **Air leg rule (R9):** the return leg is always a flight arc; the outbound leg is a flight arc unless the first real stop is an airport (then ground). Alternative: both always flight arcs (would draw a plane from home airport to a different first-flight airport, which the brief's recommendation says not to invent).
5. **Car trip with a home and no place (R7):** no Route (one collapsed stop). Alternative: draw a Route "out and back" to nothing (not meaningful).
6. **Bookend label wins when a same-point stop is absorbed (R8)** (the Car home city that is also a listed visit reads `Home · <City>`, not the city's own name), and the absorbed stop's date stays on the merged row.
7. **Type change Air to Car discards the airport with no Undo (DQ6).** Going back lands on the default.
8. **Home city picked from the bundled list only (DQ9).** A town not in the list (the owner's, if so) cannot be the home; the nearest listed city is chosen. Alternative: allow a typed town with the geocoder (a larger task: geocode_cache, network, a home that can be unresolved).
9. **Response keys required-nullable (DQ11)** so every existing summary and detail fixture gains two keys. Alternative: optional keys, less fixture churn but a reply could drop them.
10. **Hint wording (R10)** is fixed as written; a change needs re-pinning U8 only.

## Rollback
The Down drops `travel_settings`, the three CHECKs and both `trips` columns, which discards every stored type, airport and the home city. Before it, back up to a path outside the repository (the migration header carries both commands):
`\copy (SELECT id, trip_mode, departure_airport FROM trips WHERE trip_mode IS NOT NULL) TO '<path outside the repository>/trip_modes.csv' CSV HEADER`
`\copy (SELECT singleton, home_city_key FROM travel_settings) TO '<path outside the repository>/travel_settings.csv' CSV HEADER`
Revert the application code first (`git revert` of the task commit returns the contract, stores, route, page, components and tests together), so nothing reads or writes the columns. Old clients never send `mode`, `departureAirport` or call the home route, and the request keys are optional, so they keep working. Rolling the application back WITHOUT running the Down is safe: the old code ignores both columns and the table (the old item responses simply omit the two keys, and the old schema does not read them). Run the Down too when the columns should go, because the CHECK `trips_departure_needs_air` would refuse an old-code write that cleared nothing but is otherwise inert. Fare watch data (`fare_settings`, watches, deals) is never touched by the migration or its Down.