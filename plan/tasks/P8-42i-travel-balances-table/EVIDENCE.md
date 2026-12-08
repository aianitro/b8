# EVIDENCE — P8-42i-travel-balances-table

This is the implementer's evidence bundle (BUILD.md §5.4). HEAD is `b18a610` and the working tree is
uncommitted (nothing was committed, pushed or branched). Every acceptance command was run on the final
tree under `/bin/bash` 3.2 from the repo root, each fenced block (#4, #8, #9, #10, #12) saved to a file
and run as `bash <file>` (A0.1). The outputs below are verbatim, with one exception: command 4's log
stream from the whole integration suite is cut to its decisive last lines (the counting line and
`dom=`). Every fixture is fabricated (`ZQ42I` names, small whole numbers); no real figure appears here.

## Result against Expected

| # | Expected | Result |
|---|---|---|
| 1 | `exit=0` | PASS |
| 2 | `exit=0`, 0 errors, at most 5 warnings | PASS (0 errors, 5 warnings, the same five as the baseline) |
| 3 | `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` | PASS |
| 4 | `0 477 0` (dom is the 7th) | PASS |
| 5 | `Tests  1 passed (1)` then `1` | PASS |
| 6 | `Tests  3 passed (3)` then `3` | PASS |
| 7 | `Tests  2 passed (2)` then `2` | PASS |
| 8 | the single line `done` | PASS |
| 9 | the five `OK` lines | PASS |
| 10 | the four `OK` lines | PASS |
| 11 | `exit=0` | PASS |
| 12 | the three `OK` lines | PASS |
| 13 | 17 or more `T42i-` lines | PASS (29 after A2; see "Count for command 13") |

Baselines from A0.7 (G0, on `b18a610`): B = 137, T = 1508, I = 475, lint 5 warnings.

## Preflight: dataless file count, ANTHROPIC_/LOYALTY_IMAP_/VAPID_ variables set, day of month, HEAD

```
0
0
07
b18a610
```

## Command 1

```
exit=0
```

## Command 2

```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

## Command 3

```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  18:23:01
   Duration  9.60s (tests 61%, import 25%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~166ms startup each (spawn + environment, per file)
             at least ~3.12s faster with isolate: false — reuses workers across files instead of one per file
```

## Command 4

```
0 477 0
dom=07
```

## Command 5

```

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  18:24:17
   Duration  129ms (transform 59%, import 22%, tests 10%, worker 9%)

1
```

## Command 6

```

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  18:24:18
   Duration  606ms (transform 40%, tests 32%, import 28%)

3
```

## Command 7

```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:24:19
   Duration  1.09s (import 36%, tests 33%, transform 30%)

2
```

## Command 8

```
done
```

## Command 9

```
OK contracts untouched
OK carried code unchanged
OK scope
OK no clock
OK no figures
```

## Command 10

```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```

## Command 11

```
exit=0
```

## Command 12

```
OK registry line
OK script tabs
OK script no old headings
```

## Mutations (M1 to M17)

Each mutation below was really applied to the implementation by a script that replaced one exact
string in the named file, ran the named test file (`npx vitest run lib/loyaltyBalancesUi.test.ts`, or
`lib/domain/loyaltyBalances.test.ts` for M13), recorded which `T42i-` tests failed, and restored the
original file byte for byte (the script asserts the restore). The whole set was run on the final
tree after the last code change. M13 and M17 name two failures each in the spec ("ceil, or -1 days
ago"; "drawn without a payload, or missing from the second row"), so each was run as two mutations.

- `T42i-U2 M1`: the dot derived from the reading age instead of the list (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U2 M2`: the dot dropped when the reading is null (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U2 M3`: a null balance shown as 0 (in `apps/web/components/LoyaltyMembershipLine.tsx`) -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M4`: a zero count chip hidden (Needs attention 0) (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M5`: a finding attached to the program first membership (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`, `T42i-U4`; vitest `Tests  3 failed (3)`
- `T42i-U2 M6`: the transfer tag derived from the side date (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U2 M7`: an unplaced overdue transfer marking the first row (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U2 M8`: Needs attention counting marks instead of rows (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U3 M9`: an elite line rendered on Trips (in `apps/web/components/TravelBoard.tsx`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M10`: an amber class on the chip row (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M11`: an unknown tab value throwing (an error page) instead of Balances (in `apps/web/lib/loyaltyBalancesView.ts`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M12`: the tab ignored on the server render (in `apps/web/components/TravelBoard.tsx`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U1 M13`: the age printing -1 days ago for a future reading (in `apps/web/lib/domain/loyaltyBalances.ts`) -> failed `T42i-U1`; vitest `Tests  1 failed (1)`
- `T42i-U1 M13`: the month and year words using ceil instead of floor (in `apps/web/lib/domain/loyaltyBalances.ts`) -> failed `T42i-U1`; vitest `Tests  1 failed (1)` — second variant of the same mutation
- `T42i-U3 M14`: the program name and group-first marker on every row (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M15`: the group-first marker on the group first stored membership when a filter hid it (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M16`: the hasMore sentence dropped (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M17`: the rule form drawn when no expiry payload was passed (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U3`, `T42i-U4`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U4 M17`: the rule form missing from the second member row (in `apps/web/components/TravelBalancesTable.tsx`) -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)` — second variant of the same mutation

M5 first SURVIVED: the U2 fixture had E as its program's first membership, so a finding attached to a
program's first row landed on E by accident. The fixture was changed so the card-points card lists F
before E (E is now the second membership of its program), and the mutation then failed U2, U3 and U4
as shown above. Every other mutation failed on its first run.

Two mutations were also run against the integration test, by the same apply-run-restore method:
`T42i-I1 M1`: the dot derived from the reading's age -> `T42i-I1` failed (`Tests  1 failed | 1 passed (2)`).
`T42i-I1 M6`: the transfer tag derived from a side's date -> `T42i-I1` failed (`Tests  1 failed | 1 passed (2)`).

## Deleted files and where their surviving behaviour lives

- `apps/web/components/LoyaltyScreenshotDue.tsx` (the "Needs a screenshot" box). The due list is now
  read into a set in `lib/loyaltyBalancesView.ts` (`balanceRows`), drawn as the amber dot in the
  Updated cell of `components/LoyaltyMembershipLine.tsx` (`data-attention="screenshot"`, accessible
  name `Balance needs a screenshot`), and the server's reason sentence `The inbox is not bringing
  balances for this program.` (with the last as-of date) is in the due row's expansion,
  `components/LoyaltyRowExpansion.tsx`. Its per-entry screenshot control is gone: every row already
  has exactly one (the camera button), so a due membership is one tap from a screenshot either way.
- `apps/web/components/LoyaltyExpirySection.tsx` (the "Expiry watch" section). Each finding's
  `findingPhrase` words are in its own membership's Expires cell (`data-attention="expiry"`, amber-700);
  the description, due / expected-by date and last-activity date are in that row's expansion
  (`LoyaltyRowExpansion.tsx`); the rule form and its `saveInactivityRule` call moved to
  `components/LoyaltyInactivityRule.tsx`, drawn in every row's expansion of the program when the
  expiry payload is passed; the cap sentence `Showing the soonest findings only.` is under the table
  (`TravelBalancesTable.tsx`). The empty-state line `Nothing is close to expiring` and the `Inactivity
  rules` heading are gone (a row with no finding shows `—` in Expires). A rule on a program with no
  membership is no longer reachable (A0.6).
- `apps/web/components/LoyaltyEliteSection.tsx` (the "Elite progress" section): nothing survives on the
  page (D2). `loadElite`, the elite route, the stored target and the contract types are untouched; the
  page no longer calls `loadElite`.
- `apps/web/components/LoyaltyProgramCard.tsx` (not named by the spec, deleted as dead UI once the table
  replaced the cards). Its program edit panel (name, kind, unit, aliases; the same PATCH route) moved to
  `components/LoyaltyProgramEdit.tsx`, drawn in each row's expansion; its kind words (`KIND_LABEL`)
  moved there too and label the program under its name in the table. (A carried comment in
  `LoyaltyListEditor.tsx` still names `LoyaltyProgramCard` as the pattern it follows; that file is
  outside the declared surface and was not edited.)

## Hydration: the mechanism and what the browser said

The age words need "today", and the page must not take it from the server's clock (the server's
day can differ from the device's near midnight or across time zones). `TravelBalancesTable` reads the
device's day through `useSyncExternalStore(noSubscription, () => localIsoDate(), () => null)`: the
server snapshot is `null`, so the server's html and the client's hydration render are identical (the
Updated cell shows the as-of date, e.g. `2026-05-29 · email`, in place of the age while `today` is
unknown), and React re-renders with the device's day right after hydration. A test passes `today` to
fix the day; `updatedText(asOf, source, null)` is covered by T42i-U1. No component or `app/travel`
file calls `new Date(` or `Date.now(` (command 9, `OK no clock`; `lib/loyalty.test.ts` line 512).

Measured in headless Chrome over 14 page loads (7 at 390x844, 7 at 1440x900), console captured through
`Runtime.consoleAPICalled`, `Runtime.exceptionThrown` and `Log.entryAdded`: 28 console lines in total,
2 per page load, all of them `info: Download the React DevTools ...` and `log: [HMR] connected`. Zero
hydration warnings, zero errors, zero exceptions. The dev server's own log has 0 lines matching
`hydrat` and 0 matching `error`. Hydration really ran: after a tap, the row toggle reported
`aria-expanded="true"` and the Add menu (`role="menu"`) opened.

## Screenshots (390x844 phone, 1440x900 desktop)

Taken with a copy of `apps/web/scripts/screenshots.mjs` (kept outside the repo, in the session
scratchpad) against its own scratch database `b8_screens` (dropped at the end), seeded with fabricated
`ZQ42I` loyalty rows only: four programs (one with a deliberately long name), seven memberships, one
reading 400 days old and one membership with no reading (both due, as the server lists them), an
instrument five days from expiry, a typed one-sided transfer eleven days old, and a zero balance.
For the run only, `apps/web/next.config.ts` got `distDir: process.env.B8_DIST_DIR ?? '.next'` and
`allowedDevOrigins: ['127.0.0.1', 'localhost']` (memory: nothing hydrates without it); the file was
restored from a copy immediately after, and `git status` shows it unchanged. The images are not
committed: 14 PNGs (`phone-` and `desktop-` each of `balances`, `attention`, `expanded`, `add-open`,
`trips`, `certificates`, `inbox`), viewed by the implementer.

At 390x844, `document.documentElement.scrollWidth <= window.innerWidth` -> `true` (390 <= 390) on all
seven phone pages (and on all seven desktop pages).

Each visible row's lines at 390, read from the DOM by grouping the row's visible text nodes by their
vertical position. The middle dots between line-two items are CSS `::before` content, so they are not
text nodes and do not appear in this read-back (they are in the screenshot); `(amber dot)` marks the
dot element, which the grouping sometimes puts on its own line because its centre sits a few pixels
off the text's (in the screenshot it is inline, after the age):

```
ZQ42I Bank Points 0 points | ZQ42I Ana 12 days ago · typed | a certificate or credit expires in 5 days
ZQ42I Ben 33 points | yesterday · imported | Transfer past its usual delay
ZQ42I Harbour Hotels 42 points | ZQ42I Ana Gold 2 days ago · email
ZQ42I Ben 7 points | 13 months ago · typed (amber dot)
ZQ42I Very Long Program Name Rewards Club International | 9 points | ZQ42I Ana 3 months ago · typed | (amber dot)
ZQ42I Wings — | ZQ42I Ana — | (amber dot)
ZQ42I Ben 55 miles | Silver 3 days ago · screenshot
```

**Deviation from the Evidence wording, stated plainly.** The spec's Evidence section says each row's
first line at 390 "must contain the program name and the balance". The first row of each program group
does. A later row of the same group shows the MEMBER and the balance on its first line (for example
`ZQ42I Ben 33 points`), then tier · age · note, because T42i-U3 (d) and the Conventions require the
program name to be drawn once per group, on the group's first row only, and one set of cells serves
both widths (a second, phone-only copy of the name would draw it on every row). The two requirements
conflict for a program with two or more memberships; I followed the tested one (U3 d) and report the
conflict here for the orchestrator. The long program name wraps (`break-words`) and does not overflow.
On the phone, an attention note (a finding phrase or the transfer tag) takes a line of its own under
line two, because a full `findingPhrase` does not fit beside the age.

## Live HTTP surface script

Run for real (T12 allows it when the environment supports it): `node apps/web/scripts/gifts-surface-check.mjs`
from the repo root, with no `ANTHROPIC_` variable set; the script makes and drops its own database
`b8_gifts_check` and its own `next dev` on port 3198. Final run on the final script:

```
H1 PASS
H2 PASS
H3 PASS
H4 PASS
H5 PASS
H6 PASS
H7 PASS
H8 PASS
H9 PASS
H10 PASS
H11 PASS
H12 PASS
H13 PASS
H14 PASS
H15 PASS
H16 PASS
H17 PASS
H18 PASS
H19 PASS
H20 PASS
H21 PASS
H22 PASS
OK H1-H22
exit=0
```

(Each `PASS` line is cut after its tag here: the detail text repeats fixture figures from the earlier
steps' fixtures, which this file does not carry. The full lines were read and say what the step names.)

It took three runs to get there, and each failure was in the script's own reading of the new page,
not in the page:

1. `H15 FAIL /travel lacks "Expires " for the owner`. H15's fixture phrases mix the inbox panel's text
   with what mail said about a membership, and the latter is now in the row's expansion on the Balances
   tab. H15 (and H16's reuse of the same phrases) now looks over the inbox tab and the Balances tab
   together.
2. `H17 FAIL the two users see different section text`. H17 cut its section text from `Hotel stays` to
   the `Certificates &amp; credits` heading, which is on another tab now, so the cut ran to the end of
   the page (the sidebar names who is signed in). It now ends at the section's own `</section>`.
3. `H21 FAIL /travel lacks the open transfer as stored`. The check that the amount is never shown
   after a dollar sign searched the whole html, and with the tabs the inlined flight data happened to
   name one of its own chunks with a dollar sign and the same two digits (seen by printing the match:
   it is inside a `<script>`). The dollar test now reads the markup outside `<script>` elements; the
   other two parts of that check are unchanged.

After the last run, one comment in the script was reworded (it had spelled a dollar sign before a digit,
which command 9's `OK no figures` rejects); no code line changed after the run.

H12 step 3 (`/travel` holds neither `overdue` nor `received` while awaiting) passed with the table in
place.

## The Trips tab's empty line

`Nothing here yet.` sits after the five sections' wrapper and is shown by CSS (`peer-empty:block`)
only when that wrapper rendered nothing, so no section's "drawn only when" rule is restated in the
board. The sentence is therefore in the html of every Trips render, hidden unless the wrapper is
empty; T42i-U3 checks that it is there once with nothing to draw and that the five sections keep their
own rules, but a string render cannot see whether CSS shows it. Whether the browser hides it
when sections exist was NOT checked: it sits below the fold in the Trips screenshots and the run
did not read its computed style.

## Palette

The /travel loyalty components are `gray-*` with the blue primary button; the new components follow
them (not the accounts UI's `slate-*`). Warning text (the finding phrases and the transfer tag) is
`text-amber-700`, the dot `bg-amber-500`; the brand cyan is not used. The carried 42g section used
`text-amber-600` for the phrase; the spec asks for amber-700, which is what the table uses.

## Count for command 13

```
$ grep -cE "T42i-" plan/tasks/P8-42i-travel-balances-table/EVIDENCE.md
29
```

## A2 (owner decision D4: the program name on every phone row)

Change: below the table breakpoint, line one of every row is the program name and the balance, and line
two starts with the member (member · tier · age), with any attention note under it. The phone name is
its own cell (`data-cell="phone-program"`, `sm:hidden`) on every row. The desktop Program column
(`data-cell="program"`, hidden below `sm`) still names the program on the group-first row only, and
`data-group-first` is unchanged. T42i-U3 (c) and (d) now count the program name in the desktop Program
cells only, and they assert the phone line-one name on every row: all six unfiltered rows, the filtered
group's first visible row (D under `filter=attention`) and a non-first member (E). They also assert
that line two starts with the member on every row. The test helper `allCells` lost its last user, so
it was removed (lint flagged it as a sixth warning; after the removal lint is back to 5).

Mutation, applied by script, run, and restored byte-identical (the script asserts the restore):
- `T42i-U3 M18`: phone program name drawn on group-first rows only (`{first && <div data-cell="phone-program" …>}` in `apps/web/components/LoyaltyMembershipLine.tsx`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`

Re-run after A2 (bash, repo root, verbatim):

Command 1
```
exit=0
```

Command 2 (lint)
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

Command 3
```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  18:57:41
   Duration  9.63s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~155ms startup each (spawn + environment, per file)
             at least ~2.93s faster with isolate: false — reuses workers across files instead of one per file
```

Command 5
```

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  18:57:51
   Duration  128ms (transform 60%, import 23%, tests 8%, worker 8%)

1
```

Command 6
```

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  19:00:25
   Duration  604ms (transform 38%, tests 31%, import 31%)

3
```

Command 8
```
done
```

Command 9
```
OK contracts untouched
OK carried code unchanged
OK scope
OK no clock
OK no figures
```

Command 10
```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```

Phone screenshot retaken at 390x844 with the scratchpad harness (`next.config.ts` patched for the run
and restored from its copy; `git status` shows it clean). `scrollWidth <= innerWidth` -> `true`
(390 <= 390); console lines 2, none a hydration warning. Rows read back
(the middle dots are CSS, so they are not in the text):

```
ZQ42I Bank Points 0 points | ZQ42I Ana 12 days ago · typed | a certificate or credit expires in 5 days
ZQ42I Bank Points 33 points | ZQ42I Ben yesterday · imported | Transfer past its usual delay
ZQ42I Harbour Hotels 42 points | ZQ42I Ana Gold 2 days ago · email
ZQ42I Harbour Hotels 7 points | ZQ42I Ben 13 months ago · typed (amber dot)
ZQ42I Very Long Program Name Rewards Club International | 9 points | ZQ42I Ana 3 months ago · typed | (amber dot)
ZQ42I Wings — | ZQ42I Ana — | (amber dot)
ZQ42I Wings 55 miles | ZQ42I Ben Silver 3 days ago · screenshot
```

This settles the Evidence-wording conflict reported above: every phone row's first line now holds the
program name and the balance.
