# P8-42i13 — Nights & miles: Add on the tab row, in the app's Add style

**Origin:** owner, 2026-12-10, on the live /travel: "move 'add' button to the same line as tabs 'balances/trips/..'
and adjust style to 'add' buttons across the app".

## The app's Add style (read by the orchestrator)
`components/AddAccountForm.tsx:72-79` and `components/AddPropertyForm.tsx:54-59`, the openers of the add forms on
/accounts and /properties:
`flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200
hover:border-slate-300 rounded-lg transition-colors` with lucide `<Plus size={14} />` followed by the label (`Add` on
/accounts).

## Decisions
- **D1** The /travel Add control moves from the title line to the right end of the tab row (tabs left, Add right,
  vertically centred with the tab pill), on every tab. The title line keeps the title and subtitle only.
- **D2** Its opener uses exactly the app's Add style above, label `Add`, with the `Plus` icon; `aria-expanded` and the
  menu (Person · Program · Membership · Certificate) and the four forms are unchanged (same POST paths and body keys:
  P8-42i `#10` `OK add forms intact` must pass). The open menu/form anchors under the button, right-aligned, and stays
  inside the viewport.
- **D3** Phone (390 px): the Add stays on the tab row. If the four tab labels and a full `+ Add` button do not fit
  without truncating a tab label, the button shows the `Plus` icon only (same outline style, ≥ 36 px square,
  `aria-label="Add"`), from below `sm`. Measure and report which applies.
- **D4** No other page changes (the owner asked for /travel to follow the app's style, not the reverse).

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass (pins on the Add button's old classes/position edited, listed) ·
4 integration `0 477 0` (known flakes aside) · 7 build · P8-42i `#10` four OK lines · 6 gift-surface `node --check`.
5 Unit: the Add opener is inside the tab-row container, not the title container; its class string contains the app
style tokens above; it renders `Plus`; the four menu choices and form POST paths unchanged. Mutations: Add left in the
title row; the old dark `bg-gray-900` style back; a menu choice dropped.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: screenshots of the header with the menu closed and open
(and one form open); tab labels untruncated (scrollWidth <= clientWidth) at both widths; the open menu/form fully inside
the viewport; no horizontal scroll; no hydration warning. Also screenshot /accounts' Add for side-by-side comparison.
9 Scope: `LoyaltyAddPanel.tsx`, `TravelBoard.tsx`, `TravelTabs.tsx`, the tests that pin them, `plan/`.

## Constraints
No contract/route change; fabricated data.
