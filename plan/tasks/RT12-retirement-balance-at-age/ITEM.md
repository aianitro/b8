# RT12 — Retirement: "Balance at N" headline card, N configurable (default 88)

**Origin:** owner, 2026-12-31: "retirement: show one more card 'balance at 88' (age is configurable on settings
screen)". Outside ROADMAP §5. Builds on RT1–RT11 and RT9d `6401216`. No real figures anywhere in the repo (public repo,
AGENTS.md); fabricated amounts only.

**Tier: Full** (BUILD.md A8): a new stored setting means a contract field + migration. Stated to the owner 2026-12-31.

**Owner answers (2026-12-31):**
- D1 The balance is in **nominal** (future) dollars: the same figure the chart shows at that age.
- D2 The age **defaults to 88**, so the card is always shown; editable in the Retirement settings dialog. Proposed
  bounds: from the retirement age up to 100 (the chart's end). If the money runs out before that age, the card shows
  $0 with a "Ran out at N" style sub-line (spec words it).
- D3 Layout: **five cards across on desktop** (lg), two per row below lg (the fifth alone on its row).

## Proposed defaults (spec states them; owner may correct at G0)
1. Stored as a new non-null integer column with default 88 on the retirement settings singleton; contract field
   additive (e.g. `balanceAge`), optional on PUT (omitted → 88, as PUT replaces the whole form, RT2 pattern), required
   in the answer. CHECK 0 < age <= 100 in the DB; the contract refuses an age below the retirement age (issue on the new
   field), mirroring `refuseAgeOrder`.
2. The value is the projected total (401k + other) at the month the person turns N — the same point the chart uses
   (RT11 SSA surplus deposits included). No balance / no linked account → card shows "—" like the other cards.
3. Card label "Balance at N"; card is the fifth headline, after the existing four, same card styling (RT7 sizes).
4. No chart marker. Tooltip, bands, markers otherwise unchanged; single- and two-pool outputs unchanged (projection
   math untouched — only a read of an existing point).
5. Settings dialog: one number field near the age fields, 16 px on coarse pointers (global rule), no sideways scroll
   at 390 px.

## Out of scope
Several ages, a chart marker, today's-dollar view.
