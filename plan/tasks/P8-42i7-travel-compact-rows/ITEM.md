# P8-42i7 — Nights & miles: compact rows

**Origin:** owner, 2026-12-10, on the live /travel (`5cf4cb9`): "each line in the table takes more space than it could.
make it more slick, compact, membership number should not take second line within each line in the table."

## Decisions (orchestrator, from the owner's words)
- **D1 Desktop (sm and up): every row is ONE text line.** Target: a row with no attention mark is ≤ 44 px tall at
  1470x900 with the sidebar open (today ~50–60 px; up to ~80 px with a program kind or number line).
  - Program cell: the program name only, one line, truncated with an ellipsis and a `title` holding the full name.
    The kind subtitle (`airline`, `hotel`…) is removed from the row (the kind chips already say it). The letter avatar
    is removed (it carried no information).
  - Member cell: `<name> ••••5536 [copy]` on one line: name, then the masked number in muted mono, then an ICON-ONLY
    copy button (≥ 28 px target, `aria-label="Copy the member number"`). Copy feedback: the icon swaps to a check
    for ~2 s and a visually hidden live region says `Copied`. No `Copy` text in the row. Long names truncate, never the
    number.
  - Expires cell: the finding phrase on one line, truncated with ellipsis; the full phrase stays in the DOM (it is
    `findingPhrase`'s text) and in a `title`. The transfer tag likewise one line.
  - Updated cell, tier, balance: one line (already).
  - Vertical padding reduced (e.g. `py-2`); group boundaries stay readable (the first row of a program group keeps its
    top border; later rows of the group a lighter one).
  - Action icons stay aligned in their fixed slots.
- **D2 Phone (below sm): two lines per row, never three for a row without a note.** Line 1: program + balance (program
  truncates, balance never). Line 2: `member · ••••5536 [copy icon] · tier · age`, one line, `whitespace-nowrap`,
  overflow hidden: the TIER truncates first, then the member name; the number, copy and age stay. An attention note
  (expiry phrase, transfer tag) is the only thing allowed on a third line. This supersedes 42i5 A1 (own line for the
  number).
- **D3** Nothing is removed from the page's information except the program kind subtitle and the avatar letter.

## Acceptance (orchestrator runs; bash, repo root)
1 tsc · 2 lint ≤5 warnings · 3 `npm test` all pass (update pins that asserted the kind subtitle, avatar, `Copy` text or
the number's own line — assertions only, list each) · 4 integration `0 477 0` (known flakes aside) · 6 gift-surface
script `node --check`; run live if possible (H11 masked suffix still present) · 7 build.
5 Unit render: no kind subtitle / avatar in rows; the number group is inside the Member cell on desktop and inside
line 2 on phone (no separate block); copy button has no visible `Copy` text and the label above; finding phrase
present in full in the DOM; 42i5's rules (no full number in html, one copy per row) still hold. Mutations: number back on
its own line; kind subtitle back; copy text back; phrase cut in the DOM instead of by CSS.
8 Browser (scratch DB with realistic short names AND the long fixture names) at 1470x900, 1280x800 and 390x844:
measure every row's height and paste them (desktop no-mark rows ≤ 44 px; phone rows without a note are exactly two
text lines); copy still puts the full fabricated number on the clipboard and the check icon appears; no horizontal
scroll; no hydration warning; screenshots of each width.
9 Scope: `LoyaltyMembershipLine.tsx`, `LoyaltyCopyNumber.tsx` (icon-only variant, keep its single `/member-number`
fetch), `TravelBalancesTable.tsx`, `lib/loyaltyBalancesUi.test.ts`, other T42i test pins only where they assert
removed text, `plan/`.

## Constraints
No contract, migration, route or loader change; `/travel` stays `numeric-only`; 42a2 member-number rules unchanged;
fabricated data only.
