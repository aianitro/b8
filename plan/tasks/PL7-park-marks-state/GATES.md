# PL7-park-marks-state — gate log

## Tier — Full (BUILD.md A8)
Changes the contract derivation (`deriveTravelMap`) and chip state counts; no migration. Stated to the owner 2027-01-01. Owner D1–D2, orchestrator D3 in ITEM.md.

## G0 — checks (orchestrator, 2027-01-01 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only); saved by the orchestrator with A0 edits below.
- T1 `exit=0` (travel.test.ts 94 pass). T2 `exit=0`. T3 `1`.
- Catalog codes named in the spec checked: romo CO, grsa CO, zion UT, yell WY/MT/ID, grsm TN/NC, deva CA/NV, npsa AS, viis VI.
- Only dataless/iCloud copies present: ignored `packages/contracts/loyalty 2.ts`, `loyalty.test 2.ts` (pre-existing).

## G0 — A0 (orchestrator)
1. Q1–Q4 defaults accepted.
2. T4: the guardian edits travel.ts before the implementer, so the PL7-B1 pin is taken from `git show HEAD:packages/contracts/travel.ts` (scratch copy), never from the new code.
3. #6 allows `plan/QUEUE.md` and the new `apps/web/lib/travel/parkStateMap.test.ts` (PL7-C14); #2, #5, #10 include that file.

## G0 — PASS
2027-01-01. Spec status FROZEN.

## G1 — contract-guardian (Sonnet)
Done 2027-01-01. Only `packages/contracts/travel.ts` (parkOnlyState helper, per-item park → state support, factLabel state branch, PARKS header) + CONTRACT.md. Class: behavioural, no schema/type change.

## G1 — checks (orchestrator, 2027-01-01 [TOOL])
- tsc apps/web `exit=0`. `grep -c "PARKS (PL7"` → `1`. Diff touches travel.ts only.
- #3 contract suites: 734 pass, 1 fail = `TV1-C5 parks count under parks` (the spec's one listed existing change; implementer).
- Freeze digest: G1.sha256.

## G1 — PASS
2027-01-01. Lease closed.

## G2 — implementer report + orchestrator re-run (2027-01-01 [TOOL])
Implementer: #1–#10 green (#2 40 tests, #3 735, #4 1395, #5 27, #6 0, #7 0, #8 1, #9 50 + 0, #10 exit 0). B1 pin sha256 from HEAD `70f09fc` via a throwaway scratch worktree (removed), equal to the working tree (`cmp`). One existing assertion edited (TV1-C5 states 0→1). Full suite 1 fail / 5265: TR1AW-C6 guard (below).
Orchestrator: G1.sha256 OK; new tests + travel.test.ts 134 pass; tripMode.test.ts 81 pass after A2.

## G2 — A2 (orchestrator)
1. `packages/contracts/tripMode.test.ts` TR1AW-C6 required `travel.ts` byte-identical to HEAD (a TR1aw-time guard). PL7 changes travel.ts on purpose, so travel.ts is dropped from that list (fares.ts, tripFlights.ts kept). #6 gains this one path.

## G2 — PASS
2027-01-01.

## G3 — adversarial-reviewer (2027-01-01)
ACCEPT_WITH_NITS. 18 hypotheses, 17 refuted. N1 (confirmed): integration `app/api/v1/travel/travelMap.test.ts` TV1-M3 and TV1-M7 pin park items whose single state now yields a fact (zion/arch UT, acad ME). N2: B1 guard in travelParkStates.test.ts hardcodes AS/VI rather than asking the catalog (harmless today).

## G3 — A3 (orchestrator)
1. N1 fixed per Q4: TV1-M3 facts gain `UT:visited`, `UT:planned`, counts states 0→1; TV1-M7 gains `a:state:ME:planned`, `c:state:ME:planned`. #6 gains this path. Fresh `b8_pl7_throwaway` (all migrations): travelMap.test.ts passes; travel+trips integration 54 fail / 608 pass, all 54 in travelPage/travelYear = known hold H-TR1ae-a (`cookies()` outside request scope), none new.
2. N2 left open (NITS.md).

## G4 — whole repo (orchestrator, 2027-01-01 [TOOL])
- `npm test` (hook suite): 241 files, 5265 tests pass.
- `next build` exit 0. eslint on the edited tests exit 0. G1.sha256 OK. No new iCloud `* 2.ts` copies.
- Screenshot/probe skipped: no UI code changed; map consumers covered by PL7-C14.
- Cost: spec-writer, guardian (Sonnet), implementer, reviewer (one rate-limit resume), one agent each.

## G4 — PASS
2027-01-01.
