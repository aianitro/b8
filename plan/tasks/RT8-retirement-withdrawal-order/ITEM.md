# RT8 — Retirement: withdrawal order (other investments first, 401k from the withdrawal age)

**Origin:** owner, 2026-12-30: "retirement: withdrawal of annual amount first begin from investment accounts (since
retirement projected sooner than 65) and then on 65 switch happens to withdraw full annual amount from 401k first and
once it's gone back from investment". Outside ROADMAP §5. Builds on RT1 `730cd19`, RT2 `f8388fc`, RT3 `c5b153a`,
RT4 `1384412` (spend card), RT5 `47d2faf` (401k / other bands, proportional), RT6, RT7. No real figures anywhere in
the repo (public repo, AGENTS.md).

**Tier: Full** (BUILD.md A8): money arithmetic (a two-pool drawdown replaces the proportional one). No contract or
migration expected. Stated to the owner 2026-12-30; owner chose Full.

**Owner answers (2026-12-30):**
- D1 Two pools: **401k** = linked accounts whose subtype is a 401k (`isFourOhOneK` in `lib/retirementView.ts`, RT5);
  **other investments** = every other linked account. Both grow at the one stored rate (unchanged).
- D2 From the retirement age until the stored **withdrawal age** (default 65; "65" in the request = this setting, not a
  hard-coded 65), the whole spend comes from other investments only; the 401k is not touched and keeps growing.
- D3 From the withdrawal age, the whole spend comes from the 401k; once the 401k is empty, from other investments.
- D4 SHORTFALL (supersedes RT2 D1 "withdrawal age never gates spending" for the 401k pool): if other investments run
  out before the withdrawal age, the 401k is NOT drawn early. Nothing is withdrawn from then until the withdrawal age,
  and the page flags the uncovered stretch. The total line therefore differs from today's proportional model.

## Required behaviour
1. Pure projection (`apps/web/lib/domain/retirementProjection.ts`) takes the two starting sums (401k, other) and runs
   the two-pool drawdown with RT1/RT2's rules kept: monthly steps, withdraw at the start of the month then grow,
   inflation from today, one rounding per reported value, null beyond the safe range. Spec states the recursion and
   hand-checked worked examples (incl. a gap case, a no-gap case, 401k-only, other-only, retirement age = withdrawal
   age, retirement already passed, withdrawal age already passed).
2. Chart bands (RT5) come from the per-pool balances, not from today's share; the top edge is the total.
3. Shortfall is visible: spec decides and states how (e.g. a marker/shaded stretch from the age other investments run
   out to the withdrawal age, and/or a line on the "Lasts" card), and what "Lasts until" means with a gap (proposed:
   the age the TOTAL first reaches zero at or after the withdrawal age; a gap is not depletion). Withdrawals missed in
   the gap are not carried forward.
4. Edge rules the spec must state (defaults proposed, owner may correct at G0): no 401k linked → before the withdrawal
   age other investments pay as now, and their running out is depletion if nothing else remains (no gap flag when the
   401k is empty); no other investments but a 401k, retirement age < withdrawal age → the whole stretch retirement age
   → withdrawal age is a gap (follows from D2/D4); no spend set → growth only, bands = per-pool growth (identical
   shares), RT1 behaviour otherwise.
5. Headline cards, settings, routes, contract and DB unchanged unless the spec shows a need (then escalate: contract).
6. Privacy: fabricated figures only in tests, spec and commits.

## Out of scope
Taxes, early-withdrawal penalties, RMDs, contributions, per-pool growth rates, Roth vs traditional, new settings.
