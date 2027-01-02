# TR1av-place-visit-range — gate log

## Tier — Full (BUILD.md A8)
New nullable column on `trip_places` (migration) and additive contract fields on place/city shapes. Stated to the owner 2027-01-01. Owner decisions D1–D3 in ITEM.md.

## G0 — checks (orchestrator, 2027-01-01 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only; orchestrator saved its text verbatim).
- T1 `1`. T2 `exit=0`. T3 `exit=0` (placeDates.test.ts green on `b8_tr1av_throwaway`). T4 `0` / `3`. T5 `1795900000000_trip_flights.sql`. T6 measured by the implementer before any edit.
- origin/main = local HEAD `03adb59`. No dataless files under apps/web/lib, components, packages, migrations.

## G0 — A0 (orchestrator answers to the spec's open questions; owner may override)
All eight defaults accepted: equal end stored as NULL; start changed with end absent drops the end; no length cap beyond the period/today; Apply wording unchanged, a range counted once; tooltip tie-break earliest start then latest end; newPlaces.ts unchanged (it reads no place date, so ITEM req 5's "New uses start" is satisfied vacuously); flights do not split a ranged Route stop; range label may wrap on phone.

## G0 — PASS
2027-01-01. Spec status DRAFT → FROZEN.

## G1 — contract-guardian (Sonnet)
Done 2027-01-01 (no shell; orchestrator ran the checks). Files: new `migrations/1796000000000_trip_place_visited_until.sql`, `db/schema.sql`, `packages/contracts/{trips,travelCities,travel}.ts`. Rationale in CONTRACT.md. Class: widening Up (Down lossy, backup in header); contracts additive. No behaviour deviation; signature `tripPlaceRangeProblem(period, start|null, end|null|undefined, today)`.

## G1 — checks (orchestrator, 2027-01-01 [TOOL])
- Block A (bash): `0`, `2|1|0`, `date|YES|none`, `0 1 1 1 1 0 0 `, `3`, `0`, `5|4`, `1`, `3` — exactly as expected.
- #14 `1`, `1`, `exit=0`. #15 schema 7, range CHECK in both files.
- tsc apps/web: 0 errors. #2: `0`.
- Freeze digest: G1.sha256.

## G1 — PASS
2027-01-01. Lease closed.

## G2 — implementer report + orchestrator re-run (2027-01-01 [TOOL])
Implementer: #1–#11, #13–#18, #20–#22 green (full suite 232 files / 4939 pass; #10 47; build exit 0); #12 exit 1 on the 54 cookies failures only (H-TR1ae-a); #19 conflict (SQL `$1` placeholders, 208 on HEAD too). Evidence in EVIDENCE.md (T6 hashes at `03adb59`).
Orchestrator re-ran: G1.sha256 all OK; tsc exit 0; #4+#7 201 pass; fresh DB, integration trips folder 15 files / 419 pass; amended #19 → `0`.

## G2 — A2 (orchestrator)
1. Ratified: `visitedUntil: null` added to `toEqual` lines in unnamed integration tests (trips antarctica/cityList/territories/travelCities/travelItems, travel travelRetire/travelPage TB-P10), same pattern as TR1u `bd8d36c`.
2. #19 amended to added lines only: `git diff -U0 HEAD | grep '^+' | grep -E '[$][0-9]+[.,][0-9]' | wc -l` → `0`.
3. R9: a period-only Edit that has already blanked a range also sends the list (TR1U-U6 (d) behaviour, same stored result). Accepted.
4. Observed in the probe screenshot (phone-add-form, 390): Add form place chip with a range — the two date inputs overflow the chip's rounded box and the × sits outside it. To be fixed in cycle (passed to G3).

## G2 — PASS (with A2.4 open)
2027-01-01.

## G3 — REVIEW-1 BLOCK (2027-01-01)
31 hypotheses; store, contract, formatter, reads, Route and tooltips held. B1: inline "+ to" (TripPlacesEdit.tsx) unusable where a clicked button takes no focus (Safari, iOS Safari, Firefox macOS): start input blurs with relatedTarget null, editor commits and unmounts. B2 (= A2.4): Add/Edit chip range span (TripItemForm.tsx) does not wrap; end input and × overflow the chip at 390 px; scrollWidth gate cannot catch it. Nits: N1 inline start moved past the stored end → refusal (Add form drops the end), N2 Enter on "+ to" commits, N3 route stop without a range has no `visitedUntil` key (accepted by orchestrator: harmless, keeps TRF-S14 byte-identical).
Returned to implementer (cycle 2): fix B1, B2, N1, N2; bounding-box probe at 390.
Cycle 2 (implementer): B1 keepFocus on "+ to" + deferred activeElement blur check (`onEditorBlur`), draft via ref; B2 chip spans wrap, inputs max-w-full; N1, N2 fixed; editor stacks at every width. Orchestrator re-ran: G1.sha256 OK, tsc exit 0, placeRangeUi/tripItemFormMarkup/inlineEdit 124 pass; 390 screenshot: both range chips inside their borders.

## G3 — REVIEW-2 ACCEPT_WITH_NITS (2027-01-01)
15 hypotheses, B1/B2/N1/N2 fixed, no double save or stale draft, T6 intact. N4 (editor stacks on desktop) accepted; N5 fixed in G4 (field restore counted). H-TR1av-a: real WebKit/iPhone check of B1 owner-side. NITS.md.

## G4 — checks (orchestrator, 2027-01-01 [TOOL])
G1.sha256 OK; tsc exit 0; tripItemFormMarkup 6 pass after N5; full suite runs in the pre-commit hook.
Cost: spec-writer ~154k, guardian ~176k, implementer ~870k over two cycles, reviewer ~398k over two cycles (subagent tokens).
