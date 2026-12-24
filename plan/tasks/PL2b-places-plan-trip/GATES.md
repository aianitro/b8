# PL2b-places-plan-trip — gate log

## Tier — Full (BUILD.md A8)
Migration on place_plans (trip_id FK to trips) + contract change in placePlans.ts. No money arithmetic,
no outbound surface. Stated to the owner 2026-12-24. Owner decisions D1–D4 in ITEM.md (recommended
options, all four); supersedes PL2 D4.

## G0 — PASS 2026-12-24 (orchestrator)
SPEC.md from spec-writer (fresh dispatch; no Write tool, persisted verbatim by the orchestrator).
Toolchain: T1 `1`; T4 port 3198 free, gift script `OK H1-H27` exit 0; T5 Chrome present; T6 0 dataless,
`.next/dev` removed; T8, T9 present. T2/T3 at G1. Spec decisions Q1–Q10 accepted as written (notably:
unlinked plan has no `trip` key; one new route `PUT /places/plans/[id]/trip`; no new error code; ended
= periodEnd < CURRENT_DATE as /trips' past tab; no gift masking, one registry row).
- A0a Block S uses `git status --porcelain -uall` (new untracked dir collapsed otherwise).
- A0b #21 already matched the store's header comment (`budget`); implementer rewords it.
- A0c #24's "no trip link" check was vacuous (phrase split over two lines); replaced by an anchored grep.
Frozen.

## G1 — PASS 2026-12-24 (orchestrator)
contract-guardian (Sonnet, fresh dispatch; no returns). Files: migration `1794400000000_place_plan_trip.sql`,
`db/schema.sql`, `packages/contracts/placePlans.ts`, new `packages/contracts/placePlansTrip.test.ts`,
CONTRACT.md. Class additive (nullable FK column ON DELETE SET NULL + partial index). Deviations accepted:
extra pure exports (`planSpan`, `tripPeriodBounds`, `tripHasEnded`, `spansOverlap`) so "ended" has one
definition; `spanDistance` null on overlap; `PlanTripRefSchema.name` capped at 80 (trips CHECK); refusal
sentences stay store constants.
Results on fresh `b8_pl2b_throwaway`: #2 `0`; #4 3 files / 220 tests; web tsc 0; #7 exit 0 (migration
applied); #8 `1`; #9 Block A as specified (`1|0`, `n`, `1`, `1`); #10 Block B as specified; #11 Block C as
specified; #24 `1`/`1`/`13`/`0` (A0c); #23 first part `0`; #27 and #21 (contracts file) `grep-exit=1`;
T2 `1`; T3 PL2 + PL2a integration 2 files / 32 tests green with only the migration applied.
Lease closed. Contracts frozen.

## G2 — PASS 2026-12-24 (orchestrator)
implementer (fresh dispatch, main tree). All 28 acceptance commands in EVIDENCE.md. Orchestrator re-ran
plain: #1 exit 0; #5 5 files / 30 tests; #12 16/16; #14 169 files / 2031 tests (baseline 167 / 1944 + 2
new unit files); #20 Block S (A0a) `grep-exit=1`; #21, #22, #23 `grep-exit=1`; #25 diff read.
- A1 (implementer D1, #25): PL2-UI8's `git diff --quiet ... apps/web/app/trips` guard necessarily fails once
  the spec-required `app/trips/[id]/page.tsx` edit lands. Accepted: that one line gains
  `':(exclude)apps/web/app/trips/[[]id]/page.tsx'`; TripForm and the rest of app/trips stay guarded.
  #25 = the two field totals + this line, no assertion weakened.
- D2–D7 noted (EVIDENCE.md); D6 (trip page loads members via PL1 loadPlaces) and D7 (`writeFailure`
  exported for I15) for G3 to examine.
Screenshots viewed (sips -Z 900 / cropped): /places Planned list with trip links incl. an 80-char trip name
wrapping; /trips/[id] Places section at 1440 and 390, no sideways scroll.

## G3 — ACCEPT_WITH_NITS 2026-12-24 (adversarial-reviewer, fresh dispatch; REVIEW-1.md persisted by orchestrator)
33 hypotheses, 28 refuted. N1 (link route locks plan then trip; a trip DELETE's SET NULL locks trip then
plan → 40P01 → 500 when re-linking a plan to the trip it already holds during that trip's delete) is
fixed in-cycle as A2 (returned to implementer). N2–N6 → NITS.md, open.

## A2 — N1 fixed in-cycle 2026-12-24 (implementer, G3 return 1)
INC-1 reproduced 40P01 on the old order (trip DELETE's SET NULL cascade aborted). `lockTrip` (FOR KEY SHARE)
now runs before the plan's FOR UPDATE in setPlanTrip and replacePlan; refusals and sentences unchanged.
New PL2b-I15b (20 iterations, plan already holding T): failed with deadlock on the old order, 17/17 after;
I15 + I15b 5 consecutive green runs. Details in EVIDENCE.md "G3 return 1".

## G4 — PASS 2026-12-24 (orchestrator)
Whole repo, plain: web tsc 0; eslint (changed files) 0; unit 169 files / 2031 tests; integration (fresh
`b8_pl2b_throwaway`) 68 files / 616 tests; `npm run build` 0 with `ƒ /api/v1/places/plans/[id]/trip`;
gift script `OK H1-H27`. No flakes, no retries. Open nits N2–N6 (NITS.md). Scratch DB dropped.
Cost: spec-writer ~193K, contract-guardian ~116K, implementer ~352K (incl. G3 return), reviewer ~158K
subagent tokens.
