# TR1c — Trips: a trip's own budget amount, typed when creating it

**Origin:** owner, 2026-12-15: "allow to add budget amount right while creating … specify trip amount
while creating, not only name and to/from." Builds on TR1a `593e64e` and TR1b `caa453f`. Outside §5.

**Tier: Full** (BUILD.md A8). New column + migration, contract change to trip request/response
schemas, money arithmetic (roll-up and differences). G1 and G3 blocking.

## Owner decision (2026-12-15) — SUPERSEDES TR1a D4's "no separately typed trip budget"
- **F1** A trip has an optional **Budget** amount, entered on the create form beside name and dates,
  and editable or clearable later (trip header Edit). Blank = no budget (NULL, never zero).
- **F2** Planned items stay as they are (kind, label, estimate). The trip shows **Budget** (when set),
  **Planned** (sum of item estimates, as today) and **Actual**; the headline difference is
  Budget − Actual when a budget is set, else Planned − Actual (today's). The spec fixes exact labels
  and whether Budget − Planned ("not yet itemised") is shown.
- **F3** Year roll-up (TR1a S5/S6): a trip contributes its Budget when set, else the sum of its item
  estimates (today's). Start-year rule unchanged. The spec states it per trip, exactly.
- **F4** `/trips` list cards show the trip's Budget when set (labelled), else Planned as today.

## Constraints
- Budget text rules = TR1a S14 estimate rules (two-decimal text, non-negative, zero allowed and
  distinct from blank, no exponent/comma/3 decimals, JSON number refused). Responses two-decimal text
  or null. Exact decimal arithmetic, no floats; null never rendered as zero dollars.
- TR1a negative control 22 / C4 ("a trip-level typed budget field is refused") is superseded by F1;
  the spec says which TR1a/TR1b tests change and why — no other TR1a/TR1b assertion may be deleted.
- Gift masking unaffected (budget is not ledger data) but every existing gift probe stays green
  (`OK H1-H27`).
- New field `text-base sm:text-sm`; no sideways scroll at 390 px; create form still works on phone.
- No money figures in tracked files; fabricated data.
- Non-goals: per-item budgets beyond today's estimates, currency, budget history, alerts on overrun,
  changing the Budget page or category budgets, TR1a/TR1b nits.
