# RT9-retirement-ssa-benefits — gate log

## Tier — Full (BUILD.md A8)
Contract fields + migration + money arithmetic. Stated to the owner 2026-12-30; owner chose "Store + use in projection".
Owner decisions D1–D3 and proposed defaults in ITEM.md.

## G0 — checks 2026-12-30 (orchestrator)
SPEC.md from spec-writer (fresh dispatch), persisted verbatim except the spec-writer's own requested wording fix to
RT9-P10 (unfinished boundary sentence completed as it specified). N0 (RT1/RT2/RT3/RT8 domain+UI ids, acceptance #3
baseline) = `85`.

## G0 — A0 (owner answers 2026-12-30)
- A0-1 Owner accepted all seven open-question defaults: claim age with blank amount saves with a hint, no benefit; 0
  allowed, no effect, no marker; cap 1,000,000 cents per monthly field; gap card ends at the claim age (floored);
  Claims SSA marker drawn with spend 0 and before the retirement age; Annual spending card keeps the typed spend;
  dialog opens on Accounts, one Save.

## G0 — PASS 2026-12-30 (orchestrator). Frozen.

## G1 — PASS 2026-12-30 (orchestrator rerun)
contract-guardian (fresh dispatch, Sonnet, lease opened first) changed exactly `packages/contracts/retirement.ts`,
`migrations/1795300000000_retirement_ssa_benefits.sql` (new), `db/schema.sql`. Class: additive. Orchestrator ran:
#6 `up=0` `down1=0` `1795200000000_retirement_drawdown` `INSERT 0 1` `up2=0` `t|t|300` `10`; #7 `18 1`, `1`, `1`,
`UPDATE 1`×5; #8 `schema=0` `diff=0` `20`; #9 `down=0` `0` `up3=0` `10`; #10 `true` `0`. Contracts tsc: 0 errors in
retirement files (pre-existing node-types errors in travel tests only).
Guardian note for the implementer: `dollarsToCents` caps at the annual-spend bound, so the form needs its own
`<= RETIREMENT_MAX_SSA_MONTHLY_CENTS` check (spec U8). Lease closed.

## G2 — PASS 2026-12-30 (orchestrator rerun, with amendments)
Implementer (fresh dispatch) touched only #14-allowed files; contract surface untouched. Implementer's verbatim log in
EVIDENCE.md. Orchestrator reran: #1 `exit=0`; #3 (under bash) `Tests 347 passed (347)`, `8`/`15`/`12`/`103` (N0 85 + 17
contract ids = 102); #5 `all-present`; #13 `0`; #14 `0`; #18 the nine lines below. From the implementer's log: #2 `exit=0`,
#4 `50`, #6–#10 as G1, #11 `Tests 39 passed (39)` `8` `30`, #12 7 failed = `travelYear.test.ts` only (H-PL4-a, tolerated),
#15 `16`/`6`, #16 `0`/`0`/`1`, #17 `1`/`2`/`5`/`3`+`4`, #19 `0` + `exit=0`, #20 `exit=0`, #21 rerun `Test Files 203 passed
(203)` `Tests 3668 passed (3668)` (first run: 6 source-scan timeouts under load, tolerated). Edited equality lines (#13):
the two RT1-I2 `settings).toEqual(...)` lines in retirement.test.ts gain `...NO_SSA`.
- A1 #11: HEAD has 30 distinct RT1/RT2/RT3 integration ids (RT2-I2 used twice), so `30` meets the intent of "at least 31".
- A2 #18: the nine hits are SQL placeholders (`$1`…, store 234/248/270, route test 78/84/430) and three pre-existing
  comments in db/schema.sql (139/451/919); none is a money figure (as RT2 A1-1).
- A3 RT1-U1 pins three `<ReferenceLine` elements in the chart source and #13 forbids editing it; the implementer drew
  Claims SSA and Runs out from one mapped `<ReferenceLine` (each keeps its own position/label/stroke). Accepted; flagged
  to G3 to judge whether this hollows RT1-U1.
- A4 RT9-P10's "99,999 on 100,000 is below half a cent" is wrong (net is 1 cent); test asserts 0.33 cent not a gap, 1 cent a gap.
- A5 S2/S5/S6/S7 use claim age 61 (outside 62–70) against the pure function only, via a cast in the test helper.

## G2 — visual evidence 2026-12-30 (orchestrator)
Headless probe (scratchpad rt9/probe.mjs, scratch DB `b8_rt9_probe` from seed-demo, demo 401k + brokerage, fabricated
SSA amounts at 62/67/70, claim 67; temporary distDir/allowedDevOrigins patch reverted; DB dropped). Desktop 1440 and phone
390: markers `Uncovered, Retire, Withdrawals, Claims SSA, Runs out`; dialog opens on Accounts; ArrowRight moves focus and
selection to SSA benefits; panel shows Claim at + nine fields with stored values; fields 14 px desktop / 16 px phone
(touch); dialog scrollWidth = clientWidth (510/510, 356/356), page scrollWidth 1440 / 390. Screenshots checked.
Nit for NITS: the "a month, in today's dollars" hint repeats under all nine fields.

## G3 — BLOCK 2026-12-30 (adversarial-reviewer, fresh dispatch) → cycle 2
B1 "Claims SSA" (insideBottomLeft, text runs right) and "Withdrawals" (insideBottomRight, text runs left) share one
baseline and collide when claim < withdrawal age. Orchestrator probe at 390 px (scratchpad rt9/probe2.mjs) CONFIRMED:
claim 62 / withdrawal 65 → Withdrawals x 100–168, Claims SSA x 128–191, both y 630–646; claim 62 / withdrawal 63 →
79–147 vs 136–200. Clip case (claim just before depletion): no Claims SSA marker drawn (lasts before the claim), so
the second scenario did not occur. Nits N1–N6 → NITS.md; N1 and N3 go back with B1.

## G3 — ACCEPT_WITH_NITS 2026-12-30 (cycle 2, orchestrator-verified)
Cycle-2 implementer touched the chart + retirementUi.test.ts only: "Claims SSA" label lifted onto its own row
(`CLAIMS_ROW_DY = -20`, position string unchanged), N1 source assertion, N3 comment corrected. Edited line: one RT9-U9
regex gains `dy: m\.dy`. Orchestrator re-probe at 390 px: claim 62/withdrawal 65 → Withdrawals y 630–646, Claims SSA
y 610–626; claim 62/withdrawal 63 → same rows; screenshot checked, readable. Orchestrator read the chart diff. Implementer
verbatim: #1 `exit=0`, #2 `exit=0`, #3 `Tests 348 passed (348)` `8`/`15`/`12`/`103`, #13 `0`, #14 `0`, #16 `0`/`0`/`1`,
#17 `1`/`2`/`5`/`6`/`3`, #18 `9` (A2), #20 `exit=0` (after removing an iCloud `.next/build/chunks 2` copy), #21
`Test Files 203 passed (203)` `Tests 3669 passed (3669)`. Visual-only delta, so no second reviewer pass. B1 closed.

## G4 — PASS 2026-12-30 (orchestrator)
Scope per #14 `0` (+ plan/). tsc, lint, unit, integration (#12 only H-PL4-a), full suite, build green. Contract additive,
migration `1795300000000_retirement_ssa_benefits` (deploy carries it). No dependency change (#19). No money figure.
Awaiting the owner's go-ahead to commit and push.
