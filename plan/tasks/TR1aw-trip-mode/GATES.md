# TR1aw-trip-mode — gate log

## Tier — Full (BUILD.md A8)
New columns + household home-city setting (migration) and contract changes. Stated to the owner 2027-01-01. Owner decisions D1–D4 in ITEM.md.

## G0 — checks (orchestrator, 2027-01-01 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only; orchestrator saved its text verbatim, status line only changed).
- T1 `1`. T2/T3 `exit=0` (placeRanges.test.ts 47 pass on `b8_tr1aw_throwaway`). T4 `0` / `1796000000000_trip_place_visited_until.sql`; new files absent. T5 measured by the implementer before any edit.
- origin/main = local HEAD `b4a5b16`. No dataless files under apps/web/lib, components, packages, migrations.
- Every path named in #9/#17 exists.

## G0 — A0 (orchestrator answers to the spec's open questions; owner may override)
1. All ten open-question defaults accepted (write-time default airport; stored airport kept after leaving fare watch; no list-row mark; return leg always a flight arc, outbound ground when the first real stop is an airport; Car with home and no place draws no Route; bookend label wins on collapse; Air→Car drops the airport, no Undo; home city from the bundled list only, per owner D1; response keys required-nullable; hint wording as written).
2. Backslashes before `|` and `&` inside acceptance-table cells are Markdown escapes: run the commands with plain `|` and `&&` (e.g. #16's `f.endsWith('.sql')&&...`).

## G0 — PASS
2027-01-01. Spec status DRAFT → FROZEN.

## G1 — contract-guardian (Sonnet)
Done 2027-01-01 (no shell; orchestrator ran the checks). Files: new `migrations/1796100000000_trip_mode_home.sql`, `db/schema.sql`, `packages/contracts/{trips,travelHome,index}.ts`. Rationale in CONTRACT.md. Class: additive Up (Down lossy, backups in header); response keys required-nullable (DQ11). Spec gap filled: `trips_departure_needs_air` body is `departure_airport IS NULL OR COALESCE(trip_mode = 'air', FALSE)` (a bare comparison passes on NULL mode). Extra constraint `travel_settings_singleton_check`.

## G1 — checks (orchestrator, 2027-01-01 [TOOL])
- Block A: exactly `0`, `0`, `t`, `text|YES|none`, `text|YES|none`, `0 0 0 1 1 1 1 1 1 `, `0 1 1 1 0 `, `1`, `0`, `0`, `1`, `2`, `1`, `4`.
- #15 `1`, `1`, `exit=0`. #16 `bad=1` on the spec's own bug only (see A1.1); migration carries all four names and a Down, schema.sql all four names.
- `grep -c "\[A-Z\]{3}" packages/contracts/trips.ts` → `0`. #2 → `0`.
- tsc apps/web: errors only in `lib/tripsStore.ts` (2, implementer: must emit the new keys) and 19 existing test files whose TripSummary/TripDetail literals lack the two keys (implementer, A1.2).
- Freeze digest: G1.sha256.

## G1 — A1 (orchestrator)
1. #16: the "-- Down Migration" check applies to the migration only; `db/schema.sql` ends in `.sql` but is a snapshot. Amended command: replace `f.endsWith('.sql')` with `f.startsWith('migrations/')`. Expected `bad=0`.
2. "Existing tests that change" widened, same pattern as TR1av A2.1: any existing unit or integration test whose TripSummary/TripDetail literal or `toEqual` needs `mode: null, departureAirport: null` may gain exactly those two keys (tsc names 19 files today: lib/places antarcticaUi, placeSearchUi, territoryUi, travelCitiesUi; lib/travel cityListUi, coverReposition, coverUi, inlineEdit, newPlacesUi, placeDateUi, placeRangeUi, travelPage, travelPageUi, travelUndatedUi, tripItemFormMarkup; lib tripBudgetUi, tripSuggestUi, tripsUi). Nothing else in those files changes; each file listed in EVIDENCE.md.

## G1 — PASS
2027-01-01. Lease closed.

## G2 — implementer report + orchestrator re-run (2027-01-01 [TOOL])
Implementer: #1–#12, #14–#18, #20, #22–#24 green (full suite 235 files / 5190; build exit 0); #13 exit 1 on the 54 known cookies failures only (H-TR1ae-a, same names on a HEAD worktree); #19 and #21 command flaws (below). T5 baseline hashed at `b4a5b16` before any edit. Evidence in EVIDENCE.md. Probe on prod build + fabricated DB: no sideways scroll at 390, 16px fields, saves read back.
Orchestrator re-ran: G1.sha256 all OK; tsc exit 0; #4+#7+#8 244 pass; fresh DB, #11+#12 100 pass; amended #19/#21 below. Screenshots desktop-car / phone-air checked.

## G2 — A2 (orchestrator)
1. #19 middle command: use `git status --porcelain -uall -- apps/web/app/api` (plain status shows the untracked `home/` folder, not the file). Result `1`.
2. #21 amended to added lines only (TR1av A2.2 precedent, SQL `$1` placeholders): `git diff -U0 HEAD | grep '^+' | grep -E '[$][0-9]+[.,][0-9]' | wc -l` → `0`; untracked non-plan files same grep → `0`.
3. Ratified: `packages/contracts/travel.test.ts` TV1-C8 import allow-list gains `./fares` (frozen trips.ts now imports FareAirportSchema); nothing else changed.
4. Ratified: Car home legend icon follows the existing `cityFlag` rule (US flag for a state parent); R8's bracket "none for a state" is overruled by its "same rule as a city" text.
5. Ratified: Truth table 2 row 15 fixture gets a city after the one-known-end airport so R9 and the row both hold.
6. Ratified: Add form reads home airports via `GET /api/v1/fares/settings` on first Air pick (TripItemAddControl outside scope).
7. Known: `packages/contracts/loyalty 2.ts`, `loyalty.test 2.ts` iCloud copies remain (scope guard blocks the move); untracked, not collected.

## G2 — PASS
2027-01-01.

## G3 — adversarial-reviewer REVIEW-1: ACCEPT_WITH_NITS (2027-01-01)
32 hypotheses, 30 refuted, 2 confirmed as nits; N1–N4 in NITS.md. N1 fixed by the orchestrator (class only, 6 hash literals re-pinned, tripModeUi + the three files 160 pass). Inconclusive: iOS Safari taps (H-TR1aw-a, owner).

## G4 — whole repo (orchestrator, 2027-01-01 [TOOL])
G1.sha256 all OK. tsc apps/web exit 0. lint exit 0 (5 warnings, untouched files). Unit suite 235 files / 5190 pass. Build exit 0. Integration: #11/#12 100 pass on a fresh DB at G2; #13 known cookies group only.

## G4 — PASS
2027-01-01. Awaiting the owner's go-ahead to commit and push (deploy carries migration `1796100000000_trip_mode_home`).

## Post-push — A4 (orchestrator, 2027-01-01 [TOOL])
Pushed `99ab621` on the owner's go-ahead; CI failed on TR1AW-R1 fixture 1 only: the model's `box` carries unrounded crop floats that differ between macOS and Linux (PL6 A4 / TRF-M1 precedent). Fix: TR1AW-R1 hashes `{ stops, model }` with `box` left out. Soundness: on macOS the box-inclusive hashes still equalled the T5 literals measured at `b4a5b16` (12 pass) immediately before the change, so the box-free hashes of this tree are HEAD's. Five literals re-pinned (fixture 6 has no model, unchanged); file 110 pass.
