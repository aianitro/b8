# TR1am-city-list-toggle — gate log

## Tier — Full (BUILD.md A8)
Persisted per-city flag: new column on `trip_places` (migration), contract field on trip details/summaries, write route. Stated to the owner 2027-01-01. Owner decisions D1–D3 in ITEM.md.

## G0 — checks (orchestrator, 2027-01-01 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only role; orchestrator saved its text verbatim, filled the T1–T4 Measured cells).
- T1 psql prints `1`. T2 `b8_tr1am_throwaway|t` (migrated to `1795700000000_trip_cover_focus`). T3 newest migration `1795700000000_trip_cover_focus.sql`, `on_list` count 0. T4 prints 1.
- origin/main = local HEAD `57c5d5b`.
- Every existing file named in #5, #8–#10, #13 present; the functions named (placesGroups/Lines/Line, cityAdd/placeRemove/cityRemove/cityUndo/cityDate, createItemBody/editItemBody, cityIdentity, compareTripCities) exist.
- No dataless files under apps/web, packages, migrations (excluding node_modules, .next).

## G0 — A0 (orchestrator answers to the spec's open questions; owner may override)
All eight defaults accepted: new PATCH `/api/v1/trips/[id]/city-list`; typed places never hidable; `onList` optional on city request entries (Undo only); toggle always visible; `onList` required on the response city (fixture churn listed); failure sentence as written; hidden city muted in place; summary carries all cities.

## G0 — PASS
2027-01-01. Spec status DRAFT → FROZEN.

## G1 — contract-guardian (Sonnet)
Done 2027-01-01 (no shell; orchestrator ran every check). Files: `migrations/1795800000000_trip_city_on_list.sql` (new), `db/schema.sql`, `packages/contracts/travelCities.ts` (`onList` required on TripCitySchema, optional on both city request forms; `TripCityOnListRequestSchema`, `TripCityOnListResponseSchema`), `packages/contracts/trips.ts` (comment only). Rationale in CONTRACT.md. Class: additive (Down lossy).
Guardian deviation, accepted: to reuse the typed request's identity rules it extracted `CityIdentityShape` + `checkCityParent`, shared by the typed request and the new request; accepted/refused inputs of the typed request unchanged (reviewer to verify at G3).

## G1 — checks (orchestrator, 2027-01-01 [TOOL])
- Block A (run with `bash`; zsh does not word-split `$P`, A1): `0`, `2|2`, `boolean|NO|true`, `0 1 1 0 `, `1`, `0`, `4`, `1` — exactly as expected.
- `git status`: M db/schema.sql, M packages/contracts/travelCities.ts, M packages/contracts/trips.ts, ?? the one new migration (+ plan files).
- tsc: errors confined to the new required key: producer `lib/domain/travelItems.ts:174` (1) and fixtures in placeDateUi, inlineEdit, travelCitiesUi, tripItemFormMarkup, placesLinesUi, newPlacesUi, territoryUi tests. `checkCityParent`'s `z.RefinementCtx` typing compiles.
- Freeze digest: G1.sha256 (checked at G2/G4).

## G1 — A1 (orchestrator)
Block A is bash syntax; gate runs it with `bash`. As TR1aj G1 A1: tsc red at G1 accepted (compile-time enforcement of the required key); G2 requires tsc exit 0. Fixture edits limited to adding `onList` and listed in EVIDENCE.md; untyped runtime fixtures (contracts trips.test.ts, travelCities.test.ts, placesTerritories.test.ts) need it too.

## G1 — PASS
2027-01-01. Lease closed.

## G2 — implementer report + orchestrator re-run (2027-01-01 [TOOL])
Implementer: #1, #2 (4625 pass), #4 (70), #5 (434), #6 (66), #7 (73), #8 (348), #9, #10 (237), #11, #12, #15 green; #13/#14/#16 conflicts (below). Evidence in EVIDENCE.md (T7 hash measured at `57c5d5b` before edits).
Orchestrator re-ran: G1.sha256 all OK; tsc exit 0; #4+#6 136 pass; #7/#8 fresh DB, trips folder 348 pass; amended #13/#14/#16 below.

## G2 — A2 (orchestrator)
1. #13/#14 exclude `*.test.ts`: tsc (#1) requires `onList` on typed fixtures in `lib/places/territoryUi.test.ts` and `travelCitiesUi.test.ts`; no source under those paths changed or names the flag. Amended outputs: empty, `0`.
2. #16 first grep excludes node-pg `$n` placeholders (RT12 precedent); every one of the 25 hits is a placeholder; zero other hits.
3. #14 must run under bash (zsh aborts on the unmatched `lib/agent*` glob).
4. Accepted deviations: `useTripSaves.ts` gains `adopt()` (the held item lives there); `onCityList` optional on TripPlacesEdit; `tripPlaceDates.test.ts` fixture key (outside #5's list); sample GET/map bodies covered by TRAM-I1/I16/I17/I20; probe left to the orchestrator. Known race (#5 in report: whole-list save answer after toggle shows old icon until refresh) → reviewer to judge.

## G2 — PASS
2027-01-01.

## G2 — orchestrator headless probe (2027-01-01 [TOOL], `next start` on scratch DB b8_tr1am_shots, dropped after)
Desktop 1440 and phone 390 (standalone, coarse): 3 eye toggles, all inside city lines, none on country/state/park; phone targets 44x44; no sideways scroll (1440 / 390); tap hides one city (UI `data-city-hidden` + DB `on_list=f`); /travel list drops exactly that city; all cities hidden → no city names, row still listed; city-list route blocked → line restored + "Could not change that city. It is back as it was." ALL PASS. Probe at scratchpad, not committed.

## G3 — adversarial-reviewer REVIEW-1: ACCEPT_WITH_NITS
20 hypotheses; no BLOCK; DB never holds a wrong flag (race refuted for the DB). Nits N1–N4 in NITS.md. Inconclusive item (guardian refactor of the typed city request) resolved by the orchestrator: `git diff` shows the same three branches, messages, paths and field schemas, moved verbatim into `checkCityParent`/`CityIdentityShape`.

## G3 — A3 (orchestrator)
N1 fixed in-cycle: remove control `disabled={listPending}` while the city's toggle is in flight (React renders no attribute when false, so TRAM-U7 / TR1U-U1 markup pins unchanged). tsc exit 0; cityListUi, placeDateUi, newPlacesUi, inlineEdit, travelPageUi: 242 pass. N2–N4 open.

## G4 — PASS (orchestrator, 2027-01-01 [TOOL])
After A3: lint exit 0 (0 errors, 5 warnings in untouched files), build exit 0, `npm test` 221 files / 4625 tests pass, G1.sha256 all OK. Cost line: spec-writer, contract-guardian (Sonnet), implementer, adversarial-reviewer — one fresh agent each, no reuse.
