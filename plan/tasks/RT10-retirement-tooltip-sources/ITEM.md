# RT10 — Retirement: chart tooltip shows Balances and Source sections

**Origin:** owner, 2026-12-31: "retirement: in the tooltip over each age on graph show 2 sections: 'balances' (401k and
investment, only >$0) and 'source' (401k, ssa or investment) (show % and amount)". Outside ROADMAP §5. Builds on RT1
`730cd19`, RT2 `f8388fc`, RT5 `47d2faf`, RT8 `d253c70`, RT9 `87031d6`, RT9c `0b3213e` (SSA track, tooltip amounts kept).
No real figures anywhere in the repo (public repo, AGENTS.md): fabricated amounts only.

**Tier: Full** (BUILD.md A8): the Source section needs the drawdown to report per-pool withdrawals and the view to sum
them per year, which is money arithmetic. Stated to the owner 2026-12-31; owner chose "All Full tier" (both sections in
one task) over a split.

**Owner answers (2026-12-31):**
- D1 Tooltip over each chart age has two sections, **Balances** and **Source**.
- D2 Balances: 401k and Other investments at that point, each line shown only when above $0 (no separate Total
  requirement stated; spec decides whether the total stays).
- D3 Source: 401k, SSA and Other investments, each with amount and % share.
- D4 Period: the **12 months starting at that age's point** (the last, partial year uses the months left; spec defines
  the today point and the 'end' point).
- D5 SSA counts only the part that **covers spending** (a benefit above the spend is not saved, RT9), and an
  **Uncovered** line appears for the dropped shortfall during an RT8 gap. Shares are of the year's spend, so they add
  to 100%.

## Proposed defaults (spec states them; owner may correct at G0)
1. Source lines shown only when above $0 (same rule as Balances); a point with no spend in its year (before the
   retirement age, or no spend set) shows no Source section.
2. Amounts are the nominal (inflated) dollars of that year, matching the balances; % rounded to whole numbers and
   adjusted so the shown lines add to 100% (spec picks the rounding rule).
3. With no spend set (RT1 growth only) the tooltip shows Balances only. With one pool only, Balances shows that one line.
4. Projection exposes per-month draws (payK, payO, SSA-covered, uncovered) without changing any existing output:
   every RT1–RT9 number stays byte-identical.

## Required behaviour
- Pure projection (`apps/web/lib/domain/retirementProjection.ts`) reports per-month withdrawals; view
  (`apps/web/lib/retirementView.ts`) sums them per point; chart tooltip (`components/charts/RetirementProjectionChart.tsx`)
  draws the two sections. No contract or migration expected.
- Hand-checked worked examples: before retirement, other-only phase, 401k phase, SSA covering part / all of the spend,
  an uncovered gap year, a partial last year, rounding of shares.
- Tooltip readable at 390 px (no clipping off-screen).

## Out of scope
Taxes, required minimum distributions, changing the withdrawal order, the SSA track under the chart.
