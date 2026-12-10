# EVIDENCE — P8-42i7-travel-compact-rows

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `5cf4cb9`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated.

## What changed

`components/LoyaltyMembershipLine.tsx`:
- **Desktop, one line per row.** The Program cell is the name alone (`truncate`, full name in
  `title`); the kind subtitle and the letter avatar are gone. The Member cell is a one-line flex: the
  name (`truncate`, `title`), the masked number in muted mono, and the icon-only copy control (the
  number group is `shrink-0`, so the name truncates and the number never does). The Expires phrase is
  `block truncate` with its full text in the DOM and in `title`, and the transfer tag is one line
  (`truncate`, `title`). Vertical padding is `sm:py-1.5`. The first row of a program group gets a
  `border-t-gray-200` top border; later rows keep the lighter `border-gray-100`.
- **The grid.** Member got a floor (`minmax(9.5rem,1.2fr)`), and Program's share went from 2.2fr to
  1.8fr. Measured before this change: the Member cell was 85 px at 1470 and the name 0 px wide (it
  vanished beside the number).
- **Phone, two lines per row.**
  - Line one: the program (`truncate`, `title`) and the balance.
  - Line two, in a `data-line="two"` wrapper (`flex whitespace-nowrap overflow-hidden`, `sm:contents`):
    the Member cell (name · number · copy), the tier and the age.
  - The tier gives way first. It has a zero basis that grows only into the room left, capped at its
    own width (`flex-1 basis-0 max-w-fit min-w-0 truncate`), so it truncates or vanishes before the
    Member cell is squeezed. Only then is the name truncated. The number, the copy control and the age
    keep their width.
  - Two attempts that failed, kept here because they look like they should work. A tier with
    `shrink-[100]`/`shrink-[1000]` still took a sub-pixel off the name, which then showed an ellipsis.
    A Member cell with `shrink-[0.01]` clipped the age, because flex removes only that fraction of the
    overflow when the shrinking items' factors sum to less than 1.
  - The attention note is the only third line (also `truncate`).
- The 42i5 A1 own line for the number is gone.

`components/LoyaltyCopyNumber.tsx`:
- New `iconOnly` prop: a 28 px icon button with the label `Copy the member number` unchanged. After
  a copy the icon becomes a check for about 2 s, and a visually hidden live region says `Copied` (or
  `Not copied`).
- The single `/member-number` fetch is unchanged. The default variant (with text) is unchanged and
  is no longer used on /travel.

`TravelBalancesTable.tsx` needed no change (the header shares the grid template).

## Tests (assertions only; counts unchanged)

`lib/loyaltyBalancesUi.test.ts` is the only test file changed.
- **Pins updated because they asserted removed or changed markup:**
  - T42i-U3 `toContain('>hotel<')` (the kind subtitle) now asserts its absence in the cells, the
    absence of the avatar, and the exact Program cell (name only, `truncate`, `title`).
  - The `phoneProgram` helper regex accepts the new `title` attribute.
  - The Updated cell's `sm:whitespace-nowrap` became `whitespace-nowrap`.
  - The member-column floor regex now reads `minmax(<rem>,<fr>)`.
  - The 42i5 A1 block (`contents`, `order-1 basis-full`, `order-2`) is replaced.
- **New assertions:**
  - the number group sits inside the Member cell, right after the name, and is `shrink-0` with no
    `basis-full`/`order-`/`block`;
  - `data-line="two"` is `whitespace-nowrap overflow-hidden sm:contents` and holds the member, tier
    and age, and not the note;
  - the tier carries `truncate flex-1 basis-0 max-w-fit min-w-0`, and the Member cell has no `shrink-`
    class;
  - the copy button has no visible text and an empty `sr-only` live region, and the cells have no word
    `Copy`;
  - the full Expires phrase is in the DOM with `title` and `block truncate`;
  - the transfer tag has `title` and `truncate`.
- The 42i5 rules still hold: one copy control per row, none in an expansion, no full-number canary,
  no `/member-number` in the html.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U4 M39`: the number back on a line of its own -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M40`: the program kind subtitle back in the row -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M41`: the copy text back on the icon-only control -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M42`: the finding phrase cut in the DOM instead of by CSS -> failed `T42i-U2`, `T42i-U4`; vitest `Tests  2 failed | 1 passed (3)`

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
   Start at  17:43:26
   Duration  16.33s (tests 61%, import 27%, transform 11%, worker 1%)

    Isolate  139 workers spawned · ~284ms startup each (spawn + environment, per file)
             at least ~5.36s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (P8-42i SPEC block #4, whole integration suite)
```
0 477 0
dom=09
```
## Check 6
```
exit=0
```
Live `node apps/web/scripts/gifts-surface-check.mjs` on the final tree, after clearing
`apps/web/.next/dev`. Tags only:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
H11 in full:
`H11 PASS /travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case`

## Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i7.mjs`), with its
own `b8_screens` database (dropped afterwards). It holds realistic short names (`Aurora Stays`,
`Skyline Air`; members `Ana` and `Ben`; numbers masking to `••••5536`, `••••0777`, `••••0888`;
tiers `Globalist` and `Gold`) beside the long `ZQ42I` fixtures (`ZQ42I Very Long Program Name
Rewards Club International`, seven-digit balances, an expiry note, a transfer tag, screenshot dots).
Clipboard permission was granted with CDP `Browser.grantPermissions`, and the copy was a real mouse
click. For the run only, `next.config.ts` got `distDir` and `allowedDevOrigins`; it was restored from
its copy and is not in `git status`. A first warm-up load is discarded (it carries the dev compile's
Fast Refresh lines).

Height is the row's grid box. "Mark" is any of dot, expiry and transfer; "note" is an expiry phrase
or transfer tag. Text lines count the distinct line tops of the row's visible text.

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true; copy control 28x28 px; after a real click: check icon true, live region `Copied`, clipboard `ZQ42I00000042`; ~2.5 s later: check false, copy icon true, live region empty true; full number in the DOM false; console 2 lines (DevTools info, HMR connected), no hydration warning.

| row | program | mark | note | height px | text lines | name (text, width px, truncated) | tier (text, width px, truncated) | camera / chevron left px |
|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | false | false | 44 | 1 | Ana, 24.8, false | Globalist, 54, true | 1249 / 1293 |
| 11 | Aurora Stays | false | false | 44 | 1 | Ben, 25.3, false | —, 54, false | 1249 / 1293 |
| 8 | Skyline Air | false | false | 44 | 1 | Ana, 24.8, false | Gold, 54, false | 1249 / 1293 |
| 10 | Skyline Air | false | false | 44 | 1 | Ben, 25.3, false | —, 54, false | 1249 / 1293 |
| 3 | ZQ42I Atmos Rewards | true | false | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1249 / 1293 |
| 6 | ZQ42I Atmos Rewards | false | false | 44 | 1 | ZQ42I Ben, 67.5, false | Silver, 54, false | 1249 / 1293 |
| 2 | ZQ42I Bank Points | true | true | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1249 / 1293 |
| 5 | ZQ42I Bank Points | true | true | 44 | 1 | ZQ42I Ben, 67.5, false | —, 54, false | 1249 / 1293 |
| 4 | ZQ42I Harbour Hotels | false | false | 44 | 1 | ZQ42I Ana, 60.4, true | Gold, 54, false | 1249 / 1293 |
| 7 | ZQ42I Harbour Hotels | true | false | 44 | 1 | ZQ42I Ben, 67.5, false | —, 54, false | 1249 / 1293 |
| 1 | ZQ42I Very Long Program Name Rewards Club International | true | false | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1249 / 1293 |

**desktop-1280**: scrollWidth 1280 <= innerWidth 1280 -> true; copy control 28x28 px; after a real click: check icon true, live region `Copied`, clipboard `ZQ42I00000042`; ~2.5 s later: check false, copy icon true, live region empty true; full number in the DOM false; console 2 lines (DevTools info, HMR connected), no hydration warning.

| row | program | mark | note | height px | text lines | name (text, width px, truncated) | tier (text, width px, truncated) | camera / chevron left px |
|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | false | false | 44 | 1 | Ana, 24.8, false | Globalist, 54, true | 1154 / 1198 |
| 11 | Aurora Stays | false | false | 44 | 1 | Ben, 25.3, false | —, 54, false | 1154 / 1198 |
| 8 | Skyline Air | false | false | 44 | 1 | Ana, 24.8, false | Gold, 54, false | 1154 / 1198 |
| 10 | Skyline Air | false | false | 44 | 1 | Ben, 25.3, false | —, 54, false | 1154 / 1198 |
| 3 | ZQ42I Atmos Rewards | true | false | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1154 / 1198 |
| 6 | ZQ42I Atmos Rewards | false | false | 44 | 1 | ZQ42I Ben, 67.5, false | Silver, 54, false | 1154 / 1198 |
| 2 | ZQ42I Bank Points | true | true | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1154 / 1198 |
| 5 | ZQ42I Bank Points | true | true | 44 | 1 | ZQ42I Ben, 67.5, false | —, 54, false | 1154 / 1198 |
| 4 | ZQ42I Harbour Hotels | false | false | 44 | 1 | ZQ42I Ana, 60.4, true | Gold, 54, false | 1154 / 1198 |
| 7 | ZQ42I Harbour Hotels | true | false | 44 | 1 | ZQ42I Ben, 67.5, false | —, 54, false | 1154 / 1198 |
| 1 | ZQ42I Very Long Program Name Rewards Club International | true | false | 44 | 1 | ZQ42I Ana, 66.9, false | —, 54, false | 1154 / 1198 |

Every desktop row is 44 px and one text line, marked rows included. The 1470 and 1280 tables are
identical because the page's `max-w-5xl` caps the content width at both.

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true; copy control 28x28 px; after a real click: check icon true, live region `Copied`, clipboard `ZQ42I00000042`; ~2.5 s later: check false, copy icon true, live region empty true; full number in the DOM false; console 2 lines (DevTools info, HMR connected), no hydration warning.

| row | program | mark | note | height px | text lines (line 1 + line 2 + note) | line two on one line | name (text, width px, truncated) | tier (text, width px, truncated) | age clipped | camera / chevron left px |
|---|---|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | false | false | 64 | 2 | true | Ana, 21.3, false | Globalist, 31, true | false | 298 / 342 |
| 11 | Aurora Stays | false | false | 52 | 2 | true | Ben, 21.7, false | hidden (none) | false | 298 / 342 |
| 8 | Skyline Air | false | false | 64 | 2 | true | Ana, 21.3, false | Gold, 32, false | false | 298 / 342 |
| 10 | Skyline Air | false | false | 64 | 2 | true | Ben, 21.7, false | hidden (none) | false | 298 / 342 |
| 3 | ZQ42I Atmos Rewards | true | false | 52 | 2 | true | ZQ42I Ana, 57.4, false | hidden (none) | false | 298 / 342 |
| 6 | ZQ42I Atmos Rewards | false | false | 52 | 2 | true | ZQ42I Ben, 57.9, false | Silver, 37, false | false | 298 / 342 |
| 2 | ZQ42I Bank Points | true | true | 70 | 3 | true | ZQ42I Ana, 57.4, false | hidden (none) | false | 298 / 342 |
| 5 | ZQ42I Bank Points | true | true | 70.8 | 3 | true | ZQ42I Ben, 57.9, false | hidden (none) | false | 298 / 342 |
| 4 | ZQ42I Harbour Hotels | false | false | 64 | 2 | true | ZQ42I Ana, 52, true | Gold, 0, true | false | 298 / 342 |
| 7 | ZQ42I Harbour Hotels | true | false | 52 | 2 | true | ZQ42I Ben, 57.9, false | hidden (none) | false | 298 / 342 |
| 1 | ZQ42I Very Long Program Name Rewards Club International | true | false | 52 | 2 | true | ZQ42I Ana, 57.4, false | hidden (none) | false | 298 / 342 |

At 390 every row without a note is two text lines. Line two is always one line, and no age is
clipped. Rows with a number are 64 px and rows without are 52 px: the 28 px copy target sets line
two's height. The two rows with a note are three lines (70 px). Truncation happens in the stated
order. `Globalist` and the long fixture's tier truncate first. Only on the `ZQ42I Harbour Hotels ·
ZQ42I Ana` row (the long name with a number and a tier) is the tier at 0 px and the name truncated.
Short names are never truncated.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i7/`:
- `desktop-1470-table.png`
- `desktop-1470-copied.png`
- `desktop-1280-table.png`
- `desktop-1280-copied.png`
- `phone-390-table.png`
- `phone-390-copied.png`

The `warm-up-*` files are the discarded first load.

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyCopyNumber.tsx
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i7-travel-compact-rows/
```
`TravelBalancesTable.tsx` was not needed.

## A1 (Expires floor): NOT APPLIED — the requested grid cannot hold the phrases at these widths

Nothing in the tree was changed for A1. Before editing, the grid was measured in the browser (same
scratch harness, `travel-probe-i7a.mjs`, at 1470x900 and 1280x800 with the sidebar open; `next.config.ts`
patched for the run and restored, not in `git status`). The proposed template was applied to a live
row through `style.gridTemplateColumns` and read back with `getComputedStyle`, so these are the
browser's own track widths, not estimates.

- **Content width** of the table line: 960 px at both 1470 and 1280. The page's `max-w-5xl` (1024 px)
  minus `p-8` caps it, so a wider window does not help.
- **Phrase widths** (`text-sm`, one line, measured in the Expires cell's font):
  - `a certificate or credit expires in 30 days`: 252 px
  - `membership lapses in 30 days without activity`: 297 px
  - `the annual certificate has not arrived`: 234 px
  - the `Transfer past its usual delay` tag: 174 px
- **Program-name widths** (`font-medium text-sm`): `Aurora Stays` 84 px, `World of Hyatt` 94 px.
- **Current tracks:** `138.453px 152px 152px 120px 53.8438px 107.703px 32px 32px 32px 32px`
  (Program 138, Expires 108).
- **Proposed** `minmax(0,1.4fr) minmax(9.5rem,1.2fr) minmax(9.5rem,0.9fr) minmax(7.5rem,1fr)
  minmax(0,0.5fr) minmax(17rem,2fr) 2rem 2rem 2rem 2rem`:
  `20.625px 152px 152px 120px 7.375px 272px 32px 32px 32px 32px`. That is Program 21 px, so neither
  name would fit; Tier 7 px; and Expires 272 px, still short of the 297 px lapse phrase.

The arithmetic. The fixed parts are Member 152 + Balance 152 + Updated 120 + four 32 px icons 128 +
nine 12 px gaps 108 = 660 px, which leaves 300 px for Program, Tier and Expires together. The
longest phrase alone needs 297 px. So with the floors kept, no `DESKTOP_GRID` holds every phrase
untruncated and also shows a program name.

Options, none applied (each is outside "only DESKTOP_GRID"; the owner should pick):
1. Widen the /travel container (`TravelBoard.tsx` `max-w-5xl` to `max-w-7xl`). At 1470 the line would
   be about 1186 px, enough for Program 94+, Tier about 40 and Expires 297. At 1280 the main area is
   only about 996 px, still short by about 95 px.
2. Make the Expires text `text-xs`: the lapse phrase measures about 255 px. Combined with option 1,
   1470 has room to spare; 1280 is still about 50 px short.
3. Lower the Member, Balance or Updated floors. This brings back the 42i2 overflow and the 42i7 hidden
   name that those floors fixed.
4. Let only a row with a finding take two lines on desktop. Rows without a mark stay at 44 px.
5. Keep the current truncation (full phrase in the DOM and in `title`) and accept the ellipsis at 1280.

## A1 applied (owner chose option 1: a wider container and smaller Expires text)

This supersedes the "NOT APPLIED" note above, which stays as the record of why the grid alone could not
do it.

Changes:
- `components/TravelBoard.tsx`: `max-w-5xl` becomes `max-w-7xl` (the only change in that file).
- `components/LoyaltyMembershipLine.tsx`: the Expires cell is `sm:text-xs` (the finding phrase; the
  transfer tag was already `text-xs`). The phone is unchanged; it was already `text-xs` there.
- `DESKTOP_GRID` is re-balanced to `[minmax(0,1.4fr)_minmax(9.5rem,1.2fr)_minmax(9.5rem,0.9fr)_
  minmax(7.5rem,1fr)_minmax(0,0.6fr)_minmax(0,2.2fr)_2rem_2rem_2rem_2rem]`: Program 1.8fr to 1.4fr, Tier
  0.7fr to 0.6fr, Expires 1.4fr to 2.2fr. Member, Balance and Updated keep their floors.

Assertions added to T42i-U3:
- the exact desktop template;
- `sm:text-xs` on A's Expires cell;
- the board's root is `p-4 sm:p-8 max-w-7xl mx-auto`.

Mutation, applied by script, run, and restored byte-identical:
- `T42i-U3 M43`: Expires back to the old grid and size (`minmax(0,1.8fr)` Program, `minmax(0,0.7fr)` Tier, `minmax(0,1.4fr)` Expires, no `sm:text-xs`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`

Re-run after A1:

Check 1
```
exit=0
```
Lint
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
Check 3
```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  20:45:32
   Duration  9.28s (tests 62%, import 26%, transform 10%, worker 2%)

    Isolate  139 workers spawned · ~157ms startup each (spawn + environment, per file)
             at least ~2.97s faster with isolate: false — reuses workers across files instead of one per file
```
Check 4
```
0 477 0
dom=09
```
Check 6
```
exit=0
```
Live (after clearing `apps/web/.next/dev`), tags only:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
Check 9
```
$ git status --short
 M apps/web/components/LoyaltyCopyNumber.tsx
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/components/TravelBoard.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i7-travel-compact-rows/
```

### Browser (scratch harness `travel-shots-i7a.mjs`, sidebar open)

`next.config.ts` was patched for the run, restored from its copy, and is not in `git status`.
Fixtures add a `World of Hyatt` membership with a certificate 30 days out (so `a certificate or credit
expires in 30 days`), and an inactivity rule with a reading that makes `ZQ42I Atmos Rewards · ZQ42I Ana`
lapse in 30 days (`membership lapses in 30 days without activity`). The transfer tag is real.
`the annual certificate has not arrived` needs a ledger fee row, so that shape and the other three
were also measured by appending a span with the Expires classes into a live Expires cell (marked
"injected").

The `World of Hyatt` rows appear twice: the migrations' program catalog already holds a program of
that name, and the fixture's insert added a second one, so the membership insert matched both. This
is a fixture artifact and changes nothing measured.

**desktop-1470**: grid tracks `173.922px 152px 152px 124.219px 74.5469px 273.312px 32px 32px 32px 32px`; Expires cell 273 px; scrollWidth 1470 <= innerWidth 1470 -> true; copy still puts `ZQ42I00000042` on the clipboard (check icon true); console 2 lines, no hydration warning.

Program cells (clientWidth / scrollWidth px, untruncated):

| program | client | scroll | untruncated |
|---|---|---|---|
| Aurora Stays | 174 | 174 | true |
| Skyline Air | 174 | 174 | true |
| World of Hyatt | 174 | 174 | true |
| World of Hyatt | 174 | 174 | true |
| ZQ42I Atmos Rewards | 174 | 174 | true |
| ZQ42I Bank Points | 174 | 174 | true |
| ZQ42I Harbour Hotels | 174 | 174 | true |
| ZQ42I Very Long Program Name Rewards Club International | 174 | 390 | false |

Expires elements on the page (fixtures), then the four shapes injected into an Expires cell with the same classes:

| text | client | scroll | untruncated |
|---|---|---|---|
| a certificate or credit expires in 30 days | 273 | 273 | true |
| a certificate or credit expires in 30 days | 273 | 273 | true |
| membership lapses in 30 days without activity | 273 | 273 | true |
| a certificate or credit expires in 5 days | 273 | 273 | true |
| Transfer past its usual delay | 174 | 174 | true |
| (injected) a certificate or credit expires in 30 days | 273 | 273 | true |
| (injected) membership lapses in 30 days without activity | 273 | 273 | true |
| (injected) the annual certificate has not arrived | 273 | 273 | true |
| (injected) Transfer past its usual delay (tag) | 174 | 174 | true |

Row heights (px, text lines, note): 9: 44 / 1 / -, 11: 44 / 1 / -, 8: 44 / 1 / -, 10: 44 / 1 / -, 12: 44 / 1 / note, 13: 44 / 1 / note, 3: 44 / 1 / note, 6: 44 / 1 / -, 2: 44 / 1 / note, 5: 44 / 1 / note, 4: 44 / 1 / -, 7: 44 / 1 / -, 1: 44 / 1 / -

**desktop-1280**: grid tracks `112px 152px 152px 120px 48px 176px 32px 32px 32px 32px`; Expires cell 176 px; scrollWidth 1280 <= innerWidth 1280 -> true; copy still puts `ZQ42I00000042` on the clipboard (check icon true); console 2 lines, no hydration warning.

Program cells (clientWidth / scrollWidth px, untruncated):

| program | client | scroll | untruncated |
|---|---|---|---|
| Aurora Stays | 112 | 112 | true |
| Skyline Air | 112 | 112 | true |
| World of Hyatt | 112 | 112 | true |
| World of Hyatt | 112 | 112 | true |
| ZQ42I Atmos Rewards | 112 | 146 | false |
| ZQ42I Bank Points | 112 | 122 | false |
| ZQ42I Harbour Hotels | 112 | 142 | false |
| ZQ42I Very Long Program Name Rewards Club International | 112 | 390 | false |

Expires elements on the page (fixtures), then the four shapes injected into an Expires cell with the same classes:

| text | client | scroll | untruncated |
|---|---|---|---|
| a certificate or credit expires in 30 days | 176 | 215 | false |
| a certificate or credit expires in 30 days | 176 | 215 | false |
| membership lapses in 30 days without activity | 176 | 254 | false |
| a certificate or credit expires in 5 days | 176 | 208 | false |
| Transfer past its usual delay | 174 | 174 | true |
| (injected) a certificate or credit expires in 30 days | 176 | 215 | false |
| (injected) membership lapses in 30 days without activity | 176 | 254 | false |
| (injected) the annual certificate has not arrived | 176 | 200 | false |
| (injected) Transfer past its usual delay (tag) | 174 | 174 | true |

Row heights (px, text lines, note): 9: 44 / 1 / -, 11: 44 / 1 / -, 8: 44 / 1 / -, 10: 44 / 1 / -, 12: 44 / 1 / note, 13: 44 / 1 / note, 3: 44 / 1 / note, 6: 44 / 1 / -, 2: 44 / 1 / note, 5: 44 / 1 / note, 4: 44 / 1 / -, 7: 44 / 1 / -, 1: 44 / 1 / -

**phone-390**: grid tracks `104.797px 109.203px 32px 32px 32px`; Expires cell 182 px; scrollWidth 390 <= innerWidth 390 -> true; copy still puts `ZQ42I00000042` on the clipboard (check icon true); console 2 lines, no hydration warning.

Expires elements on the page (fixtures), then the four shapes injected into an Expires cell with the same classes:

| text | client | scroll | untruncated |
|---|---|---|---|
| a certificate or credit expires in 30 days | 182 | 215 | false |
| a certificate or credit expires in 30 days | 182 | 215 | false |
| membership lapses in 30 days without activity | 226 | 254 | false |
| a certificate or credit expires in 5 days | 182 | 208 | false |
| Transfer past its usual delay | 174 | 174 | true |
| (injected) a certificate or credit expires in 30 days | 182 | 215 | false |
| (injected) membership lapses in 30 days without activity | 182 | 254 | false |
| (injected) the annual certificate has not arrived | 182 | 200 | false |
| (injected) Transfer past its usual delay (tag) | 174 | 174 | true |

Row heights (px, text lines, note): 9: 64 / 2 / -, 11: 52 / 2 / -, 8: 64 / 2 / -, 10: 64 / 2 / -, 12: 70 / 3 / note, 13: 70 / 3 / note, 3: 70 / 3 / note, 6: 52 / 2 / -, 2: 70 / 3 / note, 5: 70.8 / 3 / note, 4: 64 / 2 / -, 7: 52 / 2 / -, 1: 52 / 2 / -

Results:
- **1470:** every Expires shape is untruncated (the Expires cell is 273 px; the longest phrase is 254
  px at `text-xs`). Program is 174 px, so `Aurora Stays` and `World of Hyatt` fit untruncated (only the
  deliberately long `ZQ42I Very Long Program Name Rewards Club International` truncates). Every row is
  44 px and one line.
- **1280:** the Expires cell is 176 px. The three finding shapes truncate (215, 254 and 200 px of
  text); the transfer tag (174 px) fits. Program is 112 px: `Aurora Stays`, `Skyline Air` and `World of
  Hyatt` fit, and the longer `ZQ42I …` names truncate. Every row is still 44 px and one line.
- **390:** unchanged from before A1. Rows without a note are two text lines (52 or 64 px), rows with a
  note three (70 px), and there is no horizontal scroll. The phone note was already truncated in
  `text-xs` before A1.

Screenshots (not committed):
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i7a/desktop-1470-table.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i7a/desktop-1280-table.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i7a/phone-390-table.png`

The `-copied` shots of the same run are in the same directory.
