# TR1g-trip-badge — implementer evidence

Captured 2026-12-15 on `main` (HEAD `7086970`, uncommitted working tree), from the repo root unless
a `cd` is shown. `$U` = `postgresql://localhost/b8_tr1g_throwaway`. Output is quoted verbatim, trimmed
to the decisive lines (test names, pass counts, exit codes); Node's `ExperimentalWarning` lines about
Web Crypto are omitted.

## Files

| File | Change |
|---|---|
| `apps/web/lib/domain/tripBadge.ts` | new, 41 lines: `tripInitial`, `TripBadgeRef` |
| `apps/web/lib/transactionTripBadge.ts` | new, 51 lines: `tripBadgeSql(alias)`, the one SQL expression |
| `apps/web/app/transactions/page.tsx` | +12 / -1: import, `trip` on the row type, `${tripBadgeSql('t')} AS trip` after `gift_hold` |
| `apps/web/components/TransactionTable.tsx` | +105 / -42 (most of the 42 are the merchant cell re-indented by two spaces inside the new wrapper): `trip?` on `TxRow`, `TripBadge`, `TripBadgeLine` |
| `apps/web/lib/domain/tripBadge.test.ts` | new, 66 lines, TB-U1 to TB-U9 |
| `apps/web/lib/tripBadgeWiring.test.ts` | new, 239 lines, TB-W1 to TB-W6 |
| `apps/web/app/api/v1/trips/tripBadge.test.ts` | new, 294 lines, TB-I1 to TB-I5 |

`plan/QUEUE.md` was already modified before this task started; not touched by the implementer.
`AGENTS.md` did not reappear dirty.

## #1 tsc

```
$ npx tsc --noEmit --incremental false -p apps/web
exit=0
```

## #2 eslint

```
$ npx eslint apps/web/app/transactions/page.tsx apps/web/components/TransactionTable.tsx apps/web/lib/transactionTripBadge.ts apps/web/lib/domain/tripBadge.ts apps/web/lib/domain/tripBadge.test.ts apps/web/lib/tripBadgeWiring.test.ts apps/web/app/api/v1/trips/tripBadge.test.ts
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

0 errors, 0 warnings. HEAD baseline for the two pre-existing files (HEAD copies linted under a
temporary name, then deleted): same single config notice, exit 0, 0 warnings. No change in warnings.

## #3 pure tests

```
$ cd apps/web && npx vitest run lib/domain/tripBadge.test.ts --reporter=verbose
 ✓ ... TB-U1: a plain name gives its first letter, uppercased whatever its case
 ✓ ... TB-U2: an accented lowercase first letter is uppercased with its accent
 ✓ ... TB-U3: a first character that is not a letter shows as itself
 ✓ ... TB-U4: an emoji is kept whole, not split into half a surrogate pair
 ✓ ... TB-U5: a ZWJ family sequence is one grapheme and is kept whole
 ✓ ... TB-U6: a letter followed by a combining accent stays one grapheme beginning with the capital
 ✓ ... TB-U7: a letter that uppercases to two keeps only the first
 ✓ ... TB-U8: leading and trailing whitespace is trimmed first
 ✓ ... TB-U9: an empty or blank name gives a question mark
 Test Files  1 passed (1)
      Tests  9 passed (9)
exit=0
```

## #4 wiring tests

```
$ cd apps/web && npx vitest run lib/tripBadgeWiring.test.ts --reporter=verbose
 ✓ ... TB-W1: a linked row renders exactly one anchor to its trip, named and titled with the full name, showing the initial
 ✓ ... TB-W2: with every button span removed the anchor remains, and no removed span holds an anchor or a button
 ✓ ... TB-W3: a null trip and an absent key render byte-identical markup, with no trip link
 ✓ ... TB-W4: receipt, gift hold and trip all render on one row, the trip anchor outside the button; two rows on one trip give two anchors
 ✓ ... TB-W5: a trip name with markup characters is escaped in the label, the title and the text
 ✓ ... TB-W6: the table imports tripInitial and computes no initial inline; the page imports the shared expression and adds no clock
 Test Files  1 passed (1)
      Tests  6 passed (6)
exit=0
```

## #5 integration tests

```
$ cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/tripBadge.test.ts --reporter=verbose
 ✓ ... TB-I1 (shape): a linked row carries exactly {id, name}, an unlinked row null; a rename shows the new name and a deleted trip none
 ✓ ... TB-I2 (no multiplication): one trip, two lines, several links; the id list, count and total equal the control before and after
 ✓ ... TB-I3 (masking): a held row carries no trip for the recipient, a third user or nobody, and does for the giver and after the reveal
 ✓ ... TB-I4 (ineligible rows keep their link): a hidden row and a transfer half show their trip; a row on an untracked account is not listed
 ✓ ... TB-I5 (identity): two trips with one name each give their own id; a trip with ten rows gives the same id and no extra rows
 Test Files  1 passed (1)
      Tests  5 passed (5)
exit=0
```

### #5 before/after: masking ignored

Temporary edit in `apps/web/lib/transactionTripBadge.ts`: `WHERE NOT ${t}.gift_masked` replaced by
`WHERE TRUE`. Then #5:

```
     × TB-I3 (masking): a held row carries no trip for the recipient, a third user or nobody, and does for the giver and after the reveal 9ms
 FAIL  app/api/v1/trips/tripBadge.test.ts > the /transactions trip badge expression (TR1g) > TB-I3 (masking): ...
AssertionError: expected { id: 45, name: 'ZQTBSECRETTRIP' } to be null
      Tests  1 failed | 4 passed (5)
```

Restored from a byte copy (`cmp` identical; `WHERE NOT ${t}.gift_masked` back on line 49), and #5
re-run green as above.

## #6 existing suites, unchanged

```
$ cd apps/web && npx vitest run lib/giftMarkWiring.test.ts lib/giftSurfaceWiring.test.ts lib/enrichedDisplayWiring.test.ts lib/tripsUi.test.ts lib/domain/trips.test.ts
 Test Files  5 passed (5)
      Tests  46 passed (46)
exit=0

$ cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts
 Test Files  1 passed (1)
      Tests  16 passed (16)
exit=0

$ git diff --stat HEAD -- (the six files above)
(empty)
```

## #7a / #7b / #7c

All three commands, run verbatim: no output (grep exit 1).

## #8

```
$ git diff --stat HEAD -- packages/contracts db migrations apps/web/lib/tripsStore.ts apps/web/components/TransactionDetailSheet.tsx apps/web/components/AccountStatementList.tsx 'apps/web/app/accounts/[id]/page.tsx' apps/web/app/api
(empty)
```

## #9a / #9b

Both commands, run verbatim: no output (grep exit 1). Note on #9b as written: inside double quotes
the shell may read `$[0-9]` as arithmetic expansion, so the dollar-before-digit arm may not test what
it says. Checked separately with the pattern single-quoted (`grep -nE '\$[0-9]' …` over the three
test files): no output. The integration test inlines integer ids and fabricated constants instead of
`$n` placeholders for exactly this reason (comment at its head).

## #10 build

```
$ ls apps/web/.next/dev 2>/dev/null; echo done      (after rm -rf apps/web/.next/dev)
done
$ cd apps/web && npx next build
✓ Compiled successfully in 1780ms
✓ Generating static pages using 7 workers (50/50) in 176ms
├ ƒ /transactions
exit=0
```

## Deviations and judgment calls

- **TB-W6 "page.tsx contains no `new Date`".** The page already holds two `new Date().getFullYear()`
  calls at HEAD (the budget drilldown's year, outside the row query; `giftMarkWiring` UX2-M3 pins the
  same two). A whole-file "no `new Date`" cannot pass without editing code outside scope. TB-W6
  instead asserts that `getData` (the function holding the row query) has none and that the page's
  total stays exactly those two pre-existing calls. #9a separately shows no added line has a clock.
- **Look / palette.** The app has no dark mode: no `dark:` class anywhere in `app/` or
  `components/`, and `globals.css` defines light tokens only. A `dark:` variant on the badge alone
  would turn it dark on a light row when the OS is in dark mode. The badge uses this file's slate
  palette (`bg-slate-100`, `text-slate-500`, `ring-slate-200`; hover slate-200/700), which is
  legible on the light page in either OS mode, and a `focus-visible:ring-2 ring-blue-500` focus ring.
  The file's slate palette followed over `uiux-promax`'s gray muted token, as the task instructions say.
- **Size and hit area.** `size-4` (16 px) box, `text-[10px]` semibold, `rounded`; a
  `before:absolute before:-inset-1` pseudo-element makes the target 24 by 24 without growing layout.
- **Vertical alignment.** The badge sits at `mt-1` in an `items-start` flex line, centring it 12 px
  from the top: within 2 px of the name's first line both when a one-line name is centred beside the
  28 px merchant mark (line centre 14 px) and when the name block has a detail line (line centre
  10 px). Not pixel-exact in either; a screenshot should confirm it reads as aligned.
- **Unlinked markup.** The wrapper `div` exists only on a linked row, so an unlinked row's markup is
  unchanged (TB-W3 and the unchanged `giftMarkWiring` UX2-M2 byte-identity both hold).
- **Plain `<a>`, not `next/link`.** Matches the account link in the same row, and does not prefetch
  every trip on a long list.
- **Integration clean-up** deletes trips by `LIKE '%ZQTB%'`, not by prefix, because TB-I1 renames a
  trip to start with a non-ASCII letter before the token.

## Not done

- Screenshots (390 px, ~1470 px, dark mode): skipped by the orchestrator's instruction; the
  orchestrator will capture them.

## A1 (N1 fix): badge on the merchant mark's corner, taking no width

**Finding N1 (G2).** At 1470 px a linked row's merchant name wrapped while the same name on unlinked
rows did not: the badge sat beside the name on a flex line and took about 22 px from the Merchant
column.

**Change, `apps/web/components/TransactionTable.tsx` only (now +119 / -42 against HEAD).**
`TripBadgeLine` is replaced by `TripBadgeCorner`. A linked row's merchant cell is a `relative` div whose
only in-flow child is the sheet's button. The badge `<a>` is that button's sibling, absolutely
positioned at `left-4 top-[calc(50%+2px)]`: `MerchantMark` is `size-7` (28 px) at every width, is the
button's first child at its left edge, and is centred vertically, so the 16 px badge overhangs the
mark's right and bottom edges by 4 px each. The `mt-1` alignment compromise is gone. The badge has
`ring-2 ring-white`, and the focus ring is now `focus-visible:ring-blue-500` on that same 2 px ring.
The 24 px hit area (`before:-inset-1`), `title` and `aria-label` are unchanged. The fill is one step
darker than the mark (`bg-slate-200 text-slate-600`, hover slate-300/800). At slate-100 it read as part
of a logo-less merchant's own initial box. Unlinked rows still render no wrapper (TB-W3).

**Acceptance re-run** after `createdb b8_tr1g_throwaway` and `npx node-pg-migrate up` ("Migrations
complete!"):

| # | Result |
|---|---|
| 1 | `exit=0`, no output (re-run after the final colour edit) |
| 2 | `exit=0`, only the pre-existing `no-html-link-for-pages` config notice (TransactionTable re-linted after the colour edit, same) |
| 3 | `Tests  9 passed (9)`, exit 0 |
| 4 | `Tests  6 passed (6)`, TB-W1 to TB-W6 all ✓ (TB-W2: anchor outside every button span), exit 0 |
| 5 | `Tests  5 passed (5)`, exit 0. The masking before/after was not repeated: A1 does not touch the SQL. |
| 6 | `Tests  46 passed (46)` (5 unit files) and `Tests  16 passed (16)` (trips.test.ts), both exit 0. After the colour edit, #4 and #6's unit files were re-run together: `Tests  52 passed (52)`, exit 0. |
| 7a, 7b, 7c | no output |
| 8 | empty |
| 9a, 9b | no output (9a re-run after the colour edit) |
| 10 | `.next/dev` deleted; `next build` `exit=0` (re-run after the colour edit) |

**DOM check: orchestrator's `shot.mjs`, extended.** Run against the prod build and the demo seed, with
two Travel rows linked to one trip. The extension reads, for every row, the merchant span's
`getClientRects().length`, the button's height, the cell's width, and the mark and badge rects. Values
are `[x, y, w, h]` in CSS px.

| Width | Row | Lines | Button h | Cell w | Mark | Badge |
|---|---|---|---|---|---|---|
| 1470 | Wanderlodge Hotels, linked | 2 | 40 | 200 | 434,245,28,28 | 450,261,16,16 |
| 1470 | Skyline Air, linked + note | 1 | 38 | 200 | 434,316,28,28 | 450,332,16,16 |
| 1470 | Wanderlodge Hotels, unlinked (x2) | 2 | 40 | 200 | 434,·,28,28 | none |
| 1470 | Skyline Air, unlinked (x2) | 1 | 28 | 200 | 434,·,28,28 | none |
| 390 | Wanderlodge Hotels, linked | 1 | 28 | 299 | 58,390,28,28 | 74,406,16,16 |
| 390 | Skyline Air, linked + note | 1 | 38 | 299 | 58,535,28,28 | 74,551,16,16 |
| 390 | every unlinked row | 1 | 28 | 299 | 58,·,28,28 | none |

`scrollWidth` is 1470 at 1470 and 390 at 390: no sideways scroll. Both badges report `closest('button')`
false, width 16. The badge's bottom-right corner is 4 px right of and 4 px below the mark's, at both
widths.

**Line counts.** A linked row now has the same line count as an unlinked row with the same merchant, at
both widths. At 1470, "Wanderlodge Hotels" takes 2 lines on every row, linked or not. That wrap is
already there at HEAD, not caused by this task. The same script against a HEAD build (this task's
two tracked files stashed, rebuilt, then restored with `git stash pop`) gave identical figures for every
row: 2 lines and button height 40 on every Wanderlodge row, cell width 200, and the mark at 434. The
Merchant column at 1470 is 200 px with or without the badge. A1 does not add or remove a wrap.

Screenshots: `desktop.png` and `phone.png` (A1), plus `desktop-head.png` and `phone-head.png` (HEAD),
are in the orchestrator's scratch `tr1g/` folder, not committed. `b8_tr1g_preview` was dropped after the
run.
