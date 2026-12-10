# P8-42i9 — Nights & miles: icons for program kinds in the filter chips

**Origin:** owner, 2026-12-10, on the live /travel: "use icons instead of words for airline/hotels". Since P8-42i7 the
kind words appear only in the Balances filter chips (`Hotels n`, `Airlines n`, `Card points n`, `Travel cash n`,
`Car n`, `Other n`).

## Decisions (orchestrator defaults)
- **D1** Each program-kind chip shows a lucide icon plus its count instead of the word: airline `Plane`, hotel
  `BedDouble` (or `Hotel` if present in the installed lucide version), card points `CreditCard`, travel cash
  `Wallet`, car `Car`, other `Tag`. The word stays as a visually hidden (`sr-only`) label and as the chip's `title`
  tooltip, so the chip's accessible name and text content stay `<Label> <count>` (P8-42i spec pins unchanged).
- **D2** `All n` and `Needs attention n` keep their words (they are not kinds).
- **D3** Active chip styling unchanged; icons `aria-hidden`, 16 px, same colour as the chip text; the chip keeps a
  ≥32 px touch target and the chip row still fits at 390 px without horizontal scroll.
- **D4** No icon is added to the rows (the program name is enough); out of scope.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass (no pin loosened: chip text content remains `<Label> <count>`) ·
4 integration `0 477 0` (known flakes aside) · 7 build · P8-42i `#8` `done`, `#10` four OK lines · 6 gift-surface
script `node --check` (live run optional).
5 Unit: each kind chip contains an `aria-hidden` svg, an `sr-only` label with the kind word, a `title` equal to the
word, and the visible count; `All` and `Needs attention` contain no svg. Mutations: the word left visible; the
sr-only label removed; an icon on `All`.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: screenshot of the chip row; hover shows the title;
no horizontal scroll; no hydration warning.
9 Scope: `TravelBalancesTable.tsx` (and a tiny new `components/LoyaltyKindIcon.tsx` if cleaner),
`lib/loyaltyBalancesUi.test.ts`, `plan/`.

## Constraints
No new dependency (lucide-react is already used); no contract/route change; fabricated data.
