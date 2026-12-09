# P8-42i3 — Nights & miles: card as an icon, details in a popup

**Origin:** owner, 2026-12-09, on the live /travel (`64949b3`): almost no membership has a linked card, so a
Card column and a dedicated card block in the opened row waste space. "keep an icon in the table for account with
linked card with clicking on which popup will open for details". Follow-up to P8-42i / P8-42i2.

## Owner decisions
- **D1** The Balances table has no Card column (desktop header and cells removed; the freed width goes to Program,
  so a two-word name such as `Atmos Rewards` fits on one line at 1470 px with the sidebar open).
- **D2** A membership with a linked card (`cardAccountId !== null`) shows a card icon button in its row, in the
  actions cluster to the left of the camera button, on desktop and phone. Accessible name `Card: <cardAccountName>`.
  A membership with no linked card shows no icon (an empty slot keeps the actions aligned).
- **D3** Clicking the icon opens a popup (modal dialog: native `<dialog>` or equivalent) with the card's details:
  card name, benefit, fee watch line, earn line, and the existing change/unlink/benefit/earn controls
  (`LoyaltyCardLink`'s behaviour, unchanged). Escape, a close button and a click on the backdrop close it; focus
  returns to the icon. On a phone it fits within 390 px with no horizontal scroll.
- **D4** The opened row no longer holds the card block. For a membership with NO linked card, the opened row holds
  one compact `Link a card` control that reveals the existing picker (and the benefit/earn-rate controls, which may be
  set before a card is linked — 42b2) only when pressed. For a membership WITH a card, the opened row says nothing
  about the card (it lives in the popup).

## Acceptance (orchestrator runs; bash, repo root)
1. tsc `exit=0` · 2. lint `exit=0`, ≤5 warnings · 3. `npm test` all pass; record counts (tests may be edited and
   added; say which) · 4. integration suite `0 N 0` apart from the known flakes (`yearEndMoves` on the 1st; H-42e2-ts),
   and `loyaltyBalances.test.ts` passing · 7. `npm run build` `exit=0`.
5. Unit render assertions (in `lib/loyaltyBalancesUi.test.ts`, existing T42i tests may be extended): no `Card`
   column header; exactly one card icon button per row whose membership has `cardAccountId !== null`, none otherwise,
   with the accessible name above; the popup's content (card name, fee-watch text, earn line) is present in the
   server markup for a linked row (so the gift-surface HTTP script H12/H13, which reads fee-watch and earn text from
   `/travel` HTML, still finds it) and is closed by default; an unlinked row's expansion holds the `Link a card`
   control and no picker visible by default; a linked row's expansion holds no card block.
   Mutations to kill (each applied, seen failing, reverted, logged in EVIDENCE.md): icon on an unlinked row; icon
   missing on a linked row; popup content not in the markup; card block still in a linked row's expansion.
6. `node --check apps/web/scripts/gifts-surface-check.mjs`; if H12/H13 need a selector change, make it minimal and
   list it. Run the live script if the environment allows (as in P8-42i); report.
8. Browser evidence (scratch DB, `screenshots.mjs` copy) at 1470x900 and 390x844: a linked and an unlinked
   membership; the popup opened (screenshot), closed by Escape and by backdrop click, focus back on the icon; no
   hydration warning; `Atmos Rewards`-length program names on one line at 1470; no horizontal scroll at 390.
9. Scope: `apps/web/components/{LoyaltyMembershipLine,LoyaltyRowExpansion,TravelBalancesTable,LoyaltyCardLink}.tsx`,
   new `apps/web/components/Loyalty*.tsx` files, the T42i test files and any pinned test whose card assertions move
   (state which, edit only those lines), `apps/web/scripts/gifts-surface-check.mjs` if needed, `plan/`.

## Constraints
- No contract, migration, route or loader change. Card link/unlink/benefit/earn requests are the existing ones.
- 42b rules unchanged: the picker offers only free credit cards; unlink is one tap and deletes nothing.
- Nothing ledger-derived beyond what `loadOverview` already returns; `/travel` stays `numeric-only`.
- No figures in tracked files; fabricated `ZQ42I` data.
