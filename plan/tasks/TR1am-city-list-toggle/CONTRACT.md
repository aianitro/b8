# CONTRACT — TR1am-city-list-toggle
**Author:** contract-guardian
**Lease:** opened by the orchestrator before dispatch · closed by the orchestrator after G1

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| migrations/1795800000000_trip_city_on_list.sql | `trip_places.on_list BOOLEAN NOT NULL DEFAULT true` and the named CHECK `trip_places_on_list_city_only CHECK (place_kind = 'city' OR on_list)`. Down drops the CHECK, then the column. Header carries the change class and the rollback `\copy` export command. | additive (existing rows read true through the default; the CHECK holds for every existing row). Down is lossy: hidden flags are lost. |
| db/schema.sql | `trip_places` gains the column (after `visited_on`) and the CHECK (after `trip_places_visited_on_range`), with comments. | — |
| packages/contracts/travelCities.ts | `TripCitySchema` gains REQUIRED `onList: z.boolean()`. `TripCityListRequestSchema` and `TripCityTypedRequestSchema` gain `onList: z.boolean().optional()`. New `TripCityOnListRequestSchema` (strict `{ parentKind, code, name, onList }`), `TripCityOnListResponseSchema` (strict `{ city: TripCitySchema }`), types `TripCityOnListRequest`, `TripCityOnListResponse`. Header comment gains the rule and the route. | additive on requests; a new required key on an output, so typed `TripCity` fixtures and exact-key pins gain `onList` |
| packages/contracts/trips.ts | Header comment route table only: the `PATCH /trips/[id]/city-list` line. No schema change (it embeds `TripCitySchema`). | comment only |

## Rationale
**Stored, not derived.** `on_list` is a choice the owner typed; no other row determines it, so a stored column cannot go stale silently. It is not a "current" or "latest" value.

**NOT NULL DEFAULT true.** A city never touched is shown, exactly as /travel drew every city before this column, so true is the truth for every existing row and the default backfills them with no UPDATE. Nullable was rejected: a NULL would force every reader to decide what "unset" means. The response key is never null and never absent.

**The CHECK.** Only a city can be hidden. `place_kind = 'city' OR on_list` refuses false on a country, territory, state, park or older typed place. Both operands are plain booleans on NOT NULL columns, so no NULL comparison lets a row through. The route never writes a non-city row; the CHECK is the backstop.

**Required on the response, optional on requests.** Same argument as `coverVersion` and `coverFocus`: an optional response key lets a reply or fixture drop the state and the client lose it. Cost: typed `TripCity` fixtures gain `onList`; this is compile-time churn inside one repo, not a wire break. On requests, absent means "keep the flag the same city already has" (true for a city new on the item), the same three-way rule as `visitedOn` minus the null. It is not part of `cityIdentity`, so the duplicate rule is unchanged.

**The request key exists for Undo.** Accepted on the create and patch city entries so Undo of a removed hidden city can restore it hidden (spec R8). The toggle itself never uses that path; it uses the small route, because a whole-list replace would geocode an unresolved city and race with other saves.

**Shared refinements, not a copy.** The typed request's parent rule (US needs a state, Antarctica is no parent, code in catalog) moved into one function, `checkCityParent`, and the identity shape into `CityIdentityShape`. Both the typed request and `TripCityOnListRequestSchema` use them. This edits the typed request's definition but not its accepted or refused inputs, its issue messages or paths, or its key set. A zod `superRefine` schema cannot be extended cleanly, so sharing the pieces was the way to honour "reuse, do not copy".

## Domain invariants preserved
- **Money:** none read or written. Money fields are unaffected by a toggle.
- **Null semantics:** `onList` is true or false in every response; a request omits it to mean "keep", never "false".
- **Inheritance:** no nullable column here, so nothing inherits.
- **Derived values:** none stored; `net_worth_snapshots` untouched. `travel.ts` and every map schema gain no `onList`.
- **Identity:** the flag is not part of a city's identity; `trip_places_trip_place_key` is unchanged.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
Not run by the guardian (no shell). The orchestrator runs spec Block A against `b8_tr1am_throwaway`. The Down drops the CHECK first, then the column.

## Backfill / data correction required
- none. Existing rows read true through the default. No CSV backup for the Up. Before a Down on the server, export hidden cities with the `\copy` in the migration header (the Down is not lossless).

## Consumers checked
- `npx tsc --noEmit --incremental false -p apps/web` NOT RUN by the guardian. Expected to FAIL until the implementer adds `onList` to every typed `TripCity` fixture and row mapper, which is the intended effect of the required key.
- Implementer must update: the trips store (read `on_list` into every city; carry the flag across `replaceCities` by `cityIdentity`; new toggle function), typed fixtures, and the untyped contract-test fixtures parsed at run time (`packages/contracts/trips.test.ts`, `travelCities.test.ts`, `placesTerritories.test.ts`), which `tsc -p apps/web` does not see. Sweep: `grep -rln "parentKind" apps packages --include=*.test.ts --include=*.test.tsx`, then `npm test`.
- Not verified by the guardian: `z.RefinementCtx` as the type of `checkCityParent`'s second parameter (no shell to compile). If `tsc` rejects it, the implementer should report it to the guardian rather than reshape the contract.
- Not affected: `packages/contracts/travel.ts`, the map schemas, roll-up, candidates, suggestion, dismissal and link schemas.

## Deviations from the spec
- One, structural only: the typed city request's definition was refactored into shared pieces (see "Shared refinements"). Accepted input, refused input and issue text are unchanged.
- Column placed after `visited_on` and the CHECK after `trip_places_visited_on_range` in `db/schema.sql`, as the spec directs.
