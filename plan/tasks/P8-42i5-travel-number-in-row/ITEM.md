# P8-42i5 — Nights & miles: member number in the row

**Origin:** owner, 2026-12-09, on the live /travel (`36f0a68`): "should be a simple way to view and copy program number
without expanding a section". Follow-up to P8-42i–42i4.

## Decisions
- **D1** Each Balances row shows its member number MASKED (`memberNumberMasked`, e.g. `••••5536`) with the existing
  `LoyaltyCopyNumber` copy control beside it, without opening the row. Desktop: under the member name in the Member
  cell (small, mono, muted). Phone: on line 2 after the member name, with the copy control a ≥32 px target.
  A membership with no number shows nothing there (no `No number` text in the row).
- **D2** The full number is never rendered in the page: copy keeps using `GET …/member-number` (the only file naming that
  route stays `LoyaltyCopyNumber.tsx`, `lib/loyalty.test.ts` 478-481). Privacy rules of 42a/42a2 unchanged
  (orchestrator default: masked view + copy; a tap-to-reveal is NOT part of this task).
- **D3** The opened row keeps the number's edit (empty save does nothing) and confirmed `Remove number`
  (42a2 rules, `loyaltyNits.test.ts` U1–U3 unchanged); it no longer needs a second copy control (one copy control per
  row in total).

## Acceptance (orchestrator runs; bash, repo root)
1 tsc `exit=0` · 2 lint `exit=0`, ≤5 warnings · 3 `npm test` all pass (incl. `loyaltyNits.test.ts`, `lib/loyalty.test.ts`
member-number scans) · 4 integration `0 477 0` (known flakes aside) · 6 `node --check` gift-surface script; H11 still
finds the masked suffix and no full number on `/travel`; run live if possible · 7 build `exit=0`.
5 Unit render (`lib/loyaltyBalancesUi.test.ts`): a row whose membership has a number shows its masked text and exactly
one `Copy the member number` button OUTSIDE the expansion (visible without opening), and none inside the expansion;
a row with no number shows neither; the expansion still holds the number editor and `Remove number` for a numbered row;
no full fixture number anywhere in the html. Mutations (applied, seen failing, reverted, in EVIDENCE.md): copy control
left only in the expansion; number shown for a row with none; a second copy control in the expansion; full number rendered.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: masked number + copy visible in the collapsed row;
clicking copy puts the full fabricated number on the clipboard (read back via `navigator.clipboard.readText()` with
the permission granted in the harness, or report plainly if the harness cannot); alignment kept; no horizontal scroll
at 390; no hydration warning.
9 Scope: `LoyaltyMembershipLine.tsx`, `LoyaltyMembershipDetails.tsx`, `LoyaltyRowExpansion.tsx`,
`lib/loyaltyBalancesUi.test.ts`, `plan/`. `LoyaltyCopyNumber.tsx` may get a size/label prop only if needed.

## Constraints
No contract, migration, route or loader change; `/travel` stays `numeric-only`; fabricated data only.
