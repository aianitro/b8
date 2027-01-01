# CONTRACT — TR1at-trip-flights
**Author:** contract-guardian
**Lease:** opened by the orchestrator before dispatch · closed by the orchestrator after G1

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| migrations/1795900000000_trip_flights.sql | NEW table `trip_flights` (id SERIAL, trip_id FK ON DELETE CASCADE, nullable segment_id UNIQUE FK to `loyalty_segments(id)` with no ON DELETE action, nullable flight_date, origin, destination, carrier, flight_number) with named CHECKs `trip_flights_kind_shape`, `_origin_shape`, `_destination_shape`, `_carrier_shape`, `_flight_number_shape`, `_flight_date_range`, `_airports_differ`, `_carrier_number_pair`; index `trip_flights_trip_idx (trip_id, id)`; partial unique expression index `trip_flights_typed_identity_key`. Down drops the table. Header carries the change class and the rollback `\copy` export command. | additive (new table, nothing existing altered). Down is lossy: typed flights and attachments are discarded. |
| db/schema.sql | `trip_flights`, its CHECKs, `trip_flights_trip_idx` and `trip_flights_typed_identity_key`, appended after the `trip_covers` block with comments. | — |
| packages/contracts/tripFlights.ts | NEW. `TripFlightSchema` (strict: id, kind, date, origin, destination, carrier nullable, flightNumber nullable), `TripFlightCreateRequestSchema`, `TripFlightPatchRequestSchema`, `TripFlightAttachRequestSchema` `{ segmentId }`, `TripFlightCandidateSchema`, list/single/delete/candidates response schemas, `TripFlightIdSchema`, constants `TRIP_FLIGHTS_MAX` 40, `TRIP_FLIGHT_CANDIDATES_CAP` 25, `TRIP_FLIGHT_WINDOW_DAYS` 3, `TRIP_FLIGHT_REFUSALS` (the ten fixed sentences), pure `tripFlightFieldsProblem`, `tripFlightWindow`, `tripFlightDateProblem`, `compareTripFlights`. | additive (new file) |
| packages/contracts/index.ts | one line `export * from './tripFlights';` with a comment. | additive |

## Rationale
**Two kinds, one table, no kind column.** A row is typed exactly when `segment_id IS NULL`. `trip_flights_kind_shape` is the only statement of what each kind holds, so the kind cannot disagree with the data. It is written with `IS NULL` and `IS NOT NULL` on every column, so it evaluates to true or false and never to NULL (a CHECK admits NULL). The shape CHECKs beside it are plain `column ~ pattern` and pass on the columns that are NULL by design in a linked row; on a typed row `kind_shape` has already required airports and date to be NOT NULL, so no typed row slips through by a NULL.

**A linked row stores only the reference.** The leg is the truth. A later mail that rewrites the leg's airports must show on the item at the next read, so no date, airport, carrier or number is copied (TRF-I21). A copied column would be a value that goes stale silently. "Cancelled" is also not stored here: it is the leg's state, read through the join, and the attachment is kept so a re-booked leg returns (DQ5).

**One leg on one item, decided by the database.** `segment_id` is UNIQUE table-wide. Typed rows hold NULL, which a unique constraint admits any number of times, so the constraint governs only linked rows. Two concurrent attaches of one leg cannot both commit: the loser gets SQLSTATE 23505 and the store answers `That flight is already on an item.` A handler-only check would lose the race (TRF-I22).

**No cascade toward the leg.** `segment_id` has no ON DELETE action, as every loyalty key. Deleting an item deletes its attachment rows (the `trip_id` cascade) and never a leg; an attached leg cannot be deleted from under an item. Loyalty never deletes a segment anyway.

**The typed identity treats NULL as equal to NULL.** DQ7 says two bare same-day same-airports flights are one. A plain UNIQUE on the columns would admit both, because NULLs are distinct. The index uses `COALESCE(carrier, '')` and `COALESCE(flight_number, '')`, an expression index that is valid on PostgreSQL 14 and later. `UNIQUE NULLS NOT DISTINCT` needs PostgreSQL 15 and was rejected because the floor is 14. The `''` stand-in cannot collide with data: the shape CHECKs make every stored carrier two characters and every stored number at least one. The index is partial (typed rows only) so a linked row, which has NULL in the whole key, is never compared. Being an expression index, a duplicate is 23505 and `ON CONFLICT` must use inference, as `trip_places_trip_place_key`.

**Store rules, not constraints: the date window and the cap.** The window depends on the item's period, and the cap counts NON-cancelled linked rows where "cancelled" lives in another table. Neither can be a CHECK, and both would read state other than the row. No CHECK reads the clock. The migration header tells the implementer to count and insert under `SELECT ... FOR UPDATE` on the item's `trips` row so two adds cannot both pass the count (this is the one concurrency rule a constraint cannot give). DQ3 (an item's period edit never touches flights) is why no trigger exists.

**Airport rule reused, not restated.** The contract imports `FareAirportSchema` and `normalizeFareAirport` from `fares.ts`. The carrier and number shapes are stated once in `tripFlights.ts` (`loyalty.ts` keeps its own private) and used for both requests and responses; a contract test ties them to `LoyaltyFlightLegSchema`. The database restates the three shapes as CHECKs because it must.

**Fixed refusal sentences through one `fixed()` helper.** A `z.unknown().transform` that adds ONE custom issue with a constant message, so a missing key, a null, a wrongly typed value and a malformed string all give the same sentence and none echoes input. `FareAirportSchema`'s own message is not used (it is lower case and not the spec's sentence).

**One predicate, one order.** `tripFlightDateProblem` decides the typed flight's window, the attach route's leg check and the client, so none can disagree; `tripFlightWindow` expands the period to first and last day because `trips.ts` keeps its expansion private (a test ties the window as a superset of `tripPlaceDateProblem`, TRF-C8). `compareTripFlights` is the one order (date then id) for the list, the Route and the store's ORDER BY, so they cannot disagree (failure mode 7).

**Strict everywhere, no `flights` key elsewhere.** Every object is strict, so a reused loyalty shape cannot leak a confirmation code, membership, program, award, state or source. No key is added to `TripDetail`, `TripSummary` or any trips or travel response.

## Domain invariants preserved
- **Money:** none read, stored or emitted. No price, fare or amount exists in any schema or column.
- **Null semantics:** `carrier` and `flightNumber` are null together for a typed flight that names no airline ("not given"), never `''`, never the text "null", never zero. Linked rows hold NULL in every flight column by design and the reader supplies the leg's values. `flight_date` is never defaulted.
- **Inheritance:** no nullable column here inherits from another table. `segment_id` NULL means "typed", and the column comments say so.
- **Derived values:** nothing stored that can be derived (no kind, no cancelled flag, no order, no airport name or point, no count).
- **Timestamps and dates:** a flight is a DATE only; no time or zone. Readers select `flight_date::text`.
- **Ledger:** no `transactions` table is touched or read. `loyalty_segments` is referenced by a foreign key and read by SELECT only.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
Not run by the guardian (no shell). The orchestrator runs spec acceptance #9 against `b8_tr1at_throwaway`. The Down drops `trip_flights` (its constraints, indexes and id sequence go with it). PostgreSQL floor 14: the migration uses no `NULLS NOT DISTINCT` and no feature newer than 14.

## Backfill / data correction required
- none. New table, no existing row is changed. No CSV backup for the Up. Before a Down on a real database, revert the application code, then export with the `\copy trip_flights TO '<path outside the repository>/trip_flights.csv' CSV HEADER` in the migration header (the Down is not lossless).

## Consumers checked
- `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json` NOT RUN by the guardian (no shell). `tripFlights.ts` has a new `z.NEVER` and `ctx.addIssue({ code: 'custom', ... })` inside `z.unknown().transform`; if `tsc` rejects the transform context typing, report to the guardian rather than reshape the contract.
- `packages/contracts/tripFlights.test.ts` (TRF-C1 to TRF-C14) is NOT written by the guardian (tests are outside this role); the implementer writes it. TRF-C11 needs today's literal key sets of `TripDetailSchema` and `TripSummarySchema`.
- Implementer must register the six new route files in `apps/web/lib/giftSurfaceRegistry.ts` (spec).
- Not affected: `trips.ts`, `travel.ts`, `travelCities.ts`, `fares.ts`, `loyalty.ts` (all read-only imports or untouched), every existing schema and every trips response.

## Deviations from the spec
- Three messages the frozen sentence list has no sentence for, exported OUTSIDE `TRIP_FLIGHT_REFUSALS` so the ten stay exactly the spec's: `TRIP_FLIGHT_CARRIER_MESSAGE` (`An airline is two letters or digits.`), `TRIP_FLIGHT_NUMBER_MESSAGE` (`A flight number is one to four digits and an optional letter.`) for a carrier or number of the wrong shape, and `TRIP_FLIGHT_EMPTY_PATCH_MESSAGE` (`Nothing to change.`) for an empty PATCH. None echoes input. The orchestrator may rule whether the spec should name them; TRF-C13 must then list them as schema messages, not as refusal sentences.
- The test file `packages/contracts/tripFlights.test.ts` was left to the implementer.
