# TR1ay-repeat-city-visits — gate log

## Tier — Full (BUILD.md A8)
Unique index on `trip_places` changes (migration) and the contract's city identity/order rules. Stated to the owner 2027-01-01. Owner decisions D1–D5 in ITEM.md.

## G0 — checks (orchestrator, 2027-01-01 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only; orchestrator saved its text verbatim).
- T1 `1`. T2 `exit=0`. T3 `exit=0` (cityList.test.ts 73 green on `b8_tr1ay_throwaway`). T4 `3`. T5 local `1`, prod UNCONFIRMED (moot if trigger-based; prefer no new extension). T6 `1796100000000_trip_mode_home.sql`. T7 by the implementer before any edit.
- origin/main = local HEAD `c400e01`. No dataless files under apps/web/lib, components, packages, migrations.
- Block A expected output hand-checked line by line by the orchestrator (cannot run before the migration exists; runs at G1).

## G0 — A0 (orchestrator answers to the spec's open questions)
- A0-1 CONFIRMED BY THE OWNER (ITEM D5): cleared copy beside dated copies is removed; Apply panel says so (R10 wording covers it).
- A0-2..A0-8 accepted as the spec states them.

## G0 — PASS
2027-01-01. Spec status DRAFT → FROZEN.

## G1 — contract-guardian (Sonnet)
Done 2027-01-01 (no shell; orchestrator ran the checks). Files: new `migrations/1796200000000_trip_city_repeat_visits.sql` (partial unique index for non-city rows, plain `trip_places_trip_id_idx`, constraint trigger `trip_places_city_repeat` DEFERRABLE INITIALLY IMMEDIATE, SQLSTATE 23P01; no btree_gist, T5 moot), `db/schema.sql`, `packages/contracts/{travelCities,travel}.ts`; trips.ts unchanged. Rationale and implementer to-do in CONTRACT.md. Class: Up widening, Down lossy (backup in header); contracts behaviour-changing for the two city array schemas. Deviation accepted: response schema also requires copies of one identity to agree on name/source/onList.

## G1 — checks (orchestrator, 2027-01-01 [TOOL])
- Block A: `2|0`, `0 1 0 0 1 1 0 1 0 1 1 0 `, `8`, `1`, `0`, `6`, `1`, `1 `, `0 `, `2` — exactly as expected.
- #14 `1`, `1`, `exit=0`. #15 `exit=1`, then `0 0 1 1 `.
- #2 `0`. tsc apps/web: 0 errors.
- Freeze digest: G1.sha256.

## G1 — PASS
2027-01-01. Lease closed.

## G2 — implementer report + orchestrator re-run (2027-01-01 [TOOL])
Implementer: #1–#11, #13–#18, #20, #21 green (full suite 244 files / 5408; build exit 0); #12 exit 1 on 58 failures, all reproduced on a clean HEAD worktree against the same DB; #19 61 hits (SQL `$1` placeholders in tripsStore.ts, 52 at HEAD; old schema.sql comments; QUEUE.md). Evidence in EVIDENCE.md (T7 at `c400e01`).
Orchestrator re-run: G1.sha256 verifies (0 mismatches); tsc apps/web 0 errors; tripCityRepeats + cityRepeatUi + inlineEdit + travelPage + routeNumbers 257 pass; integration cityRepeats + cityList 147 pass; money-shaped grep over added diff lines `0`.

## G2 — A2 (orchestrator amendments)
- #19 replaced by a money-shaped grep over ADDED lines only (`git diff -U0 | grep "^+" | grep -cE '\$[0-9]{2,}|\$[0-9],[0-9]'` → `0`); the spec's pattern matches SQL placeholders and cannot pass on a task that edits tripsStore.ts.
- #12: new hold H-TR1ay-a — integration `travelNewPlaces.test.ts` NP-P1 + three NP-P2 expect `New state`, get `New`; fail on HEAD too (likely since TR1ak2 `f518440`).
- Deviations accepted: (1) Add form sends copies merged as the server merges after a period change blanks them (R9); (2) R5 "any true" counts only entries stating a flag; (3) no ON CONFLICT touches trip_places in app code, city inserts stay plain INSERT.

## G2 — PASS
2027-01-01.

## G3 — adversarial-reviewer cycle 1 (2027-01-01)
BLOCK. B1 routeNumbers.ts:40-44,63-64: a visit absorbed by the home bookend (Car/Air item, home = a repeated city) falls back to the city's plain key and shows a later visit's number (two lines numbered alike; D4/R7/neg control #16); same fallback numbers consecutive repeats alike. Nits N1 (consecutive repeats collapse into one Route stop: owner decision), N2 (Undo re-sends a stale hidden flag), N3 (cross-form repeat may move a stored city). 22 hypotheses, 18 refuted. Inconclusive: R11 phone with five long-named copies.

## G3 cycle 2 — implementer fixes (2027-01-01)
B1 fixed (`repeatedCityLineKeys`; repeated cities numbered by visit key only, absorbed/merged visit shows none), D6 honoured (owner: back-to-back repeats stay one stop, later line unnumbered), N2 fixed (Undo sends no onList while copies remain). R11 probe closed: 44-char town x5 at 390 px, scrollWidth 390, fields 16px. Re-runs #1 #3 #4 #7 #8 #10 #13 (5414) #21 green; G1 digest intact.

## G3 — adversarial-reviewer cycle 2 (2027-01-01)
ACCEPT_WITH_NITS. B1 refuted (none,2,3,4), D6 honoured (1,none,2), once-held city unchanged, both production callers pass the set, N2 fixed, R11 evidenced. Open nits N3 (carried), N4 (client set vs server numbers until re-render), N5 (`repeated` defaults to an empty Set).

## G4 — checks (orchestrator, 2027-01-01 [TOOL])
G1 digest 5/5 OK; 16 unit/contract files 567 pass; integration cityRepeats 74 pass; build exit 0; full suite run by the pre-commit hook.

## G4 — PASS
2027-01-01.
