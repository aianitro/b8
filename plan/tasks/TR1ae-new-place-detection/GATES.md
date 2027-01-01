
# TR1ae gates

**Tier: Light** (A8), 2026-12-31. Four-part test: no contract surface (the inputs `periodStart`, `tab`, `memberIds`, `places`, `cities` already exist on `TripSummary`), no migration, no outbound surface, no money arithmetic. Not tweak lane: changes what the /travel list and /travel/[id] loaders compute. G3 advisory. Stated to the owner in the first reply. If a contract type must change, stop: the tier becomes Full.

| Gate | Result | Notes |
|---|---|---|
| G0 | ✅ 2026-12-31 | Orchestrator: T1–T6 measured ok (tsc 6.0.3, eslint 10.12.0, vitest 5.0.3; no dataless files; no `* 2.*` copies in apps/web; psql 1; integration glob 1; Chrome + ports free). T7: `apps/web/.next/dev` exists, implementer removes it before probe/build. Open-question defaults 1–8 accepted as stated (consistent with owner D1–D3). |
| G2 | ✅ 2026-12-31 (orchestrator re-run below) | All 16 acceptance commands run on the final tree, verbatim output in EVIDENCE.md. #1 tsc `exit=0`. #2 eslint on the 12 files `exit=0`, 0 errors, 0 warnings. #3 `Test Files 2 passed (2)`, `Tests 75 passed (75)` (newPlaces.test.ts 50, newPlacesUi.test.ts 25; NP-U1..U12, NP-W1..W9 all in titles). #4 `Test Files 40 passed (40)`, `Tests 895 passed (895)`, `exit=0`. #5 `Test Files 212 passed (212)`, `Tests 4387 passed (4387)`, `exit=0` (baseline 210/4312, plus 2 files and 75 tests; no timeout rerun needed). #6 migrations `exit=0`, table count `3`. #7 `Tests 14 passed (14)`, `exit=0`, NP-P1..P6 in titles. #8 `Test Files 2 failed \| 14 passed (16)`, `Tests 54 failed \| 324 passed (378)`: the 54 failing names are exactly the T8(b) baseline set (diff empty). #9 nothing printed, `grep-exit=1`. #10 `0` / `0`. #11 `0`, `skip-exit=0`; new files grep `grep-exit=1`. #12 `first-exit=0`, `grep-exit=1`. #13 nothing, `grep-exit=1`; ZQNP in every new test file and the probe. #14 `PROBE OK 83 checks`, `exit=0`, `docs/` clean. #15 build `exit=0`, `/travel` and `/travel/[id]` listed. #16 `exit=1`, final line `H27 FAIL /travel/3 as the recipient lacks ZQ1BPLAIN in Suggested`, identical to the T8(c) baseline (H-TR1w-a); every H26 line PASS. Mutations M1–M14 (M8 in two places): all 15 killed. |
| G4 | ✅ 2026-12-31 | See Orchestrator section; commit awaits owner go-ahead. |

## Existing tests changed (implementer, G2)
None permitted (SPEC Non-goals, acceptance #11). Any existing assertion that breaks is an escalation to the orchestrator.

None changed (#11 prints `0`). No existing assertion broke.

## Holds found at G2 (implementer)
- **H-TR1ae-a (proposed, pre-existing):** `app/api/v1/travel/travelPage.test.ts` and `travelYear.test.ts` fail 54 tests on HEAD `17b266d` before any TR1ae edit, all with `` `cookies` was called outside a request scope `` from `app/travel/page.tsx:84`: the page reads `cookies()` since TR1x `964fa24` / TR1ab `108f020`, and those suites render it without stubbing `next/headers`. It hides the older holds H-PL4-a and H-TR1u-a. Not fixed here (no existing test may be edited). TR1ae's own integration file stubs `next/headers`.

## New files
`apps/web/lib/travel/newPlaces.ts`, `apps/web/lib/travel/newPlaces.test.ts`, `apps/web/lib/travel/newPlacesUi.test.ts`, `apps/web/app/api/v1/travel/travelNewPlaces.test.ts`, `plan/tasks/TR1ae-new-place-detection/probe.mjs`, EVIDENCE.md.

**Cost:** spec-writer: see the orchestrator's token line.


## Orchestrator (2026-12-31)
- G2 ✅: reran #3 (75/75 green), checked the tree (only allowlisted paths, no `* 2.*` copies), viewed both probe screenshots (phone list summary, desktop item-page marks). #8/#16 equal to their pre-edit red baselines (H-TR1ae-a, H-TR1w-a), not this task's.
- G3 skipped (Light, advisory).
- G4 ✅: ready to commit; awaiting the owner's go-ahead to commit and push. Open nit N1: on desktop "New state" wraps beside a long city label (no overflow).
- New hold H-TR1ae-a: 54 integration tests in travelPage.test.ts / travelYear.test.ts fail on HEAD `17b266d` with "`cookies` was called outside a request scope" since TR1x `964fa24` / TR1ab `108f020` (suites do not stub `next/headers`); masks H-PL4-a and H-TR1u-a.
