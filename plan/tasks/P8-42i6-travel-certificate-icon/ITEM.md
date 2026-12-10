# P8-42i6 — Nights & miles: certificate icon in the row

**Origin:** owner, 2026-12-10, after adding a Hyatt free night on the live /travel (`72b2ba0`): "there should be an
icon in table reflecting cert existence". Follow-up to P8-42i–42i5.

## Decisions (orchestrator defaults, consistent with the card icon of 42i4)
- **D1** A membership with at least one UNUSED instrument (`usedOn === null` in `overview.instruments` for its
  `membershipId`: free night, companion fare, travel credit or other) shows a certificate icon button in its row,
  in the actions cluster left of the card icon, highlighted like a linked card (filled background + ring), on desktop
  and phone. With two or more unused, a small count badge shows the number. Accessible name:
  `Certificates: N unused`. A membership with none shows no icon: an empty slot on desktop keeps the actions
  aligned; on a phone no slot (as 42i3 A1).
- **D2** Clicking it opens a dialog (same pattern as `LoyaltyCardPopup`: native `<dialog>`, server-rendered closed,
  Escape / close button / backdrop close, focus back to the icon) listing that membership's unused instruments,
  soonest expiry first (unknown expiry last): kind label, description, `Expires <date>` or `Expiry unknown`.
  An instrument with an expiry finding (42g, `LoyaltyExpiry.findings` with its `instrumentId`) shows that finding's
  `findingPhrase` in amber-700 under it. A `View all certificates` link goes to `/travel?tab=certificates`.
  Read-only: editing and marking used stay on the Certificates tab.
- **D3** Used instruments never produce the icon or appear in the dialog.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc `exit=0` · 2 lint `exit=0`, ≤5 warnings · 3 `npm test` all pass · 4 integration `0 477 0` (known flakes aside) ·
6 `node --check` gift-surface script; run live if possible (an instrument description now appears on the Balances tab
as well as Certificates; confirm no H-check treats that as a leak, and list any selector change) · 7 build `exit=0`.
5 Unit render (`lib/loyaltyBalancesUi.test.ts`): icon only on rows with ≥1 unused instrument; count badge text equals
the unused count only when ≥2; a membership whose only instrument is used has no icon; the dialog lists exactly that
membership's unused instruments in the stated order with `Expires …`/`Expiry unknown`; a finding's phrase appears under
its instrument only; the `View all certificates` href is exactly `/travel?tab=certificates`; slot on desktop, none on
phone for rows without. Mutations (applied, seen failing, reverted, in EVIDENCE.md): icon from a used instrument;
another membership's instrument in the dialog; badge on a single certificate; wrong order.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: icon visible and distinct, dialog opens/closes (Escape,
backdrop), focus returns; alignment kept; no horizontal scroll at 390; no hydration warning.
9 Scope: `LoyaltyMembershipLine.tsx`, new `components/Loyalty*.tsx`, `lib/loyaltyBalancesView.ts` (only if a pure
grouping helper belongs there), `lib/loyaltyBalancesUi.test.ts`, `plan/`.

## Constraints
No contract, migration, route or loader change; reuse `INSTRUMENT_KIND_LABEL` and `findingPhrase`; `/travel` stays
`numeric-only`; fabricated data only; no client-side expiry rule (amber only from the server's findings).
