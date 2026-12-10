# P8-42i10 — Nights & miles: kind icon in front of each program name

**Origin:** owner, 2026-12-10, after P8-42i9 (`368e37b`, icons in the filter chips): "i meant in the table too in
front of each program name".

## Decisions
- **D1** The program's kind icon (the same mapping as the chips: hotel `Hotel`, airline `Plane`, card points
  `CreditCard`, travel cash `Wallet`, car `Car`, other `Tag`) sits immediately before the program name wherever the
  name is drawn in the Balances table: the desktop Program cell (group-first rows, as today) and the phone line-1
  program name (every row). 16 px, muted (`text-gray-400`), `aria-hidden`, with a visually hidden kind word
  (`sr-only`, e.g. `Hotel`) before the name so a screen reader hears the kind; `shrink-0` so a truncated name never
  squeezes the icon.
- **D2** One source of truth for the mapping: extract it into a small shared component (e.g.
  `components/LoyaltyKindIcon.tsx`) used by both the chips and the rows; chip markup and its tests stay as they are.
- **D3** Rows stay one line on desktop (44 px) and the phone line 1 keeps program + balance on one line (the name
  truncates as today); the program name `title` is unchanged.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass (state any pin that changes; the phone-program and program-cell
regexes may need the icon) · 4 integration `0 477 0` (known flakes aside) · 6 gift-surface script `node --check` ·
7 build · P8-42i `#8` `done`, `#10` four OK lines.
5 Unit: every desktop group-first Program cell and every phone line-1 name starts with an `aria-hidden` svg for its
program's kind followed by the sr-only kind word; a non-first desktop row has none; the chips still render their icons
(from the shared component). Mutations: icon missing on phone rows; wrong kind's icon (e.g. airline on a hotel);
sr-only kind word removed.
8 Browser (scratch DB, harness copy) at 1470x900 and 390x844: screenshots of the table; desktop rows still 44 px;
phone rows still two lines without a note; no horizontal scroll; no hydration warning.
9 Scope: `LoyaltyMembershipLine.tsx`, `TravelBalancesTable.tsx`, new `components/LoyaltyKindIcon.tsx`,
`lib/loyaltyBalancesUi.test.ts`, `plan/`.

## Constraints
No new dependency; no contract/route change; fabricated data.
