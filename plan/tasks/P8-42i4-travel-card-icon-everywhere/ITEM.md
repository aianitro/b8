# P8-42i4 — Nights & miles: one card icon on every row

**Origin:** owner, 2026-12-09, on the live /travel (`c0bf4cf`): "I'm still seeing it in expandable section, but should
not. card icon in table row should be present and highlighted if card is linked. same icon should open a popup for card
details". Supersedes P8-42i3 D2 (icon only on linked rows), D4 (`Link a card` in the opened row) and A1 (no slot on
phone).

## Owner decisions
- **D1** The opened row holds nothing about a card: no `Link a card` control, no picker, no benefit or earn controls.
- **D2** Every membership row shows the card icon button, left of the camera, on desktop and phone.
  - Linked (`cardAccountId !== null`): highlighted (`text-blue-600` on `bg-blue-50`, or the closest uiux-promax token
    pair that reads as "on"), accessible name `Card: <cardAccountName>`.
  - Not linked: muted (`text-gray-300`/`text-gray-400`, hover darker), accessible name `Link a card`.
  - The two states must differ in more than hue (e.g. filled background vs none) so they are distinguishable without colour.
- **D3** The same icon opens the same dialog for both states. Linked: the card's details and existing controls (as in
  42i3). Not linked: the existing picker plus the benefit and earn-rate controls (42b2 allows setting them before a
  link). `LoyaltyCardLink` behaviour unchanged. Escape, close button, backdrop click close; focus returns to the icon.
- **D4** Phone: every row has the icon again (A1's per-row grid goes away; one grid for all rows).

## Acceptance (orchestrator runs; bash, repo root)
1 tsc `exit=0` · 2 lint `exit=0`, ≤5 warnings · 3 `npm test` all pass · 4 integration `0 477 0` (known flakes aside) ·
6 `node --check` the gift-surface script; H12/H13 still find fee-watch and earn text in `/travel` HTML (dialog content
server-rendered, closed); run it live if possible · 7 build `exit=0`.
5 Unit render assertions (`lib/loyaltyBalancesUi.test.ts`): exactly one icon button per row; linked rows carry the
highlighted classes and `Card: <name>`, unlinked rows the muted classes and `Link a card`; one closed dialog per row in
the markup; a linked dialog holds card name, fee-watch text, earn line, Unlink; an unlinked dialog holds the picker and
`Set benefit`/`Set earn rates`; no row's expansion contains `Link a card`, the picker, `Set benefit`, `Set earn rates`,
`Unlink` or the card name. Mutations (applied, seen failing, reverted, logged in EVIDENCE.md): icon missing on an
unlinked row; linked and unlinked icons identical; card control left in an expansion; unlinked dialog without the picker.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: linked and unlinked icons visibly different (screenshot);
open each dialog by click, close by Escape and backdrop, focus back on the icon; link a card from an unlinked row's
dialog and see its icon turn highlighted after the refresh; camera/chevron/icon aligned across rows; no horizontal
scroll at 390; no hydration warning.
9 Scope: `LoyaltyMembershipLine.tsx`, `LoyaltyRowExpansion.tsx`, `LoyaltyCardPopup.tsx`, `LoyaltyLinkCard.tsx` (may be
deleted), `lib/loyaltyBalancesUi.test.ts`, `plan/`.

## Constraints
No contract, migration, route or loader change; 42b picker rules unchanged; `/travel` stays `numeric-only`; fabricated data.
