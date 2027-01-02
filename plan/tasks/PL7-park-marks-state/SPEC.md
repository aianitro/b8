# PL7-park-marks-state — A single-state national park marks its state on the travel map
**Roadmap item:** outside ROADMAP §5 (owner request 2027-01-01; follows TV1 travel items, PL4 cities). Owner decisions D1, D2 and orchestrator decision D3 are in `plan/tasks/PL7-park-marks-state/ITEM.md` and are binding.
**Status:** FROZEN (G0 2027-01-01; amendments in GATES.md)
**Author:** spec-writer

## Goal
On /travel, a travel item that lists a catalog national park whose catalog `states` has exactly one entry, and that entry is a catalog US state, now also puts that state on the map for every listed member, exactly as if the state had been added to the item by hand. A planned item (for example one listing Rocky Mountain National Park, catalog code `romo`, state CO) draws a hollow planned pin on Colorado and the outline tooltip shows the member as Planned with the item's link. A past item draws the filled pin, the shading, and raises that member's `counts.states` by one. Parks with several states (for example `yell`, `grsm`, `deva`) and parks whose state code is not a catalog state (for example `npsa`, `viis`) change nothing: output for them is byte-identical to today. The derivation lives only in `deriveTravelMap` (`packages/contracts/travel.ts`); counts follow from the facts. No page, component, route, store or migration changes.

## Non-goals
- No change under `apps/web/**` source (non-test): the map, tooltips, focus view, `travelMap.ts`, `travelStore.ts` read facts and stay as they are. A test there may be re-pinned only per the "Existing tests that change" list.
- No change to `lib/travel/newPlaces.ts`: TR1ae keeps "a park does not make its state held" (a park does not make its state a visited or previously held place for the New marks).
- No change to the /travel/[id] Places list, the /travel list rows, the Add form or place search, the open (grey) park trees, or the park pins themselves. The park fact is still yielded exactly as today, in addition to the state fact.
- No state derived for a park with zero, two or more `states` entries, or one entry that is not a catalog state (`isPlaceInCatalog('state', …)` false, e.g. `AS`, `VI`).
- No change to `PLACE_PARKS`, `PLACE_STATES`, `placesCatalog.ts`, `places.ts`, `trips.ts`, any schema, `TravelMapFact`, `TravelMapCityFact`, `PlaceCountsSchema` or any response shape. No new key on any fact.
- No `pinless` on a park-derived state fact (D3). No new counter (no "states via parks" count).
- No change to fill ramp colours, legend, pin glyphs, label layer, or the person filter rules.
- No migration, no `db/schema.sql` change, no new route, no new npm dependency.
- No stored data is rewritten: existing items are not edited; only the derived read changes (existing past items may show a higher state count, by D2).

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `packages/contracts/travel.ts` | `deriveTravelMap` derivation rule gains parks-to-state; header comment gains a PARKS paragraph; no exported type changes | behavioural (derivation only; schemas unchanged; controlled, every consumer reads the same function) |
| migrations, `db/schema.sql` | none | none |

## Required behaviour
R1. **Rule.** For each item, for each place entry whose `kind` is `park` and whose code is in the catalog, look up the catalog park. If its `states` has exactly one entry and `isPlaceInCatalog('state', thatEntry)` is true, the item gains a supporting place `{ kind: 'state', code: thatEntry }`, plain (not a resolved city), merged through the same per-item `places` map that item places and city parents use: one fact per (member, kind, code, status). A park code not in the catalog yields no park fact (as today) and no state.
R2. **Regular fact, never pinless (D3).** The derived state fact has no `pinless` key, whether visited or planned, so `travelHollowPins` draws a hollow pin for a planned one and `pinnedVisits` keeps a visited one.
R3. **Status.** Visited when the item is past, planned otherwise, by the existing `tripIsPast` rule; both facts can hold at once for one member. Only members listed on the item (and present in `members`) get the fact.
R4. **Merging.** If the same item also lists that state as a place, or a city in that state, the facts merge into one (no duplicate). Merge with a resolved city whose parent is that state: the park makes the merged fact NON-pinless (key absent), because a park support is plain. A state fact supported only by resolved cities stays `pinless: true` (unchanged from PL4). Across items the earliest-dated-item rule is unchanged (an undated item wins only when no dated one exists; ties to the lower id as today).
R5. **Label (Q1).** The state fact's `label` follows the same rule a city's parent follows: the earliest supporting visit date through `tripPlaceRangeLabel`, where the supporting places for the state now include a single-state park (in that state) that carries `visitedOn`/`visitedUntil` on that item; with no supporting date, the item's period label (null for an undated item). The park's own fact label is unchanged.
R6. **Counts.** `counts.states` increases by one per distinct state VISITED by the member, including states derived from parks; a state on both a park and a hand-added item counts once; a planned-only state is never counted. `counts.parks` is unchanged (the park still counts as a park). `counts.countries` is unchanged (a park never marks the United States).
R7. **Unchanged outputs.** For an input with no single-state catalog park, the result is byte-identical (same JSON text, same key order, same array order) to HEAD. For multi-state parks and territory-code parks, the result is byte-identical to HEAD.
R8. **Order.** `facts` stay ordered by member id, kind (country, state, park, territory), code in byte order, status (visited before planned). The derived state fact slots by that order; nothing else reorders.
R9. **Header.** The header comment of `travel.ts` gains a `PARKS (PL7 …)` paragraph beside CITIES that states R1, R2, R4 and the no-change cases, in the file's existing style. (Non-vacuous: a grep asserts it; acceptance #8.)
R10. **No figures.** No money figure in any tracked file or commit message; fixtures use fabricated members (ids 1, 2, 3), fabricated item ids, and catalog park codes only.

## Conventions this task must honor
- **Sign / rounding / landscape:** not applicable; no amount or coordinate is read.
- **Null semantics:** `label` null means an undated item with no supporting date (never a placeholder string, never 0); `pinless` key absent, never `false`; a member with no visited state has `counts.states` 0, never absent.
- **Dates in tests:** literal `today` (`2027-03-10`), Past items in 2019, Upcoming items in 2099; no `Date.now()`.

## Toolchain prerequisites
| # | Assumption | Required? | Verification command | Measured |
|---|---|---|---|---|
| T1 | `apps/web` vitest runs contract tests by relative path | yes | `(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts); echo "exit=$?"` → `exit=0` before the task | G0 |
| T2 | tsc runs with `--incremental false` | yes | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` → `exit=0` before the task | G0 |
| T3 | `packages/contracts/travelParkStates.test.ts` does not exist yet | yes | `ls packages/contracts/travelParkStates.test.ts 2>&1 \| grep -c "No such file"` → `1` | G0: `1` |
| T4 | HEAD baseline for PL7-B1 taken from HEAD's `travel.ts` | yes | see below | G2 |
| T5 | Postgres, network, live geocoder | NO | n/a | n/a |

**T4 (amended at G0, A0.2).** The guardian edits `travel.ts` at G1, before the implementer starts. The implementer takes the PL7-B1 pin from HEAD's `travel.ts` (`git show HEAD:packages/contracts/travel.ts` into a scratch copy outside the repo, or a throwaway worktree), records the literal `JSON.stringify` output or its sha256 in the new test, and never recomputes it from the new code. The orchestrator re-checks at G2.

**PL7-B1 baseline fixture (no single-state park):** members 1 and 2; items covering: a past item with `yell`, `grsm`, `deva`; an upcoming item with `npsa` and `viis`; a past item with a typed country, state and territory place; a past item with a resolved city in a state and an unresolved city in a country; an undated item; a `went` item; a multi-member item; an orphan park code. Every park in the fixture has `states.length !== 1` or a non-catalog state.

## Acceptance commands
Run from the repo root. New files: `packages/contracts/travelParkStates.test.ts` (ids `PL7-C<n>`, `PL7-B1`) and `apps/web/lib/travel/parkStateMap.test.ts` (PL7-C14).

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd apps/web && npx vitest run ../../packages/contracts/travelParkStates.test.ts lib/travel/parkStateMap.test.ts; echo "exit=$?")` | `exit=0`; at least 16 tests pass, covering every row of "Test cases" |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/tripPlaceDates.test.ts ../../packages/contracts/tripPlaceRanges.test.ts; echo "exit=$?")` | `exit=0`; the only edit to an existing assertion is the one in "Existing tests that change" |
| 4 | `(cd apps/web && npx vitest run lib/travel lib/places; echo "exit=$?")` | `exit=0`; any re-pinned assertion listed with the reason (Q4) |
| 5 | `cat packages/contracts/travelParkStates.test.ts apps/web/lib/travel/parkStateMap.test.ts \| grep -c "PL7"` | at least `16` |
| 6 | `git diff --name-only HEAD \| grep -v -E '^(packages/contracts/(travel\.ts\|travel\.test\.ts\|travelParkStates\.test\.ts)\|plan/QUEUE\.md\|plan/tasks/PL7-park-marks-state/.*\|apps/web/lib/(travel\|places)/[A-Za-z0-9]+\.test\.ts)$' \| wc -l` (plus `git status --short` untracked files checked by hand) | `0` |
| 7 | `git diff HEAD --stat -- packages/contracts/placesCatalog.ts packages/contracts/places.ts packages/contracts/trips.ts apps/web/lib/travel/newPlaces.ts apps/web/lib/travel/travelMap.ts apps/web/lib/travelStore.ts migrations db/schema.sql \| wc -l` | `0` |
| 8 | `grep -c "PARKS (PL7" packages/contracts/travel.ts` | `1` |
| 9 | `(cd apps/web && npx vitest run lib/travel/newPlaces.test.ts; echo "exit=$?")` and `git diff --name-only HEAD \| grep -c newPlaces` | `exit=0` and `0` |
| 10 | `(cd apps/web && npx eslint ../../packages/contracts/travel.ts ../../packages/contracts/travelParkStates.test.ts lib/travel/parkStateMap.test.ts; echo "exit=$?")` | `exit=0` |

In table cells, `\|` is a Markdown escape: run with a plain `|`.

### Test cases (minimum content of #2; each its own assertion, fabricated data)
- PL7-C1 past item `[park romo]`, member 1: facts are `1:state:CO:visited` and `1:park:romo:visited`; CO has no `pinless` key; `counts` equal `{ countries: 0, states: 1, parks: 1, territories: 0, cities: 0 }`.
- PL7-C2 upcoming item `[park romo]`: facts `1:state:CO:planned` and `1:park:romo:planned`, CO no `pinless`, `counts.states` 0 (the reported defect).
- PL7-C3 past `[romo]` and upcoming `[romo]`: CO visited and planned, one fact each, visited first.
- PL7-C4 past `[romo, grsa]` (both CO): one CO fact, `counts.states` 1, `counts.parks` 2.
- PL7-C5 `yell` (WY, MT, ID), past and upcoming: only the park fact; `counts.states` 0.
- PL7-C6 `grsm` (TN, NC) and `deva` (CA, NV): the same.
- PL7-C7 `npsa` (AS) and `viis` (VI): only the park fact; no state fact `AS`/`VI`; `counts.states` 0.
- PL7-C8 orphan park code `zzzz`: no fact, no count, no state.
- PL7-C9 item `[park romo, state CO]`: exactly one CO fact per status; counts.states 1.
- PL7-C10 `[park romo]` plus a resolved city in CO: CO fact has NO `pinless` key. Control: without the park, `pinless: true`.
- PL7-C11 `[park romo]` plus an unresolved city in CO: CO not pinless, one fact.
- PL7-C12 item `[romo]` listing member 1 only: member 2 gets no CO fact and `counts.states` 0; a member id not in `members` is ignored.
- PL7-C13 labels: past item in 2019 with romo `visitedOn` '2019-03-14' and no other date: CO `label` is `'14 Mar 2019'`; no visit date: the item's period label; undated item: null; the park fact's label unchanged. Two past items with romo, 2019 and 2021: CO `itemId` is the 2019 item's.
- PL7-C14 (`apps/web/lib/travel/parkStateMap.test.ts`) `travelHollowPins` for a planned-only `[romo]` includes CO; `pinnedVisits` for a visited `[romo]` keeps CO; no change to `travelMap.ts`.
- PL7-C15 order: item `[country FR, park romo, park zion, state AZ]` → `country FR`, `state AZ`, `state CO`, `state UT`, `park romo`, `park zion`, visited before planned.
- PL7-C16 every result parses as `TravelMapResponseSchema`; a park-derived state fact has exactly the keys `memberId, kind, code, status, itemId, label`.
- PL7-B1 baseline: the fixture output equals the pinned HEAD value exactly.

### Existing tests that change
- `packages/contracts/travel.test.ts` "parks count under parks, and a planned place is never counted" (~line 304): `zion` is single-state (UT), so `counts` becomes `{ countries: 0, states: 1, parks: 2, territories: 0, cities: 0 }`. The only known expected edit. Any other failing existing assertion is reported with the reason, not silently re-pinned (Q4).

## Negative controls
| # | Rule | Input that must NOT produce the state | Asserted by |
|---|---|---|---|
| 1 | Multi-state parks mark none (D1) | `yell`, `grsm`, `deva` | C5, C6, B1 |
| 2 | Territory-code park marks none (D1) | `npsa`, `viis` | C7 |
| 3 | A park never marks the US or any country | past `[romo]` | C1 |
| 4 | Planned never counts (D2) | upcoming `[romo]` | C2 |
| 5 | Park-derived state never pinless (D3) | `[romo]` both statuses | C1, C2, C14 |
| 6 | Pinless city support not lost | city-only CO | C10 control |
| 7 | Other members get nothing | member not on the item / not in `members` | C12 |
| 8 | Orphan park yields nothing | `zzzz` | C8 |
| 9 | No duplicate on merge | `[romo, state CO]` | C9 |
| 10 | No change outside `travel.ts` | diff | #6, #7, #9 |
| 11 | New marks untouched | `newPlaces.ts` | #9 |
| 12 | No extra key | fact keys exactly six | C16 |

## Evidence required
- PL7-B1 value from HEAD and from the working tree, equal.
- A printed table (fabricated) of facts and counts for past `[romo]`, upcoming `[romo]`, past `[yell]`, past `[viis]`.
- Every existing assertion edited outside the new test files, with its reason.
- Full hook suite green (`npm test`), count recorded.

## Failure modes to test
- Multi-state or territory-code park marking a state; checking `states.length === 1` but not `isPlaceInCatalog('state', …)`.
- Marking the state `pinless` (repeats the reported bug).
- Duplicate state facts or double counts on merge (park + state, two parks in one state, park + city).
- A planned park raising `counts.states`.
- Park losing to a resolved city's `pinless`, or a city-only state gaining `plain` (PL4 regression).
- A visited state fact for the member elsewhere must still hide the hollow pin (existing rule).
- Label regressions on non-park facts or the park's own label; malformed `visitedUntil` throwing.
- Key-order / array-order drift for unaffected input; a key with value `undefined`.
- Non-determinism (clock, unordered iteration not fixed by the final sort).
- Empty `places`, `memberIds` or `items` throwing.

## Rollback
`git revert` the commit. No migration, no stored data changed.

## Open questions (recommended defaults, accepted at G0 A0.1)
- Q1 Park `visitedOn` supplies the state's label: yes (R5).
- Q2 No apps/web change for US-only and focus views: yes.
- Q3 Park + resolved city: plain wins: yes (R4).
- Q4 Re-pinned apps/web assertions allowed when the change is exactly the new state fact, each listed: yes.
