# TR1u-place-visit-date — gate log

## Tier — Full (BUILD.md A8)
New nullable column on trip_places (migration) and an additive travel contract field. Stated to the owner
2026-12-30. Owner decisions D1 (exact day), D2 (inside the item period when set; undated: not in the future),
D3 (trip page Places list, map tooltips, travel form) in ITEM.md.

- Spec draft 1 persisted. Owner answers to open questions (2026-12-30): Q1 period edit CLEARS out-of-range place dates
  (overrides the draft's refuse); Q6 day-first "14 Mar 2026"; Q7 earliest supporting date; Q9 one list by date;
  remaining defaults accepted (Q2–Q5, Q8, Q10–Q12; Q3 boundary-day gap accepted). Returned to spec-writer for revision.
- Spec draft 2 (revised per answers) persisted.

## G0 — PASS 2026-12-30 (orchestrator)
Measured at HEAD `b87a73c`: T1 `1`; T2 `exit=0`; T3 `exit=0` (travelCities.test.ts 23 passed); T4 `0` / `3`;
T5 `1795300000000_retirement_ssa_benefits.sql`; #17 baseline `2`. T6 by the implementer before any other edit.
- A0a (owner 2026-12-30): Q1 clear out-of-range dates on a period edit; Q6 "14 Mar 2026"; Q7 earliest supporting
  date; Q9 one list; other defaults accepted. New Q (form blanks out-of-range dates on a period change, no notice):
  default taken, owner may revisit.
Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: migration
`1795400000000_trip_place_visited_on.sql` (new, widening), `db/schema.sql` (additive), `trips.ts` (visitedOn on place
request/response, `tripPlaceDateProblem`, `tripPlaceDateLabel`, same-body check), `travelCities.ts` (visitedOn on both
city request forms + response, `PlaceVisitedOnSchema` via `parsePlanDate` to avoid an import cycle), `travel.ts`
(deriveTravelMap label per R8; now a runtime import of ./trips), new `tripPlaceDates.test.ts`. No existing test edited.
Checks: #2 `0`; #4 exit 0, 152 passed; #5 exit 0, 4 files / 454 passed; #6 `9`; #14 `5`, migration `2`, schema `1`;
web tsc exit 0; eslint on the four contract files clean. Block A (run under bash) printed exactly
`0`,`1|0`,`date|YES|none`,`0 1 1 0 `,`2`,`0`,`3`,`1`.
- A1: Block A must run under bash (zsh does not word-split `$P`). Run it as a bash script.
- Guardian notes for the implementer: two day validators (schema `parsePlanDate`, function `tripUnitProblem('day')`)
  agree on every shared row; `tripPlaceDateProblem` returns a problem string for an invalid period (store passes a
  validated one); create undated + future date passes the contract and the store must refuse (R4b).
Digests of the frozen files in `G1.sha256` (check at G2/G4). Lease closed. Frozen.

## G2 — PASS 2026-12-30 (orchestrator, with A2)
implementer (fresh dispatch). T6 baseline at `b87a73c`: U1 fixture SHA-256 `28a675ff…5e7f` (EVIDENCE.md). All #1–#22 in
EVIDENCE.md verbatim. Orchestrator re-ran: G1 digests 6/6 OK; #7 34 passed; #8 147 passed; #10 placeDates.test.ts +
three edited integration files 151 passed, 2 failed = TB-P3 only; #13 `1`,`1`,`exit=0`; #16 (+ domain/trips.ts) exit 0;
A2-#19 `0`.
- A2-tests: accepted. R3 adds `visitedOn` to every item response place/city, so six integration files not listed in
  "Existing tests that change" gain `visitedOn: null` in expected literals only (travelPage, travelRetire,
  antarctica, territories, travelCities, travelItems under app/api/v1).
- A2-#19: #19 cannot pass as written (SQL placeholders `$1`, already 156 at HEAD incl. frozen schema). Replaced by:
  `git diff -U0 HEAD | grep -E '^\+[^+]' | grep -E '[$][0-9]' | sed -E 's/[$][0-9]+(::|[ )]|\]|, |$)/PLACEHOLDER\1/g' | grep -cE '[$][0-9]'` → `0`.
- A2-#11: new pre-existing hold H-TR1u-a: integration `travelPage.test.ts` TB-P3 (2 tests, "went item with a future
  period on Past", "moves the item to Past ... after the Yes body") fail on HEAD code too (orchestrator stash check:
  2 failed). Likely since TR1s `136d551`. Not this task's to fix.
- Noted for G3: TripItemForm chips `rounded-full` → `rounded-2xl` (wrapping chip on phone).

## G3 — BLOCK 2026-12-30 (cycle 1)
REVIEW.md: B1 (form blanks in-range dates for good on a half-finished period edit). N2, N3 nits. Returned to the
implementer (cycle 2). N3 accepted as A3 (chip radius needed for a wrapped chip on phone).
- Cycle 2 (implementer): `dateSource` per entry, shown dates re-derived on every period change; blank `end` is
  incomplete while the month/year To field shows. 7 new U6 cases (placeDateUi 41 tests); probe with the B1 scenario
  exit 0 at desktop and 390 px. Re-runs #1 #3 #7 #8 #10 #12 (3865 passed) #21 green. Orchestrator: digests 6/6 OK,
  placeDateUi + travelPage + travelPageUi 149 passed, web tsc exit 0. N2 won't fix (same DateStyle reliance as pgToday).

## G3 — ACCEPT_WITH_NITS 2026-12-30 (cycle 2, REVIEW-2)
B1 fixed. N4 (Save with a half-typed month/year To clears a shown date) fixed in-cycle by the orchestrator as A4:
TripItemForm `ready` is false while a month/year form shows its To field and To is blank (`endPending`); a day To may
stay blank as before. probe.mjs gains an N4 assertion (Save disabled while the To year reads `202`); probe exit 0 at
1440 and 390 px, B1 DB unchanged after Save. Open: none (N2 won't fix, N3 = A3, N4 fixed).

## G4 — PASS 2026-12-30 (orchestrator)
G1 digests 6/6 OK; web tsc exit 0; `npm run lint` exit 0; unit 205 files / 3865 passed, exit 0; integration (fresh
`b8_tr1u_throwaway`, all migrations) 80 files, 960 passed, 9 failed = 7 `travelYear.test.ts` (H-PL4-a) + 2
`travelPage.test.ts` TB-P3 (H-TR1u-a), both pre-existing; `npm run build` exit 0. Probe exit 0 at 1440 / 390 px.
Ready to commit; push carries migration `1795400000000_trip_place_visited_on`.
