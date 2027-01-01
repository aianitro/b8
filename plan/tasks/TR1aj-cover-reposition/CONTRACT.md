# CONTRACT — TR1aj-cover-reposition
**Author:** contract-guardian
**Lease:** opened by the orchestrator before dispatch · closed by the orchestrator after G1

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| migrations/1795700000000_trip_cover_focus.sql | Two columns on `trip_covers`: `focus_x`, `focus_y`, each `NUMERIC(5,2) NOT NULL DEFAULT 50` with a named CHECK (`trip_covers_focus_x_range`, `trip_covers_focus_y_range`) `BETWEEN 0 AND 100`. Down drops the two columns only. | additive |
| db/schema.sql | `trip_covers` gains the two columns and CHECKs, after `version`. | — |
| packages/contracts/trips.ts | New `TripCoverFocusAxisSchema`, `TripCoverFocusSchema` (`{x,y}` strict), `TripCoverFocusRequestSchema`, `TripCoverFocusResponseSchema`, types `TripCoverFocus`, `TripCoverFocusRequest`, `TripCoverFocusResponse`. New REQUIRED nullable key `coverFocus` in `TripCoreShape` (so on `TripSummarySchema` and `TripDetailSchema`). `checkTripCore` gains: `coverVersion` null if and only if `coverFocus` null. Route table comment gains the PATCH line. `TripCoverResponseSchema` is unchanged. | additive on the wire; compile-time-breaking for typed fixtures |

## Rationale
**Stored, not derived.** The focal point is something the owner typed by dragging; no other row determines it, so a stored column cannot go stale silently. It is not a "current" or "latest" value.

**NOT NULL DEFAULT 50.** A photo never repositioned is centred, which is how TR1ag drew it, so 50 is the truth for every existing row and the default backfills them with no UPDATE. Nullable was rejected: a null would force every reader to decide what "unset" means, and "no photo" is already the absence of the row. The payload's `coverFocus` is null exactly when `coverVersion` is null.

**Same table, not a second one.** The point belongs to the photo: it is replaced with it (PUT resets to 50/50) and dropped with it (DELETE removes the row). A separate table or a column on `trips` would let a point outlive its photo.

**Two-decimal scale, stated.** `NUMERIC(5,2)` holds 0.00 to 100.00 exactly. The response axis schema refuses a third decimal (`Math.round(n * 100) / 100 === n`), so what a payload carries equals what the column can hold. The REQUEST axis deliberately accepts any number from 0 to 100: the spec (negative control #10) sends `33.333` and expects `33.33` back, so the server rounds once, at storage, and answers the stored value. A request of `100.004` is still refused (above 100) and `0.004` is accepted and stored as `0`. The task brief said the request takes "the same axis rule"; it does not, because that rule would refuse the spec's own round-once case. Flag if the orchestrator wants it the other way.

**A reposition never touches `version`.** `coverVersion` stays the image's cache token; the point travels in the JSON beside it so the browser keeps its cached bytes. The route must UPDATE only `focus_x`/`focus_y` (zero rows matched means 404, never an insert: `image` is NOT NULL), and the PUT upsert must set both to 50 in its `DO UPDATE` branch. Inserting a new row relies on the column defaults.

**Required key.** Same argument as `coverVersion` (TR1ag CONTRACT.md): an optional key lets a PATCH, line or rename reply drop the point and the client would snap the hero back to centre. Cost: every typed `TripSummary`/`TripDetail` fixture gains `coverFocus` (null when `coverVersion` is null). Compile-time churn inside one repo, not a wire break, so the class is additive.

## Domain invariants preserved
- **Money:** no money column or figure added or read. Loaders read the point beside `coverVersion` from `trip_covers` (a scalar subquery or LEFT JOIN on the primary key) and must not join it into any aggregate; money fields must be byte-identical before and after a reposition (spec #2, #12).
- **Null semantics:** `coverFocus: null` means no photo, never `{0,0}`, never absent. A `0` axis is a real value (edge-aligned). Consumers must not use a falsy test on an axis.
- **Inheritance:** no nullable column here, so none inherits.
- **Derived values:** none stored; `net_worth_snapshots` untouched.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
Not run by the guardian (no shell). Orchestrator runs it against `b8_tr1aj_throwaway`, checks the column count (2, then 0 after the down with the table still present, then 2), the four CHECK names, and the boundary inserts of spec #4. Note the named constraints appear in `pg_constraint` as `trip_covers_focus_x_range` and `trip_covers_focus_y_range` (PostgreSQL 18 may also list NOT NULL constraints; filter `contype = 'c'` as the spec's command does). The down lists `focus_y` then `focus_x`; dropping a column drops its CHECK.

## Backfill / data correction required
- none. Existing rows read 50.00/50.00 through the default. No CSV backup is needed for the up. Before a down on the server, export `trip_id, focus_x, focus_y` if any point matters (the down is not lossless).

## Consumers checked
- `npx tsc --noEmit --incremental false -p apps/web` NOT RUN by the guardian. Expected to FAIL until the implementer adds `coverFocus` to every typed fixture and row mapper, which is the intended effect of the required key.
- Implementer must update: the trips store row mappers (list and detail loaders, and every reply that returns a detail: rename PATCH keeps the stored point, POST of a new item returns `coverFocus: null`), the cover route (PATCH new; PUT resets to 50/50), typed fixtures in the test files listed in SPEC "Expected edits", and client components that copy a detail (`TripItemHeader`). The three untyped contract-test fixtures fixed in TR1ag's G1 (`packages/contracts/trips.test.ts` `core`, `placesTerritories.test.ts` PL5-C6, `travelCities.test.ts`) carry `coverVersion: null` and need `coverFocus: null`; they are parsed at run time and `tsc -p apps/web` does not see them. Sweep: `grep -rln "coverVersion" apps packages --include=*.test.ts --include=*.test.tsx`.
- Not affected: the roll-up, candidates, suggestion, dismissal and link schemas (they do not extend `TripCoreShape`); the receipts feature; the registry; the Add form.
