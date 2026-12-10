# P8-42i12 — gate log

Follow-up to P8-42i11 (owner request 2026-12-10; owner chose "Drop them" for the section's controls); acceptance in
ITEM.md; no contract surface. Implementer run cut by a usage limit before any code change, resumed.

## Checks — PASS 2026-12-10 (orchestrator, bash)
dataless 0 · 1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 integration `0 477 0`, `dom=10` (`loyaltyAlertRule.test.ts` unchanged) · 6 `node --check` `exit=0`; implementer's live
run `OK H1-H22` with H15/H16/H22 narrowed to what /travel still shows · 7 build `exit=0` · #10 four OK lines · no diff
under `app/api`, `packages`, `migrations`, `db`, the stores or `loyaltyAlertClient.ts`.

Rulings:
- P8-42i block #8 reports hunks outside its 42i ranges in `loyaltyAlertsUi`, `loyaltyScreenshotUi`, `loyalty.test.ts`
  (498–509), `loyaltyNits` (whole file) and `loyaltyReadUi` (55–56). Expected: those pins protected UI the owner removed
  (D4). Read by the orchestrator: `loyalty.test.ts` now pins the remaining typed-entry path (`LoyaltyInlineBalance.tsx`:
  observations POST, `source: 'typed'`, `localIsoDate()`) and asserts the deleted editor is absent; `loyaltyNits` U1–U3
  assert that only the add form sends `memberNumber` (on create), nothing erases a number, only `LoyaltyCopyNumber`
  names `/member-number`, and no inline number/tier/name editor remains. No privacy invariant weakened.
- D4 wording ("no component sends memberNumber at all") was too broad: the add form legitimately sends a new
  membership's number on create. Accepted as implemented.
- `lib/loyaltyReadUi.test.ts` (not named in ITEM) pinned `LoyaltyFromMailLine` phrases; its phrase block removed. Accepted.
Mutations M1–M5 killed. Screenshot desktop-1470-table.png viewed: actions cert · card · camera, no chevron, rows one line.
Nit: `LoyaltyCardPopup.tsx` line 5 comment still mentions the opened row.
