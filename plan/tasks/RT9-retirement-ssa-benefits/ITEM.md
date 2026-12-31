# RT9 — Retirement: SSA benefits tab, Accounts tab, benefit offsets withdrawals

**Origin:** owner, 2026-12-30: "on 'Retirement settings' modal form create 2 tabs below annual spendings: 'Accounts'
(and move list of accounts there) and 'SSA benefits' with fields for each age from 62 to 70 which I fill manually".
Owner then chose "Store + use in projection". Outside ROADMAP §5. Builds on RT1 `730cd19`, RT2 `f8388fc`, RT3 `c5b153a`,
RT4–RT7, RT8 `d253c70` (two-pool withdrawal order). No real figures anywhere in the repo (public repo, AGENTS.md): the
owner's SSA estimate stays out of specs, tests, fixtures and commits; use fabricated amounts.

**Tier: Full** (BUILD.md A8): contract fields + migration + money arithmetic. Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Retirement settings dialog: below Annual spending, two tabs **Accounts** (the existing linked-account list moves
  here, unchanged behaviour) and **SSA benefits**.
- D2 SSA benefits tab: one monthly-benefit field per claim age **62, 63, 64, 65, 66, 67, 68, 69, 70**, typed by hand
  (the owner copies them from SSA's calculator; SSA gives 62/67/70, the owner fills the rest).
- D3 The benefits are used in the projection (not store-only).

## Proposed defaults (spec states them; owner may correct at G0)
1. A **Claim at** age (62–70) is stored with the amounts and picked in the SSA tab; the projection uses the amount for
   that age only. No claim age, or a claim age whose amount is blank → no benefit (RT8 behaviour exactly).
2. Amounts are monthly, in **today's dollars** (as SSA states them), integer cents, each optional (blank = unknown, never 0
   as a stand-in). They grow with the stored inflation rate exactly like the spend (SSA COLA ≈ inflation).
3. From the month the person reaches the claim age, the yearly benefit (12 × monthly) reduces the amount withdrawn:
   withdrawn = max(0, spend − benefit), both inflated the same way. The net withdrawal follows RT8's pool order unchanged.
   A benefit larger than the spend is not reinvested (no surplus saved). With no spend set, the benefit has no effect.
4. The benefit starts at the claim age whether or not the person has retired; before the retirement age nothing is
   withdrawn anyway (unchanged).
5. RT8's uncovered-gap rule applies to the net withdrawal (a gap may shrink or vanish once the benefit starts).
6. "Lasts until" / "Lasts past 100", the chart bands and markers follow the net withdrawal. A **Claims SSA** marker on
   the chart at the claim age (spec decides styling within the existing marker conventions). Headline cards otherwise
   unchanged.
7. PUT replaces the whole form (as RT2): omitted SSA fields are stored null.
8. Taxes on benefits, spousal/survivor benefits, the earnings-test, Medicare deductions: out of scope.

## Required behaviour
- Contract (`packages/contracts/retirement.ts`) and migration via contract-guardian, additive.
- Pure projection (`apps/web/lib/domain/retirementProjection.ts`) takes the benefit as input; spec gives the recursion and
  hand-checked worked examples (claim before / at / after the retirement age, before / after the withdrawal age, benefit ≥
  spend, benefit that closes an RT8 gap, blank amount for the claim age, no spend).
- Dialog tabs accessible (tablist, keyboard), phone-safe (16 px fields under pointer: coarse already global), no sideways
  scroll at 390 px.

## Out of scope
Fetching SSA data, choosing an optimal claim age, per-person benefits, taxes, spousal benefits.
