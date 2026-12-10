# P8-42i11 — Nights & miles: remove the filter bar

**Origin:** owner, 2026-12-10, on the live /travel (`20e5b34`): "remove filter bar as there are not too many
programs, no burden to scroll". Supersedes P8-42i D3 (Needs attention as a filter chip) and P8-42i9 (kind chips).

## Decisions
- **D1** The Balances tab has no chip row: no All, kind, or Needs attention chips. The table follows the tabs directly.
  Every membership row is always shown.
- **D2** The `filter` URL parameter is retired: `/travel?tab=balances&filter=hotel` (an old bookmark) renders the full
  table, 200, no error, no empty-state text. The parsing code and the `Nothing matches this filter.` path go.
- **D3** The row marks (amber dot, expiry phrase, transfer tag) are unchanged; they no longer feed any count.
- **D4** `LoyaltyKindIcon.tsx` stays (the rows use it); remove only what the chips used.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass — chip/filter assertions in `lib/loyaltyBalancesUi.test.ts` are
replaced by assertions that NO `data-filter` element, no chip text (`Needs attention`, `All `) and no
`Nothing matches this filter.` render, and that `filter=hotel`, `filter=attention` and an unknown filter each render
every row; list every removed assertion · 4 integration: `app/api/v1/loyalty/loyaltyBalances.test.ts` line 188's
chip assertion replaced (marks still asserted on rows), whole suite `0 477 0` (known flakes aside) · 6 gift-surface
script `node --check` (it never used `filter=`) · 7 build · P8-42i `#8` `done` (the two T42i test files are new since
the base, so any edit is allowed there) and `#10` four OK lines.
5 Mutations: chip row still rendered; `filter=hotel` still filtering rows; the empty-state sentence still reachable.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: screenshot of the top of Balances (tabs then table);
`?filter=hotel` shows all rows; no horizontal scroll; no hydration warning.
9 Scope: `TravelBalancesTable.tsx`, `TravelBoard.tsx`, `app/travel/page.tsx` (only if it passes `filter`),
`lib/loyaltyBalancesView.ts`, `lib/loyaltyBalancesUi.test.ts`, `app/api/v1/loyalty/loyaltyBalances.test.ts`, `plan/`.

## Constraints
No contract/route change; tabs and their URLs unchanged; fabricated data.
