# RT3-retirement-any-investment — gate log

## Tier — Full (BUILD.md A8)
Contract change (linkable-account rule in packages/contracts/retirement.ts). Stated to the owner 2026-12-30.
Owner decisions D1–D2 in ITEM.md.

## G0 — A0 (owner answers 2026-12-30)
- A0-1 OVERRIDES the non-goal "No change to the chart marker label `401k withdrawals` or to the form label `First 401k
  withdrawal at age`" (owner: "Drop '401k'"). New copy:
  - S6 marker label `401k withdrawals` → `Withdrawals` everywhere it lives: `lib/retirementView.ts` (the `label` union type
    and the push at ~189, comment ~183) and `components/charts/RetirementProjectionChart.tsx` (the `markers.find` at ~48,
    the ReferenceLine `value` at ~74, comments ~14 and ~20), and `app/retirement/page.tsx` header comment ~5.
  - S7 form label `First 401k withdrawal at age` → `First withdrawal at age` (`components/RetirementSettingsForm.tsx` ~132).
  - Existing assertions that pin the old marker text (`retirementUi.test.ts` RT1-U1 title + ~67, ~73, ~155, RT2-U6 title +
    ~384, ~448) change their expected text to `Withdrawals` and nothing else; this is the only permitted change to them.
  - Acceptance #5 REPLACED: `grep -rnE "401k withdrawal" apps/web/app apps/web/components apps/web/lib --include='*.ts'
    --include='*.tsx' --exclude='* 2.*'; echo "exit=$?"` → no match lines, then `exit=1`; and `grep -c "label: 'Withdrawals'\|value: 'Withdrawals'" ...`
    is implied by RT3-U3: new unit case `RT3-U3` asserts `retirementView` markers carry `{label: 'Withdrawals'}`, the chart
    source contains `value: 'Withdrawals'`, the form source contains `First withdrawal at age`. Negative control #5 now
    reads: "401k" withdrawal wording left anywhere → acceptance #5 fails. RT3 unit-id minimum in #7 becomes 4.
  - Measured before: `401k withdrawals` occurs 3x in retirementView.ts (spec said 2; superseded by this amendment anyway).
- A0-2 Spec-writer defaults accepted: S1 new refusal wording (same status/code); exact `'investment'` type match; the export
  removal is classified by contract-guardian; #9 tolerates exactly the seven H-PL4-a `travelYear.test.ts` failures;
  `* 2.*` iCloud copies excluded from greps and deleted if they break tsc.

## G0 — PASS 2026-12-30 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Toolchain: T1 `1`; T2
`1795200000000_retirement_drawdown.sql`; T3 created + migrated → `retirement_accounts`; T4 baseline 25 passed, `exit=0`;
T5 three `:0`; T6 `exit=0`; T7 `0`. All five S1–S5 old strings found in the files the spec names. A0 above amends the spec.
Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: `packages/contracts/retirement.ts`
(two exports deleted, header + choice-schema doc rewritten citing RT3 D1; no schema touched), `retirement.test.ts` (RT1-C10
removed, RT3-C1 added). Class: breaking by symbol, no wire change, deprecate-first waived (only consumers edited in-task).
Checks: contracts test `Tests 90 passed (90)`; migrations/schema diff `0`; grep for both names → only
`apps/web/lib/retirementStore.ts` (implementer's) and the RT3-C1 string assertions; tsc fails only on
`retirementStore.ts(64,3) TS2305` (expected until G2). No `* 2.ts` copy of retirement in packages/contracts. Digest in
`G1.sha256`. Lease closed. (Orchestrator fixed a table row order in CONTRACT.md.)

## G2 — A1 (orchestrator, 2026-12-30)
Acceptance #2 conflicts with the frozen RT3-C1 (it asserts the names are absent as string literals). #2 is amended to
pipe through `grep -v "in contract).toBe(false)"` and expects no lines, `exit=1` from the first grep in the pipe
(`${pipestatus[2]}` under zsh reads the filter; measured 1). Ran on the implemented tree: empty.

## G2 — PASS 2026-12-30 (orchestrator)
Implementer (fresh dispatch) EVIDENCE.md. Orchestrator re-ran: G1 digest OK both files; #1 `exit=0`; #2 (A1) empty;
#5 (A0-1) empty `exit=1`; #6 `0`; #7 `Tests 192 passed (192)`; #8+travelPage `2 failed | 80 passed`: the two are
`travelPage.test.ts` TB-P7/TB-P10 (chip count text), caused by `9f5e8a3` (TR1q), diff touches no travel/places file →
new hazard **H-RT3-a**, not this task's. Implementer: #9 `9 failed | 914 passed` = 7 H-PL4-a + 2 H-RT3-a; #10 `exit=0`
(3513); #11 `exit=0` (+ chart file); #12 `exit=0`. Mutation probes (NOT is_liability ×2, subtype IS NOT NULL, ORDER BY)
each caught.

## G3 — ACCEPT_WITH_NITS 2026-12-30
adversarial-reviewer (fresh dispatch), REVIEW.md. 26 hypotheses, 24 refuted, 2 inconclusive closed by the orchestrator:
`git diff -U0 HEAD` of both test files removes only the permitted lines (RT1-I5, RT1-I10, RT2-I6, RT2-I10, header; the
`401k withdrawals` → `Withdrawals` swaps and the RT1-U4 S5 regex). Nits N1–N3 → NITS.md.

## A2 (orchestrator, 2026-12-30)
N1 comment fix in `giftSurfaceRegistry.ts`; N3 new RT3-U1 case pins S2 (`retirementUi.test.ts` 37 passed; reverting S2
→ 1 failed | 36 passed; restored). N2 left open (file frozen by #6).

## G4 — PASS 2026-12-30 (orchestrator)
tsc `exit=0`; eslint on every touched file `exit=0`; `npm run build` `exit=0`; G1 digest OK; full `npm test` in the
pre-commit hook. Cost: four fresh dispatches (spec-writer, contract-guardian on Sonnet, implementer, adversarial-reviewer).
