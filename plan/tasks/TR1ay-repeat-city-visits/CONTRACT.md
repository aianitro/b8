# TR1ay-repeat-city-visits — CONTRACT (G1, contract-guardian)

Authored against the FROZEN SPEC.md and owner decisions D1 to D5 (ITEM.md). No shell was available to the author: the orchestrator runs Block A, acceptance #14, #15 and `tsc`. Nothing below has been executed.

## Change class (BUILD.md section 9.2)
- Migration `migrations/1796200000000_trip_city_repeat_visits.sql`: **WIDENING** on the Up (every row valid before is valid after: an identity existed at most once per item, and a lone row can neither overlap nor sit beside an undated sibling). The Up rewrites no row and needs no backup. The Down is **LOSSY** (deletes every repeated visit but the earliest of each city); the `\copy` backup command is in the migration header.
- `db/schema.sql`: mirror of the Up (partial index, plain trip_id index, function, constraint trigger).
- `packages/contracts/travelCities.ts`: additive on the wire (the request accepts strictly more; no key added or made required), behaviour-changing for the two array schemas.
- `packages/contracts/travel.ts`: additive (`deriveTravelMap` keeps the earliest copy of a repeated city; schemas unchanged).
- `packages/contracts/trips.ts`: **no change**. Its create/patch schemas delegate `cities` to `TripCitiesRequestSchema` / `TripCitiesResponseSchema`, and `bodyDateIssues` judges each entry by index against the period, which is correct per copy. `places` rules untouched.

## Database mechanism (A0-7)
- **No `btree_gist`** (prod availability UNCONFIRMED, T5; an exclusion constraint cannot express "undated beside dated" anyway). T5 is therefore moot.
- `trip_places_trip_place_key` keeps its name and columns but is now `WHERE place_kind <> 'city'`. Non-city rows: unchanged, SQLSTATE 23505.
- New plain index `trip_places_trip_id_idx (trip_id)`: the partial index no longer serves "the places of this item" for cities.
- `CREATE CONSTRAINT TRIGGER trip_places_city_repeat`, AFTER INSERT OR UPDATE OF (trip_id, place_kind, place_code, place_name, parent_kind, visited_on, visited_until), FOR EACH ROW, **DEFERRABLE INITIALLY IMMEDIATE**. Function `trip_places_city_repeat_check()`.
  - Judges the whole group (trip + city identity) by pairing rows on `ctid`, never "NEW against the rest": the table has no primary key and a deferred event can name a superseded row version.
  - Takes `pg_advisory_xact_lock(hashtext('trip_places_city_repeat'), trip_id)` first, so two concurrent writers of one trip cannot each pass against the other's uncommitted row (READ COMMITTED).
  - Refusal is SQLSTATE **23P01**, constraint name `trip_places_city_repeat`, message with no place name and no date.
  - AFTER ROW, so a multi-row INSERT (three visits in one statement) is judged after the whole statement landed; a DELETE-then-INSERT replace in one transaction works.
- Down: drops trigger and function, deletes every city visit but the earliest per (trip, identity) (`ORDER BY visited_on NULLS LAST, ctid`), drops the new index, recreates the ORIGINAL full unique index (text identical to 1794900000000's).

## What the implementer MUST change in store code (ON CONFLICT risk named by the spec)
1. Every `INSERT ... ON CONFLICT (trip_id, place_kind, place_code, (COALESCE(parent_kind,'')), (COALESCE(lower(place_name),''))) ...` that targets `trip_places_trip_place_key` must now repeat the index predicate: add `WHERE place_kind <> 'city'` after the column list. Without it PostgreSQL raises "there is no unique or exclusion constraint matching the ON CONFLICT specification".
2. **City rows must not use that conflict target at all** (they can no longer conflict with this index). Insert cities with a plain INSERT. Do NOT use `ON CONFLICT DO NOTHING` with no target for cities: a duplicate is refused by the contract first and by the trigger as 23P01, which `DO NOTHING` does not catch, and a silent drop would lose a visit.
3. The period edit (R4) passes through states the rule forbids (two copies cleared to undated before the merge; a cleared copy beside a dated one before removal). Run `SET CONSTRAINTS trip_places_city_repeat DEFERRED` at the start of that transaction's city work, do clear then merge/remove, then `SET CONSTRAINTS trip_places_city_repeat IMMEDIATE` so the check runs inside the transaction and not at COMMIT. Alternatively delete the partially cleared copies first; either way the result must satisfy the rule at the end.
4. Map 23P01 (`constraint = 'trip_places_city_repeat'`) to `400 INVALID_INPUT` as a backstop; the contract and the store's own judging (including cross-form `{ listKey }` vs typed repeats after resolution, via `cityRepeatProblem`) should refuse first.
5. Write ONE `name` per identity when several copies are stored (use the earliest copy's name). The response schema requires copies of one identity to be adjacent in `compareTripCities` order and to agree on name; two copies differing only in case would otherwise be separated by another city. Likewise write the same `on_list`, `source`, coordinates and key on every copy (R5).
6. Read `visited_on::text` / `visited_until::text`; sort the reply with `compareTripCityVisits` after normalising names (SQL `ORDER BY` must equal it: `COLLATE "C"` on name, then `visited_on NULLS FIRST`).

## Contract surface (exported from `packages/contracts/travelCities.ts`)
```ts
export const CITY_REPEAT_UNDATED_MESSAGE = 'A repeated city needs a separate date for every visit.';
export const CITY_REPEAT_OVERLAP_MESSAGE = "Visits to the same city can't overlap.";
export interface CityVisitDays { visitedOn?: string | null | undefined; visitedUntil?: string | null | undefined }
export function cityVisitRange(v: CityVisitDays): { from: string; to: string } | null;
export function cityVisitsOverlap(a: CityVisitDays, b: CityVisitDays): boolean;
export function cityRepeatProblem(visits: readonly ({ identity: string } & CityVisitDays)[]): 'undated' | 'overlap' | null;
export function cityRepeatMessage(problem: 'undated' | 'overlap'): string;
export function cityVisitAddress(c: { parentKind: CityParentKind; code: string; name: string; visitedOn?: string | null | undefined }): string;
export function compareTripCityVisits(a, b): number;   // compareTripCities, then visitedOn ascending (undated first)
export function earliestTripCity<T extends CityVisitDays>(visits: readonly T[]): T | undefined;
```
- `cityIdentity` and `compareTripCities` keep their meaning.
- `TripCitiesRequestSchema`: one issue on the array (no explicit sub-path, so the path is `cities` inside a body) with `CITY_REPEAT_UNDATED_MESSAGE` or `CITY_REPEAT_OVERLAP_MESSAGE`. Absent `visitedUntil` is a single day for the pure rule. The cap (50) counts visits (array length).
- `TripCitiesResponseSchema`: same-identity copies adjacent, strictly ascending by `visitedOn`, agreeing on `name`/`source`/`onList`, repeat rule holds; across identities strictly ascending by `compareTripCities`; a non-adjacent repeat is the old order message `must be in the fixed order and distinct`. The old message `must not name a city twice` is gone from the response schema.
- `deriveTravelMap` (`travel.ts`): among copies of one identity on an item with equal resolution the earliest usable `visitedOn` is kept (tie or none dated: first given); a resolved copy still beats an unresolved one. Counts, `pinless`, order and chosen `itemId` are therefore those of the city held once at its earliest visit; the parent fact's label already used the earliest start of every supporting copy.

## Deviations from the SPEC
1. **Response schema also requires copies of one identity to agree on `name`, `source` and `onList`** (SPEC R2 response text lists only adjacency, ascending order and the rule). Reason: it is what makes "the flag is the city's" (R5/A0-2) and "one name per identity" checkable where a reply is parsed, and it is what keeps copies adjacent in the fixed order. A fixture in the spec's own tests that gives two copies different flags would fail; none in the spec does.
2. **`trips.ts` unchanged** (the spec allowed "only if needed").
3. Constraint is a trigger, not an exclusion constraint; the spec's Block A and #15 expectations were hand-checked against it (statuses `0 1 0 0 1 1 0 1 0 1 1 0`, then counts `8`, `1`, `0`, `6`, `1`, `1`, `0`, `2`), not run.
4. Helper names are the author's; the spec does not pin them.

## Things to verify that the author could not run
- Block A and #15 against a real Postgres, in particular: `CREATE CONSTRAINT TRIGGER ... AFTER INSERT OR UPDATE OF <columns>` accepted; `tid` comparison operators (`b.ctid > a.ctid`) available; node-pg-migrate passing the `$fn$` body through unsplit.
- `db/schema.sql` is also loaded by `psql -f` in #15; if any other tool splits that file on semicolons, the function body breaks it.
- Existing contract tests that assert `must not name a city twice` (request and response side) change per the spec's "Existing tests that change".
