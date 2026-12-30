# RT2-retirement-drawdown — gate log

## Tier — Full (BUILD.md A8)
Stored settings (contract + migration) and money arithmetic (drawdown). Stated to the owner 2026-12-30.
Owner decisions D1–D4 in ITEM.md.

## G0 — A0 (owner answers 2026-12-30)
- A0-1 OVERRIDES Q1 (owner: "Accept it"). A spend of 0 is ACCEPTED and STORED as 0, never coerced to null. Null
  (blank) still means "no drawdown", RT1 view (D4). 0 means a drawdown with nothing withdrawn: the same model with
  `W(t) = 0`, so the chart runs to age 100 (or to `T = F` when start is 0, by the unchanged rule). With a positive
  start the result is "Lasts past 100". Amended: DB CHECK `annual_spend_cents IS NULL OR annual_spend_cents BETWEEN 0 AND
  1000000000` (CONTRACT.md DB #1); contract `annualSpendCents` min 0 (CONTRACT.md module, Null semantics: "0 is a
  real zero-spend drawdown"); SPEC Conventions "Spend 0 vs null" and Sign/units read 0..1,000,000,000; RT2-C2, RT2-I4
  and negative control #16 drop 0 from the refused list and add a POSITIVE case: PUT spend 0 → 200, GET returns 0
  (not null), view shows the fourth headline "Lasts past 100" for a positive start; `dollarsToCents`: "0" and "0.00"
  → 0 cents (remove both from RT2-C7's refused list; "" stays refused at the helper, the FORM maps a blank field to
  null). New domain case RT2-P17: spend 0, start positive, growth 0 → no depletion, `E = C`, last point age 100,
  value = start; spend 0 result differs from spend null (null gives RT1's 19 points and no "lasts" fact).
- A0-2 Q6 default accepted: digits and one optional dot only; "$" and commas refused with the format sentence.
- A0-3 OVERRIDES Q7 (owner: "Whole years"). The depletion INSTANT `T` stays whole months (the chart's end point,
  the "Runs out" marker x = `(ageMonths+T)/12`, and the calendar-month sub-line are unchanged). Only the displayed
  AGE is whole years: `N = floor((ageMonths + T) / 12)`, text exactly `Lasts until age N` (no "years"/"months").
  Every display string in the spec is amended accordingly: E1 → `Lasts until age 62` (sub "June 2029"); E2 →
  `Lasts until age 100` / `Lasts past 100`; E3 → `Lasts until age 60`; E4 → `Lasts until age 61`; E7 → `Lasts until
  age 69`; E8 → `Lasts until age 60`; U2, U3 likewise. Add a NEGATIVE to RT2-U2: the text contains neither "years"
  nor "months", and E1 does not read "Lasts until age 63" (floor, not round).
- A0-4 Q2–Q5, Q8–Q10 defaults accepted (replace on omission; withdraw at start of month; retirement passed → spend
  today; "At 65" after depletion is 0 with a "runs out" sub; inflation field always visible prefilled 3; maxima as
  stated; one growth rate).
- Orchestrator: E4/E5/E6/E7 rechecked with an independent node iteration: E4 T=13 B(12)=38970, E5 T=13 B(12)=85350,
  E6 T=12 (B(12) rounds to -0: the implementation must clamp/normalise so the reported value is +0), E7 T=30. Match.

## G0 — PASS 2026-12-30 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Toolchain: T1 `1`; T2
`1795100000000_retirement_projection.sql`; T3 `exit=0` → `1795000000000_trip_territories`; T4 four `:0`; T5 at G1;
T6 no network. No dataless files in the touched dirs. A0 above amends the spec. Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: migration
`1795200000000_retirement_drawdown.sql` (two ADD COLUMN, named CHECKs, inflation_bp DEFAULT 300 kept), `db/schema.sql`,
`packages/contracts/retirement.ts` (+ RETIREMENT_MAX_ANNUAL_SPEND_CENTS, RETIREMENT_MAX_INFLATION_BP,
RETIREMENT_INFLATION_DEFAULT_BP, dollarsToCents, centsToDollarsText) + test RT2-C1..C8. Class: additive. Digests in G1.sha256.
Checks: #6 `up=0 down1=0` → `1795100000000_retirement_projection`, `INSERT 0 1`, `up2=0`, `t|300`, `2`; #7 as amended by
A0-1 (-1, 1000000001 → `1` each; 0, 1, max, null → `UPDATE 1`); #8 `1 1`, `UPDATE 1`×3, `1`; #9 `schema=0 diff=0`;
#10 `down=0 0 up3=0 2`; #11 `true 0`; #15 `1`; #19 on the four files: 3 hits, all pre-existing SQL `$1` / `$0` comments in
db/schema.sql (3 at HEAD too) — not this task's; acceptance #19 over the full change set must account for them. Contract
tests 91 passed. T5: RT1 integration 8 fail / 6 pass, all on the response schema now requiring the two new settings
fields (route not yet updated) — expected, implementer's work.
Deviations accepted: inflation_bp default kept after backfill (schema.sql parity); RT2-C7 builds '$'+'5'; C8 list holds
one duplicate value (count asserted). Lease closed.

## G2 — A1 (orchestrator)
- A1-1 acceptance #19 as written greps every SQL bind placeholder (`$1`…) in a modified file, so it cannot print 0 for a
  task that edits a store. Amended expectation: every hit is a SQL placeholder or a pre-existing comment, none a currency
  figure. Observed 8 hits: db/schema.sql:139/451/919 (pre-existing comments), retirement.test.ts:63/69 (pre-existing
  INSERT placeholders), retirementStore.ts:195/206/224 (placeholders; 206 is RT1's VALUES now running to `$7`). PASS.

## G2 — PASS 2026-12-30 (orchestrator)
Implementer (fresh dispatch) report + orchestrator re-runs. Re-run by orchestrator: G1.sha256 4× OK; tsc `exit=0`; unit
#3 `189 passed` (before 134); integration #12 `25 passed` (before 14, 8 failing); #19 per A1-1. From the implementer:
#1–#11, #14–#18, #20 as specified (#7 first value `0` = spend 0 accepted per A0-1); #21 build `exit=0`; #22 full unit
`203 files / 3509 passed`; #13 full integration `10 failed | 907 passed`: 7 = H-PL4-a (`travelYear.test.ts`, known), 3 =
`rekey-plaid-ids.test.ts` RK-13..15 hook timeouts under load, file alone `22 passed`. Pure-function printouts E1–E8 match
the hand figures (E1 T=30; E3 T=14 B(12)=224000 B(13)=112000; E4 T=13 B(12)=38970; E5 T=13 B(12)=85350; E6 T=12; E7
T=30 five points; E2 48000000 until 100 / 48000001 past 100). RT2-P12 reference = plain monthly double loop, ±1 cent.
Screenshots (scratch DB `b8_rt2_shots`, demo seed + fabricated 401k, `next start`, headless, sips -Z 900): blank / runs
out / past 100 at 1440 and 390. Probe: scrollWidth = clientWidth in all six; refs 2 (blank, past 100) / 3 (runs out);
null spend shows no fourth card, no spend line; "Lasts until age 68" with month sub; "Lasts past 100" with "Still above
zero at age 100"; the "only today's value" notice absent; all 10 form fields 16px under pointer: coarse; spend field and
hint present in the dialog. Visual nits for G3/NITS: at 390 px "Runs out" label sits across the 65 marker line when
depletion is near 65; four headline cards stack one per row on phone (tall); RetirementSettingsForm 176 lines.

## G3 — ACCEPT_WITH_NITS 2026-12-30 (adversarial-reviewer REVIEW-1, fresh dispatch)
26 hypotheses, 24 refuted (math order, inflation from today, no per-month rounding, T on rounded value, -0, cap at 100
both sides, age ≥ 100, retirement passed, start 0 vs null, spend 0 vs null, RT1 parity, omission, atomicity, overflow,
no self-computed expectations). Nits N1–N7 in NITS.md. Inconclusive items run by the orchestrator: I3 acceptance #14
prints `0`; I2 `YAxis domain={[0,'auto']}` new but equal to recharts' number-axis default (blank-spend screenshot
matches RT1 layout); I1 null branch keeps the 3-column grid and RT1 footnote (G2 screenshot + RT2-U4).

## G3 — A2 (orchestrator, in-cycle nit fixes)
N1 form error copy without a figure; N5 domain inflation default → RETIREMENT_INFLATION_DEFAULT_BP; N6 empty-state copy
and spend hint. Re-run: tsc `exit=0`; unit `189 passed`; integration retirement `25 passed`; eslint on the 3 files `0`.

## G4 — PASS 2026-12-30 (orchestrator)
G1.sha256 4× OK; build `exit=0` (/retirement, /api/v1/retirement listed); full unit suite runs in the pre-commit hook.
Cost: spec-writer ~160k, guardian ~92k, implementer ~193k, reviewer ~148k subagent tokens.
