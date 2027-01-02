# PL7-park-marks-state — contract rationale

Class (BUILD.md 9.2): behavioural. No schema, type, migration or `db/schema.sql` change. Only file edited: `packages/contracts/travel.ts`.

## What changed
- `deriveTravelMap`: for each item, each place of kind `park` that is in the catalog and whose catalog entry (`placeLookup('park', code)`, from `./places`, already imported by this file's layer) has exactly one `states` entry that passes `isPlaceInCatalog('state', …)` adds `{ kind: 'state', code, plain: true }` to the per-item `places` map. If the state is already there (typed place, or a city parent) `plain` is set to true, so a park support makes the merged fact non-pinless (R4). The existing per-member loop then yields one fact per (member, kind, code, status) with no new code path, so counts, order and the earliest-item rule follow unchanged.
- `factLabel`: for a state fact, a single-state park in that state that sits on the chosen item now counts as a supporting dated place, through the same earliest-start / latest-end `consider` as a typed place or a city (R5). The park fact's own label and every other fact's label are unchanged, because the new branch only runs when `kind === 'state'`.
- New private helper `parkOnlyState(parkCode)`, one definition shared by both sites so derivation and label cannot disagree about which parks count.
- Header: `PARKS (PL7 …)` paragraph before TERRITORIES.

## Why here and not in apps/web
Every consumer (map, tooltips, focus view, counts) reads the facts. Deriving once in the contract keeps them consistent; no consumer needs a change.

## Unchanged
Multi-state parks, territory-code parks (AS, VI) and orphan park codes: no state, output byte-identical. `TravelMapFact` keys, `counts.parks`, `counts.countries`, `newPlaces.ts` untouched. Fact is never `pinless` (D3): a pinless planned fact draws nothing, which was the reported defect.

## Data
No stored row is rewritten, so no backfill and no CSV backup are needed. Existing past items listing a single-state park may show a higher state count (D2).
