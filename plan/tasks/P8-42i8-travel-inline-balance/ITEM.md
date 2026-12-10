# P8-42i8 — Nights & miles: inline balance edit

**Origin:** owner, 2026-12-10, on the live /travel (`f7b6b47`): "allow inline balance edit". Follow-up to P8-42i–42i7.

## Decisions (orchestrator defaults)
- **D1** The Balance cell is a button (desktop and phone line 1). Clicking it swaps the text for a small numeric input in
  place (same row height, right-aligned, mono), prefilled with the current balance as plain digits (no group
  separators; a `usd` balance keeps its two decimals), selected, focused. A membership with no reading opens empty.
- **D2** Enter saves: it POSTs a new reading to the existing observations route exactly as `LoyaltyBalanceEditor`
  does (`source: 'typed'`, the text as typed, `unit` = the membership's current unit or the program default, `asOf` =
  the device day via `localIsoDate()`), then `router.refresh()`. Escape or blur cancels without a request. An unchanged
  value or an empty value saves nothing. While saving the input is disabled; a refusal shows the server's message
  inline under the row (amber-700/red per tokens) and keeps the input open.
- **D3** The opened row keeps `Enter a new balance` (unit and as-of date for a back-dated reading); nothing else moves.
- **D4** A11y: the cell button is named `Edit balance: <balance text>` (or `Enter a balance` when none); the input is
  labelled `New balance for <program> · <member>`; `inputMode="decimal"` on phones.
- No client-side number rule: the server validates (fractions, negatives) as today.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass · 4 integration `0 477 0` (known flakes aside) · 6 gift-surface script
`node --check`, live if possible · 7 build · `#10` four OK lines and `#8` `done` (P8-42i blocks).
5 Unit: the Balance cell renders a button with the names above; the null-balance branch keeps the literal
`m.balance === null ? <span …>—</span>` shape (`lib/loyalty.test.ts:517`); the inline editor's save handler, called with
a fake `send`, POSTs the exact body above for a typed value, sends nothing for empty, unchanged or Escape, and reports a
refusal message. Mutations: save on blur; separators sent to the server; unit taken from the program default when the
membership has a unit; request sent for an unchanged value.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: click a balance, type a new number, Enter → the row shows
the new balance and `today` after refresh (and the DB holds a typed observation); Escape restores the old text with no
request (network log); a refused value (e.g. a fraction of miles) shows the message inline; row height unchanged while
editing; no horizontal scroll at 390; no hydration warning; screenshots of the open editor at both widths.
9 Scope: `LoyaltyMembershipLine.tsx`, a new `components/LoyaltyInlineBalance.tsx`, `lib/loyaltyBalancesUi.test.ts`
(or a new `lib/loyaltyInlineBalance.test.ts` — say which; a new test file changes the unit counts, state them), `plan/`.

## Constraints
No contract, migration, route or loader change; observations stay append-only; `/travel` stays `numeric-only`; no
`new Date(`/`Date.now(` in components (`localIsoDate()` only); fabricated data.
