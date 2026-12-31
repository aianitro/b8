# RT3 — Retirement: link any investment account, not only retirement subtypes

**Origin:** owner, 2026-12-30: "retirement: allow to add brokerage accounts not only 401k". Outside ROADMAP §5.
Builds on RT1 (`730cd19`) and RT2 (`f8388fc`, committed locally, not pushed). No real figures anywhere in the repo.

**Tier: Full** (BUILD.md A8): the linkable-account rule lives in `packages/contracts/retirement.ts`
(`RETIREMENT_SUBTYPES` / `isRetirementSubtype`, RT1 owner decision A0-1). No migration expected (the database does not
check subtypes). Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 SUPERSEDES RT1 A0-1: ANY account of type `investment` that is not a liability may be offered and linked,
  whatever its subtype (brokerage, stock plan, 401k, IRA, no subtype, any future subtype).
- D2 No label: a linked brokerage is shown and summed exactly like the 401k; no taxable/tax-advantaged marking.

## Required behaviour
1. Picker (GET) offers every non-liability `investment` account; PUT accepts any of them and still refuses a
   non-investment or liability account with the existing error behaviour.
2. The subtype list has one home today (the contract). Spec decides whether to delete `RETIREMENT_SUBTYPES` /
   `isRetirementSubtype` or keep them unused; dead exports should go unless something else imports them.
3. Copy on /retirement and its dialog that says "401k" or "retirement accounts" only, where it describes what can be
   linked, is updated to "investment accounts" (spec lists each string).
4. Projection math, stored settings, routes' shapes: unchanged.
5. Privacy: fabricated figures only.

## Out of scope
Taxes, per-account labels, contributions, any change to the projection.
