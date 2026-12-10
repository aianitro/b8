# EVIDENCE — P8-42i12-travel-no-row-expansion

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `35adbf4`; the working tree is uncommitted.
Checks were run from the repo root on the final tree. Outputs are verbatim, except two cuts. The
whole-suite integration run is cut to its counting line and `dom=`. The live gift-surface run is cut to
its per-step verdicts plus its final lines. All data is fabricated (`ZQ42I`, `ZQ42A` and the scratch
seed).

## What changed

**`components/LoyaltyMembershipLine.tsx`**

- Removed:
  - the expand toggle (the chevron `button` with `aria-expanded`, `aria-controls` and
    `aria-label="Details"`);
  - the `hidden` section that held `LoyaltyRowExpansion`;
  - the `open` state and the `useId` id.
- The props `program`, `fromMail` and `ruleMonths` are gone; they fed only the section.
- The grids lost their last 2rem column:
  - desktop `…_2rem_2rem_2rem`: certificate column 7, card 8, camera 9;
  - phone `[minmax(0,1fr)_auto_2rem_2rem]`, or with a certificate `[…_2rem_2rem_2rem]`;
  - the phone column starts lost the toggle entry.
- The header comment says the row has no expandable section, and lists what is no longer editable
  from /travel.

**`components/TravelBalancesTable.tsx`.** The `programOf`, `monthsOf` and `fromMail` maps and the
three props they fed are removed. `cardChoices` stays because the card popup uses it.

**Deleted (D2):**
- `LoyaltyRowExpansion.tsx`
- `LoyaltyMembershipDetails.tsx` (the number, tier and name editors, and the confirmed "Remove number")
- `LoyaltyInactivityRule.tsx`
- `LoyaltyProgramEdit.tsx`
- `LoyaltyFromMailLine.tsx`
- `LoyaltyBalanceEditor.tsx`

`LoyaltyInlineText.tsx` stays; the certificates list uses it. Routes, stores, contracts, loaders and
`lib/loyaltyAlertClient.ts` are untouched.

**`components/LoyaltyInlineBalance.tsx`.** Comment only. It named `LoyaltyBalanceEditor` and "the opened
row keeps `Enter a new balance`", and both are gone. No code changed.

**`scripts/gifts-surface-check.mjs`.** Narrowing only (D5). The route checks are unchanged.
- **H15 and H16.** These read the shared fixture `lib/fixtures/loyalty-read/cases.json`. The script now
  drops two phrases from the fixture's `expectText`: `Expires ` and `From mail: free night, expires `.
  Both were drawn only by `LoyaltyFromMailLine` in the section. It adds `From mail: ` to `expectAbsent`,
  so the removal is checked over HTTP. The fixture file itself is not edited, because the reading tests
  share it.
- **H22.** The line `/travel lacks the typed rule in the row` (it expected `24 months without
  activity`) became an absence check. The page must not show `24 months without activity` or
  `Months without activity`. The rule route is still set (200, months 24) and cleared (200, 200). The
  pass sentence was reworded to match.

## Tests edited (D4), each with its reason

No test file and no `it` was removed, so the counts are unchanged: **139 files, 1512 tests**.

**`lib/loyaltyNits.test.ts`: T42a2-U1, U2 and U3 rewritten.** They protected the member-number editor
in `LoyaltyMembershipDetails.tsx`: an empty save sends nothing, a confirmed "Remove number" is the only
null sender, and the tier and name editors keep their blank-save behaviour. That editor no longer
exists. They now assert:
- **U1.** No file under `components/` or `app/travel/` sends `memberNumber`, except the add form's
  create body (`LoyaltyAddPanel.tsx`, `POST /api/v1/loyalty/memberships`). Nothing sends it in a PATCH.
- **U2.** There is no `memberNumber: null`, no "Remove number" control, and `/member-number` appears
  only in `LoyaltyCopyNumber.tsx`.
- **U3.** No inline editor is labelled `member number`, `tier` or `member name`. `startEmpty` has no
  user. `LoyaltyInlineText` keeps its options.

Each checker also runs against fabricated violating sources and a clean one.

**DEVIATION from D4's wording.** D4 says "no component … sends `memberNumber` at all". The add form
still sends `memberNumber` when it creates a membership, and the test allows exactly that one key, in
that file, in that create body. Removing it would drop a number field from the add form, which is
outside this task's scope. If the owner meant that too, it is a separate change.

The rule that only `LoyaltyCopyNumber.tsx` names `/member-number` is kept, in `lib/loyalty.test.ts`
line 478 and following (unchanged) and in U2 above.

**`lib/loyalty.test.ts`: T42a-U9, the balance-edit block.** It read `components/LoyaltyBalanceEditor.tsx`,
which is deleted. It now asserts:
- that file is absent;
- the in-place editor `LoyaltyInlineBalance.tsx` is the typed POST to `/observations`, with source
  `typed` only and its as-of date from `localIsoDate()`;
- the existing no PATCH or PUT of observations sweep.

**`lib/loyaltyScreenshotUi.test.ts`.**
- `DUE` pointed at the deleted `LoyaltyRowExpansion.tsx`. It now points at `LoyaltyMembershipLine.tsx`,
  which U12 reads together with the capture form. U12's assertions are unchanged.
- **T42d-U13.** The reason sentence "The inbox is not bringing balances for this program." lived only
  in the section. The test now asserts that no component contains it. The dot assertion and the queue
  wording assertions are unchanged. The test title was reworded.

**`lib/loyaltyAlertsUi.test.ts`: T42g-U4.** It asserted the rule form in every row's section (`Save
rule` ×3, `No inactivity rule`, `24 months without activity`) and the finding details in the section
(`Expected by`, `Due`, `Last activity`, the instrument description canary). It now asserts that all of
those are absent from the rendered page. The rule form's file and the row expansion must not exist,
and no component may carry the rule-form words or `Last activity`. The finding phrases on the rows, the
card, the client and the wiring are unchanged. The title was reworded.

**`lib/loyaltyBalancesUi.test.ts`.**
- `cellsOf` is now the whole row, since there is no hidden section to cut at. `expansionOf` is removed.
- **U2 (d).** The reason sentence is now asserted absent from the page; before, it was asserted once in
  D's section.
- **U2.** The desktop grid string lost one `_2rem`.
- **U4** was rewritten. Every row and the page must contain none of these:
  - `aria-expanded`;
  - `aria-label="Details"`, or a `Details` text;
  - `hidden=""`;
  - `Remove number`, `No number`, `Enter a new balance`;
  - `Months without activity`, `Save rule`, `Clear rule`, `No inactivity rule`;
  - `Program name`, `Program kind`, `Default unit`, `Names the import accepts`;
  - the reason sentence, `From mail: `, `Last activity`, `Expected by`, `months without activity`.

  It still asserts one screenshot control per row. The six deleted components must be absent from disk
  and imported by no non-test source under `components/`, `app/` or `lib/`.
- The section-only checks were removed or turned into absence checks:
  - the member-number editor in the section;
  - nothing about a card in the opened row;
  - `From mail` in E's section;
  - the rule months per row;
  - the finding details.
- The certificate dialog still names `ZQ42I Spa Credit`.
- Phone column templates: `[…_auto_2rem_2rem]` without a certificate and `[…_auto_2rem_2rem_2rem]` with
  one.

**`lib/loyaltyReadUi.test.ts`: T42c2-U6.** This file is **not** in the ITEM's named list. It required
the `LoyaltyFromMailLine` wording to be present in some page file:
- `Expires `
- the unit words (`points`, `miles`, `nights`, `usd`, `status`, `something else`)
- `From mail: `, `free night`, `companion fare`, `travel credit`, `, expires `, `, no expiry stated`

It failed once that file was deleted. That block of phrases is removed from `PHRASES`, with a comment.
Nothing else in the file changed.

**`app/api/v1/loyalty/loyaltyAlertRule.test.ts`** is unchanged and passing (Check 4).

## Mutations (script `mut12.sh` in the scratchpad: apply, run, restore, prove byte-identical)

```
== M1 chevron left in a row
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 8ms
      Tests  1 failed | 2 passed (3)
== M2 a deleted control still rendered (Remove number / Enter a new balance)
     × T42a2-U2: nothing can erase a member number: no null sender, no "Remove number", and the full-number route named by the copy action alone 70ms
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 8ms
      Tests  2 failed | 4 passed (6)
== M3 a component still sending memberNumber
     × T42a2-U1: no page file sends memberNumber except the add form that creates a membership 126ms
     × T42a2-U2: nothing can erase a member number: no null sender, no "Remove number", and the full-number route named by the copy action alone 69ms
      Tests  2 failed | 1 passed (3)
== M4 a deleted component back on disk (the rule form)
     × T42g-U4: each finding on its own row, no rule form on the page, the card, the client and the wiring 44ms
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 47ms
      Tests  2 failed | 3 passed (5)
== M5 a deleted component still imported (a type-only import, so the build still compiles)
1
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 18ms
      Tests  1 failed | 2 passed (3)
REVERTED byte-identical
```

(M1 to M3 are the three the ITEM asks for. M4 and M5 cover "a deleted component is not imported
anywhere". The type-only import in M5 has `@ts-expect-error`, so only the test, not tsc, can catch it.)

## Check 1 (tsc)
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```
## Check 2 (lint)
```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
5 warnings, the same as before. None is in a file this task touched.
## Check 3 (npm test)
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  13:59:55
   Duration  8.44s (tests 59%, import 25%, transform 15%, worker 2%)

    Isolate  139 workers spawned · ~142ms startup each (spawn + environment, per file)
             at least ~2.67s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (integration)
Whole integration suite (P8-42i block #4, scratchpad `c4.sh`): N = 477.
```
0 477 0
dom=10
```
The untouched inactivity-route test:
```
$ (cd apps/web && DATABASE_URL=postgresql://localhost/b8_p42a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyAlertRule.test.ts 2>&1 | tail -6); git diff --quiet -- apps/web/app/api/v1/loyalty/loyaltyAlertRule.test.ts && echo "loyaltyAlertRule.test.ts unchanged"

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  14:01:28
   Duration  773ms (tests 38%, import 36%, transform 25%, setup 1%)

loyaltyAlertRule.test.ts unchanged
```
## Check 5 (unit, the edited files)
```
$ (cd apps/web && npx vitest run lib/loyaltyBalancesUi.test.ts lib/loyaltyNits.test.ts lib/loyaltyAlertsUi.test.ts lib/loyaltyScreenshotUi.test.ts lib/loyalty.test.ts lib/loyaltyReadUi.test.ts 2>&1 | tail -6)

 Test Files  6 passed (6)
      Tests  19 passed (19)
   Start at  14:04:38
   Duration  1.01s (tests 40%, transform 32%, import 28%, worker 1%)
```
## Check 6 (gift-surface script: syntax and live run)
`apps/web/.next/dev` was cleared before the run. The script uses its own database (`b8_gifts_check`)
and port. The narrowed checks are H15, H16 and H22, listed above. They are narrowed, not skipped: the
set is still `OK H1-H22`.

The first live run on this tree, before any narrowing, failed at `H15 FAIL /travel lacks "Expires " for
the owner`. That is what the narrowing addresses.
```
$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"
exit=0
$ node apps/web/scripts/gifts-surface-check.mjs  (live; per-step verdicts cut to 12 characters)
H1 PASS 22 p
H2 PASS 22 p
H3 PASS the 
H4 PASS with
H5 PASS reci
H6 PASS merc
H7 PASS 24 a
H8 PASS dev-
H9 PASS RSC:
H10 PASS giv
H11 PASS /tr
H12 PASS bot
H13 PASS bot
H14 PASS bot
H15 PASS bot
H16 PASS bot
H17 PASS bot
H18 PASS bot
H19 PASS bot
H20 PASS bot
H21 PASS bot
H22 PASS bot
OK H1-H22
exit 0
```
## Check 7 (build)
```
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
## P8-42i block #8
```
apps/web/lib/loyaltyAlertsUi.test.ts: hunk 12-12 outside the allowed ranges
FAIL apps/web/lib/loyaltyAlertsUi.test.ts
apps/web/lib/loyaltyScreenshotUi.test.ts: hunk 8-8 outside the allowed ranges
FAIL apps/web/lib/loyaltyScreenshotUi.test.ts
apps/web/lib/loyalty.test.ts: hunk 498-500 outside the allowed ranges
apps/web/lib/loyalty.test.ts: hunk 502-502 outside the allowed ranges
apps/web/lib/loyalty.test.ts: hunk 507-507 outside the allowed ranges
apps/web/lib/loyalty.test.ts: hunk 509-509 outside the allowed ranges
FAIL apps/web/lib/loyalty.test.ts
apps/web/lib/loyaltyNits.test.ts: hunk 1-3 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 5-11 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 13-15 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 40-40 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 42-42 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 46-158 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 160-177 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 182-234 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 236-238 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 240-251 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 252-252 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 254-272 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 274-287 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 290-295 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 297-337 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 339-351 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 356-419 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 424-431 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 433-433 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 436-438 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 441-455 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 457-458 outside the allowed ranges
apps/web/lib/loyaltyNits.test.ts: hunk 462-471 outside the allowed ranges
FAIL apps/web/lib/loyaltyNits.test.ts
apps/web/lib/loyaltyReadUi.test.ts: hunk 55-56 outside the allowed ranges
FAIL apps/web/lib/loyaltyReadUi.test.ts
done
```
These hunks are outside P8-42i's pinned ranges. Each one is this task's absence rewrite of a test that
pinned the removed section:
- **`loyaltyAlertsUi.test.ts` line 12.** `readdirSync` was added to the import, for the new sweep over
  components.
- **`loyaltyScreenshotUi.test.ts` line 8.** The same `readdirSync` import, for U13's sweep.
- **`loyalty.test.ts` lines 498 to 509.** The `LoyaltyBalanceEditor` block became the
  `LoyaltyInlineBalance` block (D4).
- **`loyaltyNits.test.ts`, the whole file.** U1 to U3 were replaced, as D4 asks.
- **`loyaltyReadUi.test.ts` lines 55 and 56.** The `LoyaltyFromMailLine` phrases were dropped.

The block itself ends with `done`.
## P8-42i block #10
```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i12.mjs`). It used
its own `b8_screens` database, dropped afterwards, and fabricated data. `apps/web/.next/dev` was
cleared first. `next.config.ts` was patched for the run (`distDir` from `B8_DIST_DIR`,
`allowedDevOrigins`), restored from its copy, and is not in `git status`.

| size | rows | row heights px | actions left px (certificate / card / camera, every row) | expand toggles / hidden sections | removed words in page text | scroll width <= viewport | copy (clipboard after tap) | full number in HTML | card dialog: open, Escape, backdrop (focus back on icon) | certificate dialog: same | inline edit: focused, row height, new readings, DB row, shown | console |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop-1470 | 11 | 44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44 | 1318 / 1362 / 1406 | 0 / 0 | [] | true (1470/1470) | the fabricated number (`AURORA0005536`) | false | true at [479, 991], false (true), false (true) | true at [479, 991], false (true), false (true) | true, 44 px, 1, DB row is today, source typed, value equal to what was typed: true; the cell shows the typed value: true | 4 lines, 0 hydration warnings |
| phone-390 | 11 | 64, 52, 64, 64, 52, 52, 70, 71, 64, 52, 52 | 254 / 298 / 342 | 0 / 0 | [] | true (390/390) | the fabricated number (`AURORA0005536`) | false | true at [16, 374], false (true), false (true) | true at [16, 374], false (true), false (true) | true, 64 px, 1, DB row is today, source typed, value equal to what was typed: true; the cell shows the typed value: true | 2 lines, 0 hydration warnings |

The phone heights are the same 52 to 71 px as before this change. Without the chevron column, the
phone actions now sit flush right: camera at 342 px, card at 298 px, certificate at 254 px.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i12/`:
`desktop-1470-table.png`, `desktop-1470-card-dialog-open.png`,
`desktop-1470-certificate-dialog-open.png`, `desktop-1470-editor-open.png`,
`desktop-1470-after-save.png`, `phone-390-table.png`, `phone-390-card-dialog-open.png`,
`phone-390-certificate-dialog-open.png`, `phone-390-editor-open.png`, `phone-390-after-save.png`.

## Check 9 (scope)
```
$ git status --short
 D apps/web/components/LoyaltyBalanceEditor.tsx
 D apps/web/components/LoyaltyFromMailLine.tsx
 D apps/web/components/LoyaltyInactivityRule.tsx
 M apps/web/components/LoyaltyInlineBalance.tsx
 D apps/web/components/LoyaltyMembershipDetails.tsx
 M apps/web/components/LoyaltyMembershipLine.tsx
 D apps/web/components/LoyaltyProgramEdit.tsx
 D apps/web/components/LoyaltyRowExpansion.tsx
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/lib/loyalty.test.ts
 M apps/web/lib/loyaltyAlertsUi.test.ts
 M apps/web/lib/loyaltyBalancesUi.test.ts
 M apps/web/lib/loyaltyNits.test.ts
 M apps/web/lib/loyaltyReadUi.test.ts
 M apps/web/lib/loyaltyScreenshotUi.test.ts
 M apps/web/scripts/gifts-surface-check.mjs
?? plan/tasks/P8-42i12-travel-no-row-expansion/
```
Every path is in the ITEM's list, with two exceptions, both listed under Tests:
- `apps/web/lib/loyaltyReadUi.test.ts`: a test file not named in the ITEM.
- `components/LoyaltyInlineBalance.tsx`: under `components/`, but the change is a comment only.

Not changed, and left as a nit: the header comment of `components/LoyaltyCardPopup.tsx` (line 5) still
says "the opened row says nothing about a card". It is accurate in effect, but it is stale wording.
