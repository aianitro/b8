# EVIDENCE — P8-42i6-travel-certificate-icon

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `72b2ba0`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated (`ZQ42I`).

## What changed

- `lib/loyaltyBalancesView.ts`: `BalanceRow.unused` holds the membership's instruments with
  `usedOn === null`, sorted by the new pure `bySoonestExpiry`: soonest `expiresOn` first, unknown last,
  then by id. `YYYY-MM-DD` text is compared as text, with no clock and no window. It marks nothing and
  counts toward no chip.
- New `components/LoyaltyCertificatePopup.tsx`:
  - The icon button is highlighted like a linked card (`bg-blue-50 text-blue-700 ring-1 ring-inset
    ring-blue-200`), named `Certificates: N unused`, with an `aria-hidden` count badge only when N is 2
    or more.
  - It opens a native `<dialog>`, server-rendered closed, the same pattern as `LoyaltyCardPopup`:
    Escape, Close, backdrop click, focus back to the icon. The dialog is titled `Unused certificates`
    with the `<program> · <member>` subtitle.
  - Each instrument shows its kind (`INSTRUMENT_KIND_LABEL`) · description, `Expires <date>` or
    `Expiry unknown`, and that instrument's server finding as `findingPhrase` in amber-700 when one
    exists. A `View all certificates` link goes to `/travel?tab=certificates`. Read-only.
- `components/LoyaltyMembershipLine.tsx`: a fourth 2rem action slot left of the card icon.
  - From `sm` up every row has it (`sm:col-start-7`; card, camera and toggle move to 8, 9, 10), empty
    and `hidden sm:block` when the membership has no unused instrument.
  - On the phone, a row with certificates uses a 6-column grid (`CERT_GRID`), and a row without keeps
    `ROW_GRID`'s 5 columns and gets no slot. The actions are the row's last columns either way.
- No contract, route, loader or `TravelBalancesTable` change. The header shares `ROW_GRID`'s desktop
  template, which gained the column.

## Tests

`lib/loyaltyBalancesUi.test.ts` only, T42i-U4 (counts unchanged). The fixture gained instruments: A
holds three unused, listed out of order (ids 10 with no expiry, 12 expiring 2026-07-01, 8 expiring
2026-06-13; the server's finding names id 8). C holds only a used one. F holds one unused. B's
existing past-dated unused one stays. The assertions:
- icon, badge and slot per row: A `Certificates: 3 unused` with badge `3`; B and F
  `Certificates: 1 unused` with no badge; C, D and E have no icon and no dialog, the slot is
  `hidden sm:block`, and the phone grid has 5 columns;
- the highlight classes;
- dialog order A = [8, 12, 10], B = [9], F = [13];
- A's item texts, exactly:
  `Travel credit · ZQ42I Spa Credit Expires 2026-06-13 a certificate or credit expires in 3 days`,
  `Travel credit · ZQ42I Dining Credit Expires 2026-07-01`, `Other · ZQ42I Lounge Pass Expiry unknown`;
- the amber phrase under item 8 only, and the certificate-missing finding (no instrument) not in the
  dialog;
- B's past-dated item has no amber (there is no server finding for it);
- the link href is exactly `/travel?tab=certificates`;
- the used `ZQ42I Spent Night` appears nowhere on Balances, and A's dialog holds no other
  membership's instrument.

The card-dialog assertions were narrowed to `data-card-popup` dialogs, and the page totals are now 9
`aria-haspopup="dialog"` and 9 `<dialog>`.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U4 M35`: the icon from a used instrument -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M36`: another membership's instrument in the dialog -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M37`: the count badge on a single certificate -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M38`: the wrong order (by id, not soonest expiry) -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

## Check 1
```
exit=0
```
## Check 2 (lint)
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
## Check 3
```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  16:29:07
   Duration  8.24s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~141ms startup each (spawn + environment, per file)
             at least ~2.65s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (P8-42i SPEC block #4, whole integration suite)
```
0 477 0
dom=09
```
`loyaltyBalances.test.ts` is part of that run. Its I1 seeds instruments; the descriptions now also
render on Balances, and its secret scans (full member number, confirmation-code canary) still pass.

## Check 6
```
exit=0
```
Live `node apps/web/scripts/gifts-surface-check.mjs` (after clearing `apps/web/.next/dev`, which again
held 12 dataless iCloud conflict copies). Tags only:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
H22 seeds an instrument whose description is now also drawn in the Balances row's dialog. No H-check
treats an instrument description as a leak: H22 scans for the member number only. No selector
changed.

## Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i6.mjs`), with its
own `b8_screens` database (dropped afterwards). The data is fabricated:
- ZQ42I Harbour Hotels · Ana has two unused instruments, one expiring in 40 days (the server's 60-day
  window gives it a finding) and one with no expiry;
- ZQ42I Bank Points · Ana has one unused, five days out (with a finding);
- ZQ42I Atmos Rewards · Ben has one USED instrument.

Real mouse clicks and a real Escape key event. For the run only, `next.config.ts` got `distDir` and
`allowedDevOrigins`; it was restored from its copy and is not in `git status`.

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true; console: `info: Download the React DevTools for a better dev`; `log: [HMR] connected` (no hydration warning, no error)
| row | certificate icon | badge | filled + ring | slot displayed | cert / card / camera / chevron left px |
|---|---|---|---|---|---|
| 3 | — | — | — | true | — / 1205 / 1249 / 1293 |
| 6 | — | — | — | true | — / 1205 / 1249 / 1293 |
| 2 | Certificates: 1 unused | — | true | true | 1161 / 1205 / 1249 / 1293 |
| 5 | — | — | — | true | — / 1205 / 1249 / 1293 |
| 4 | Certificates: 2 unused | 2 | true | true | 1161 / 1205 / 1249 / 1293 |
| 7 | — | — | — | true | — / 1205 / 1249 / 1293 |
| 1 | — | — | — | true | — / 1205 / 1249 / 1293 |
- dialog openedByClick: open=true, focus on icon=false, focus inside=true (`Close`), box 479..991 px
- dialog afterEscape: open=false, focus on icon=true, focus inside=false (`Certificates: 2 unused`), box 0..0 px
- dialog afterBackdropClick: open=false, focus on icon=true, focus inside=false (`Certificates: 2 unused`), box 0..0 px
- dialog items, in order: `Travel credit · ZQ42I Dining CreditExpires 2027-01-18a certificate or credit expires in 40 days`; `Other · ZQ42I Lounge PassExpiry unknown` (text nodes run together in `textContent`); link href `/travel?tab=certificates`

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true; console: `info: Download the React DevTools for a better dev`; `log: [HMR] connected` (no hydration warning, no error)
| row | certificate icon | badge | filled + ring | slot displayed | cert / card / camera / chevron left px |
|---|---|---|---|---|---|
| 3 | — | — | — | false | — / 254 / 298 / 342 |
| 6 | — | — | — | false | — / 254 / 298 / 342 |
| 2 | Certificates: 1 unused | — | true | true | 210 / 254 / 298 / 342 |
| 5 | — | — | — | false | — / 254 / 298 / 342 |
| 4 | Certificates: 2 unused | 2 | true | true | 210 / 254 / 298 / 342 |
| 7 | — | — | — | false | — / 254 / 298 / 342 |
| 1 | — | — | — | false | — / 254 / 298 / 342 |
- dialog openedByClick: open=true, focus on icon=false, focus inside=true (`Close`), box 16..374 px
- dialog afterEscape: open=false, focus on icon=true, focus inside=false (`Certificates: 2 unused`), box 0..0 px
- dialog afterBackdropClick: open=false, focus on icon=true, focus inside=false (`Certificates: 2 unused`), box 0..0 px
- dialog items, in order: `Travel credit · ZQ42I Dining CreditExpires 2027-01-18a certificate or credit expires in 40 days`; `Other · ZQ42I Lounge PassExpiry unknown` (text nodes run together in `textContent`); link href `/travel?tab=certificates`

The used instrument (row 6, Ben's) produces no icon. The card, camera and chevron line up on every row
at both widths, and the certificate icon sits in its own column (1161 at 1470, 210 at 390).

Observed, not changed: on the phone, a row with the certificate icon has 44 px less for line one, so
its program name wraps one more time. That follows from D1 (no slot on rows without, an icon on rows
with).

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i6/`:
- `desktop-1470-table.png`
- `desktop-1470-certificates-dialog-open.png`
- `phone-390-table.png`
- `phone-390-certificates-dialog-open.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
 M apps/web/lib/loyaltyBalancesView.ts
?? apps/web/components/LoyaltyCertificatePopup.tsx
?? plan/tasks/P8-42i6-travel-certificate-icon/
```
