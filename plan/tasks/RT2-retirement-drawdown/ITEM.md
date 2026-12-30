# RT2 — Retirement drawdown: annual spend and how long the money lasts

**Origin:** owner, 2026-12-30: "retirement: add configurable annual spend after retire age + projection on graph for
how long it will last". Outside ROADMAP §5. Builds on RT1 (`730cd19`, ITEM/SPEC in `tasks/RT1-retirement-projection/`).
No real figures anywhere in the repo (public repo, AGENTS.md).

**Tier: Full** (BUILD.md A8): new stored settings (contract + migration on `retirement_settings`) and money
arithmetic (drawdown). Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Spending starts AT THE RETIREMENT AGE (RT1 `retirementAge`). The first-withdrawal age stays as a chart marker
  only; it does not gate spending.
- D2 The annual spend is typed in TODAY's dollars and grows with inflation at a CONFIGURABLE rate (a form field,
  default 3%), both before retirement (to translate today's spend to the retirement-year spend) and during it.
  Store the rate without float drift (basis points, as RT1 `growthBp`).
- D3 With a spend set, the chart runs from today until the balance hits zero, capped at age 100
  (`RETIREMENT_MAX_AGE`). Headline gains "Lasts until age N" (with a marker on the chart where it hits zero), or
  "Lasts past 100" when it never runs out.
- D4 The spend is OPTIONAL. Blank = the page behaves exactly as RT1 today (growth only, chart to the withdrawal age).

## Required behaviour
1. **Settings:** two new fields on the RT1 settings row and the GET/PUT payloads: annual spend (integer cents, today's
   dollars, nullable = no drawdown) and inflation rate (basis points, default 300, bounded like growthBp). Additive
   contract change; forward migration (committed migrations are immutable). Existing row keeps working (spend null).
2. **Projection math** extends the pure function in `apps/web/lib/domain/retirementProjection.ts`, keeping RT1's
   month-granular compounding and one-rounding-per-point rules. Spec decides and states: monthly vs yearly
   withdrawal (monthly preferred, consistent with RT1), inflation step (monthly-equivalent or yearly at
   birthday — state the rule), order of growth vs withdrawal within a period, the exact depletion age
   (age in years+months at which the balance first reaches ≤ 0), and the case where retirement age is already
   passed. Integer cents. Worked examples checked by hand in the spec.
3. **Chart:** the existing RT1 chart extends past the withdrawal age to depletion or 100; markers Retire / first
   withdrawal / runs out; balance never drawn below zero. Follow `uiux-promax` chart conventions.
4. **Headline:** existing figures plus "Lasts until age N" / "Lasts past 100"; the spend line says it is in today's
   dollars and rises with inflation at X%.
5. **Form:** spend + inflation fields in the existing settings editor, `text-base sm:text-sm`; blank spend clears it.
   Phone at 390 px with no sideways scroll.
6. **Privacy:** fabricated figures only in tests, fixtures, comments and commits.

## Out of scope
Taxes, Social Security, contributions, Monte Carlo, variable spend by age, separate spend start age.
