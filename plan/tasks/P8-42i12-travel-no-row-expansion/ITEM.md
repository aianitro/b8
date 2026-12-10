# P8-42i12 — Nights & miles: no expandable section per membership

**Origin:** owner, 2026-12-10, on the live /travel: "remove expandable section for each membership". Asked where the
section's controls should go, the owner chose **"Drop them"**, knowing that tier, member name, member number (edit and
remove), the back-dated balance form, the inactivity rule and the program settings (name, kind, unit, aliases) then
cannot be changed from /travel, and the detail lines (what mail said, why a screenshot is due, an expiry finding's
description/due/last-activity) are no longer shown.

## Decisions
- **D1** Each Balances row has no expand toggle and no hidden section: the chevron column is removed (desktop and phone),
  the action cluster is certificate · card · camera. Rows stay one line on desktop and two on phone.
- **D2** Delete the components that only the section used: `LoyaltyRowExpansion.tsx`, `LoyaltyMembershipDetails.tsx`,
  `LoyaltyInactivityRule.tsx`, `LoyaltyProgramEdit.tsx`, `LoyaltyFromMailLine.tsx`, `LoyaltyBalanceEditor.tsx`.
  `LoyaltyInlineText.tsx` stays (the certificates list uses it). Routes, stores, contracts and the client helpers
  (`lib/loyaltyAlertClient.ts` etc.) stay untouched: the API keeps every capability; only this UI goes.
- **D3** What stays in the row: kind icon + program name, member + masked number + copy, inline balance edit, Updated
  with the amber dot, tier (read-only text), Expires (finding phrase), transfer tag, certificate popup, card popup,
  screenshot button.
- **D4** Pinned tests that assert the removed UI are edited to assert its ABSENCE, or removed when the thing they
  protected no longer exists in the UI. In particular the 42a2 member-number tests (`lib/loyaltyNits.test.ts` U1–U3:
  empty save sends nothing, one null sender behind a confirm) protect an editor that no longer exists: replace them
  with assertions that no component under `components/` or `app/travel/` sends `memberNumber` at all, and keep the
  rule that only `LoyaltyCopyNumber.tsx` names `/member-number` (`lib/loyalty.test.ts`). List every test edited or
  removed, with the reason, in EVIDENCE.md. The integration route test `loyaltyAlertRule.test.ts` (the inactivity
  route) must stay unchanged and passing.
- **D5** Gift-surface HTTP script: any H-check that read text from the removed section (e.g. what mail said, the reason
  sentence) is narrowed to what is still on /travel, with the change listed; checks on routes stay.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass; state the new file/test counts if any test is removed ·
4 integration `0 N 0` (state N; known flakes aside) · 6 `node --check` the gift-surface script, and run it live
(it must print `OK H1-H22` or the narrowed set, listed) · 7 build · P8-42i `#8` (`done`, or list any hunk outside its
ranges with the reason) and `#10` four OK lines (`OK removed components` must still pass; extend nothing).
5 Unit: no row contains `aria-expanded`, `Details`, a `hidden` section, `Remove number`, `Enter a new balance`,
`Months without activity`, `Save rule`, `Program name`, or the reason sentence; each deleted component is not imported
anywhere. Mutations: chevron left in a row; one deleted control still rendered; a component still sending `memberNumber`.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: screenshots; row heights unchanged (desktop 44 px);
action icons aligned; inline balance edit, copy, card and certificate popups still work; no horizontal scroll; no
hydration warning.
9 Scope: `components/` (the deletions, `LoyaltyMembershipLine.tsx`, `TravelBalancesTable.tsx` if needed),
the test files named above, `scripts/gifts-surface-check.mjs` (only narrowing), `plan/`.

## Constraints
No contract, migration, route, store or loader change; `/travel` stays `numeric-only`; fabricated data only.
