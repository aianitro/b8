# PL4-travel-cities — gate log

## Tier — Full (BUILD.md A8)
Migration on trip_places + contracts change + new outbound surface (Nominatim). Stated to the owner 2026-12-29.
Owner decisions D1–D2 in ITEM.md (recommended options, both).

## G0 — PASS 2026-12-29 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Toolchain: T1 `1`; T2 `exit=0`;
T4 `exit=0`; T5 none of the new files exist; T6 no network needed; 19 dataless files, all under `apps/web/.next`
(build output, not a gate input); `.next/dev` removed. T3 at G1.
- A0a (spec open questions 1–5, owner 2026-12-29, defaults chosen on all): a city counts and shades its parent
  (parent pin `pinless` when only resolved cities support it); a US city does NOT mark the US visited; the typed-place
  mode stays in the form; a geocoder no_match is cached and never retried for that spelling (transient failures
  retried) — narrows ITEM point 3; User-Agent `b8-travel-geocoder/1.0`, no contact.
Frozen.

## G1 — PASS 2026-12-29 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: migration
`1794900000000_trip_cities.sql`, `db/schema.sql`, new `packages/contracts/travelCities.ts` + `travelCities.test.ts`,
edits to `trips.ts`, `travel.ts`, `places.ts`, `index.ts` and the travel/trips/places contract tests. Class: migration
widening + additive (Down lossy for city rows); trips.ts additive; travel.ts/places.ts breaking (controlled, in-repo
consumers only). Deviations accepted: travelCities.ts does not import trips.ts (would be circular); a city's parent may
never be {country,'US'} in response schemas either (orphan in deriveTravelMap); layering allowlists gained './travelCities'.
Results on PG 16.14, fresh `b8_pl4_throwaway`: #9 up `exit=0`; Block A exactly as expected; Block B exactly as expected;
#4 4 files / 454 tests passed; #2 `0`; placesCatalog.ts/placePlans.ts untouched `exit=0`; index name grep `1`.
Web tsc: expected consumer breaks only (travelStore.ts, tripsStore.ts and ~15 web test fixtures missing `cities` /
`counts.cities`) — implementer's scope. Lease closed. Frozen.

## G2 — PASS 2026-12-29 (orchestrator)
implementer (fresh dispatch). EVIDENCE.md: #1–#12, #15–#21, #23–#25 pass; AC-L4 US drop 0 of 281. Orchestrator
re-ran web tsc `exit=0` and the places/travel/contracts unit sets (one fail, TY-W7, then fixed by A1).
- A1: TR1j's TY-W7 'leaves the map component untouched' (working-tree `git status` scope guard on PlacesMap.tsx and
  travel/travelMap.ts) removed from travelYearUi.test.ts with its now-unused import; PL4 R14/R16 must edit both and the
  pre-commit suite would block the commit. travelYearUi 21/21 after.
- A2: #22 as written counts SQL placeholders (`$1`). Replaced by: added diff lines matching `$<digit>` other than
  placeholders → 0 (orchestrator ran it; the only hit is `$1` in a query). No money figure.
- #13: 7 failures, all in `travelYear.test.ts`, pre-existing — implementer reproduced the same 7 on clean HEAD `a55cacb`
  (stale since TR1o `b66ba48`). Recorded as pre-existing H-PL4-a, not this task's.
Deviations accepted (EVIDENCE): PlacesMembers.tsx edit for the Cities chip (R18); search/lookup emitted into generated
cityList.ts; U+200E stripped from extract names; typed name matching the list stored as list city; US view draws
state-parent cities only.

## G3 — ACCEPT_WITH_NITS 2026-12-29
adversarial-reviewer (fresh dispatch): 32 falsification attempts refuted; nits N1–N5 → NITS.md. INCONCLUSIVE items run
by the orchestrator: INC1 platform fetch with the geocoder's init (redirect manual, cache no-store, headers) on
node v26.3.1 against a closed port → `TypeError ETIMEDOUT` (options accepted; port 9 is a fetch-blocked port, so the
reviewer's command gave "bad port"); INC2 after a fresh `npm run build` (exit 0): city list key and the Nominatim host
in `.next/static` → `0` / `0` (host present only in `.next/server`).
- A3 (owner 2026-12-29): the owner's trip towns are replaced by generic wording in ITEM.md, SPEC.md and EVIDENCE.md
  (public repo). Acceptance #21's pattern now reads `<owner trip towns, kept out of the repo>`; the orchestrator ran
  it with the literal names on the seven new test files → `exit=1`. Generated `cityList.ts` keeps Natural Earth's own
  public city entries (dataset, not a household fact).

## G4 — PASS 2026-12-29 (orchestrator)
Whole web unit suite `193 files / 2892 tests passed`; web tsc `exit=0`; `npm run build` `exit=0` (G3 INC2); contracts
#4 454 passed; integration #12 green, #13 only the 7 pre-existing `travelYear.test.ts` failures (H-PL4-a).
Cost: spec-writer ~181k, contract-guardian ~257k (Sonnet), implementer ~426k, reviewer ~178k subagent tokens.
