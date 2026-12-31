# RT11 — Retirement: Social Security counted in full, surplus saved, one SSA figure everywhere

**Origin:** owner, 2026-12-31, after RT10 `f0f672c`: "when SSA benefits kicks into the picture this amount is taken
(fully) first, then 401 and then other investment sources. Amount on source tooltip and on graph for SSA benefit should
be the same". Outside ROADMAP §5. Builds on RT8 `d253c70`, RT9 `87031d6`, RT9c `0b3213e`, RT10 `f0f672c`. RT10 N6
(Source SSA ≠ "a year" sentence) is the trigger. No real figures in the repo (AGENTS.md).

**Tier: Full** (BUILD.md A8): changes projection money arithmetic (surplus deposit) and supersedes RT9's no-deposit
rule. Stated to the owner 2026-12-31.

**Owner answers (2026-12-31):**
- D1 Basis: every SSA figure at a chart age (tooltip Source line, the "Social Security: … a year (… a month)" sentence,
  the SSA track under the chart and its label) uses ONE basis: the benefit summed over the 12 months starting at that
  point (RT10's window), so the Source shares still add to 100.
- D2 Surplus: Source shows the FULL benefit; a benefit larger than the spend has its surplus **added to Other
  investments** each month (supersedes RT9 default 3 "no surplus saved"). Balances and "Lasts until" follow.
- D3 Order unchanged (RT8): SSA first; before the withdrawal age Other pays the rest (401k closed, RT8 gap rule); from
  the withdrawal age 401k then Other.

## Proposed defaults (spec states them; owner may correct at G0)
1. Surplus month = benefit − spend for that month, both inflated the same way, deposited into Other at the START of the
   month (with the withdrawal), then the month's growth applies.
2. Before the retirement age (no spend yet, t < F) a claimed benefit is deposited in full into Other (it is income not
   spent). Spec states whether this applies, since it changes the growth-only phase (RT1 closed form up to F).
3. With no spend set (spend null) the benefit is ignored as today (no drawdown); with spend 0 the whole benefit is
   surplus and saved.
4. The monthly figure in the sentence/track label is the window sum ÷ window months (or the first month's amount):
   spec decides and states it; it must not contradict the yearly figure.
5. Source: Social Security line = full benefit over the window; 401k/Other draws are the net; shares of the Source total.
6. A surplus deposited after Other was empty revives Other; spec states what this does to "Lasts until" (money no longer
   strictly runs out) and to the RT8 gap.
7. RT10's baseline fixture: inputs without an in-force benefit must stay byte-identical; inputs with a benefit change
   only as the spec states. Superseded RT9/RT10 assertions listed one by one.

## Out of scope
Taxes on benefits, COLA different from inflation, changing the withdrawal order, spousal benefits.
