# CONTRACT — TR1ag-trip-cover-photo
**Author:** contract-guardian
**Lease:** opened by the orchestrator before dispatch · closed by the orchestrator after G1

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| migrations/1795600000000_trip_covers.sql | New sequence `trip_cover_version_seq` and new table `trip_covers` (PK/FK `trip_id` → `trips(id)` ON DELETE CASCADE, `content_type`, `image`, `uploaded_at`, `version`). Four named or implicit constraints: the primary key, the foreign key, `trip_covers_content_type`, `trip_covers_image_size`. Down drops the table (and its owned sequence). | additive |
| db/schema.sql | Reflects the sequence and table (`CREATE TABLE trip_covers`, once). | — |
| packages/contracts/trips.ts | New `TripCoverVersionSchema` (positive safe integer), new `TripCoverResponseSchema` (`{ coverVersion: number \| null }`, strict), new REQUIRED key `coverVersion: TripCoverVersionSchema.nullable()` in `TripCoreShape`, so on both `TripSummarySchema` and `TripDetailSchema`. The endpoint list in the header comment gains the three cover routes. | additive on the wire; compile-time-breaking for typed fixtures (see Consumers) |

## Rationale
**Version mechanism: a sequence, not a timestamp and not a per-row counter.** `coverVersion` is the value of column `trip_covers.version`, filled from `trip_cover_version_seq` on insert (column default) and again on replace (the route's `ON CONFLICT (trip_id) DO UPDATE` must set `version = nextval('trip_cover_version_seq')`). Three alternatives were rejected:
- Derived from `uploaded_at` at millisecond precision: two quick replaces can collide, the URL `?v=` repeats and the browser keeps the old picture. The spec names this failure.
- `version = version + 1` on upsert: correct for replace, wrong after Remove. Delete then upload restarts at 1, the page asks for `?v=1` again, and the browser's private cache serves the first, deleted photo. A global sequence is never reused, so every write anywhere gets a token no earlier photo of any item ever had.
- A `has_cover` or `cover_version` column on `trips`: a second source of truth that can disagree with the row. Here "has a photo" is exactly "a row exists".

`version` is an opaque cache token, not a derived "current"/"latest" value. It cannot go stale silently: it is written in the same statement as the bytes and read only through that row. A rolled-back write burns a number; gaps are harmless because consumers compare for equality only. The column adds no constraint (so the table has exactly four) and no CHECK: the sequence has `MINVALUE 1`.

`uploaded_at` stays as information for a human reading the table; it is deliberately not the token.

**Class and required key.** The wire change is additive: a new key on outputs, no request changed, no existing key renamed or retyped, and the only readers of these payloads are this repo's own server and client. The key is REQUIRED (nullable, not optional) on purpose. The route-level failure mode named in the spec (#14b) is a PATCH, line or POST reply that omits the key, which the header then copies over its state and drops the banner. An optional key would type-check that omission; a required key makes tsc find every producer. The precedent `visitedOn` chose optional so older fixtures parse, but it is a per-place detail; here a missed producer is a visible regression on every edit. Cost: every typed `TripSummary` / `TripDetail` fixture and every row mapper must add `coverVersion` (listed below). That is compile-time churn inside one repo, not a wire break, so the class is additive.

**Response schema.** One `TripCoverResponseSchema` for both PUT (non-null) and DELETE (null), as the spec states. PUT returning null or DELETE returning a number is a route bug caught by the implementer's tests (#9, #11), not by a second schema. The GET of the bytes is not JSON and has no schema; it is documented in the header comment only.

**Not added** (minimal diff): no shared constants for the 4 MiB bound or the three content types. The database CHECK and the route own them; if the client needs the limit it can be added forward.

## Domain invariants preserved
- **Derived, not stored:** the token is not a "current" value derived from anything; it is written with the bytes it names. No "latest" column. Money tables untouched.
- **Money:** no money column or figure added. Every existing money field is byte-identical for an item with a photo (control #14 belongs to the implementer; the loaders must read `trip_covers.version` without joining the image into any aggregate; a scalar subquery or a LEFT JOIN on the primary key never multiplies rows, but the implementer must still prove #14).
- **Null semantics:** `coverVersion: null` means no photo, never 0 and never absent. `TripCoverVersionSchema` is `positive()`, so 0 does not parse. A reader must never draw an image from a null.
- **Inheritance:** no nullable column here means "inherit". `trip_covers` has no nullable columns.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
Not run by the guardian (no shell). Orchestrator runs it against the throwaway database, adds the `to_regclass('trip_covers') is null` check between the down and the second up, and pastes the output into EVIDENCE.md. Points to watch: (a) `ALTER SEQUENCE ... OWNED BY` is what makes the down's `DROP TABLE` also drop the sequence; if a second `migrate:up` fails with "relation trip_cover_version_seq already exists", the ownership did not take and the down must drop the sequence explicitly (fix forward before commit; the file is not yet committed). (b) The `pg_constraint` list (#4): on PostgreSQL 18 the two `NOT NULL` columns may also appear as constraints; the implementer should state the server version when recording the four-name list, and filter on `contype <> 'n'` if needed.

## Backfill / data correction required
- none. No existing row changes; existing items have no photo and `coverVersion: null`.

## Consumers checked
- `npx tsc --noEmit -p apps/web` → NOT RUN by the guardian. The orchestrator runs it; it is expected to FAIL until the implementer adds `coverVersion` to the places below, which is the intended effect of the required key.
- The implementer must update (tsc enumerates the complete list; these are the known classes):
  - Server: the trips store row mappers that build `TripSummary` and `TripDetail` (list loader, detail loader) and every route reply that returns a detail (POST `/trips` returns `null`; PATCH and the lines routes return the current version, #14b). The loaders read `trip_covers.version` only, never `image`.
  - Typed fixtures and factories in tests that build a `TripSummary` or `TripDetail` (the trips, travel page, new-places, place-date and undated UI tests in acceptance #10, plus any integration test that parses a response through `TripDetailSchema` or `TripSummarySchema`). Adding `coverVersion: null` to a fixture is not "weakening an assertion", but list each in GATES.md.
  - Client: components that build or copy a detail object (`TripItemHeader` inline-edit state, list items). They must treat `coverVersion === null` as no photo, not falsy-or-absent.
- Consumers not affected: contracts files that import from `trips.ts` but use only request schemas, helpers or constants; the roll-up, candidates, suggestions, dismissal and link schemas (they do not extend `TripCoreShape`); the receipts feature (untouched); the map and fare-watch code (read no `TripSummary` cover field).

## G1 return
The required-nullable `coverVersion` key on `TripCoreShape` broke three contract test fixtures that are parsed at run time (the type checker does not see them, because they are untyped object literals). Each now carries `coverVersion: null`, meaning "no cover photo". No schema, assertion or other fixture value was changed.
- `packages/contracts/trips.test.ts`: the shared `core` object (so `summary` and `detail` inherit it).
- `packages/contracts/placesTerritories.test.ts`: the trip summary literal in test PL5-C6.
- `packages/contracts/travelCities.test.ts`: the trip summary literal in the "PL4 trips.ts: cities beside places" block.
The guardian has no search tool in this run, so the sweep of `packages/contracts/**/*.test.ts` for any other `TripSummary` or `TripDetail` fixture lacking the key was NOT done. The orchestrator should run `grep -ln "TripSummarySchema\|TripDetailSchema" packages/contracts/*.test.ts` and the contract test suite, and send back any remaining failure.
