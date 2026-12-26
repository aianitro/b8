# TV1b — implementer's evidence bundle

Sub-task TV1b of TV1-travel-unify, on local `main` at `8267cb0` (TV1a committed) plus the TV1b working tree. Every
acceptance command was run by the implementer on 2026-12-25 from `/Users/andreianpilogov/Documents/b8/app` under `bash`
(scripts that hold the commands exactly as SPEC-TV1b.md writes them), in this order: #3, #8, #9, #11–#14, #18 (one script),
#1, #2, #4, #15, #10, #5, #6, #7, #16, #17. #1, #2, #4, #10 and #15 were re-run after the last source edit (two lines in
`TripItemForm.tsx`); the outputs below are from that final run. Output is verbatim; where a command prints hundreds of
lines (vitest per-test lines, the node-pg-migrate SQL echo, the build's route table and warnings) the decisive part is
quoted and the cut is marked `[…]`. One H26 line of the surface script carries the script's own fabricated fixture
figures; they are cut per AGENTS.md and the cut is marked.

## Verdict

**Green on 16 of 18 commands. Two commands print output the spec says they must not, and neither can be made silent
without an edit outside this task. The orchestrator decides both:**

- **#14 prints 10 lines, `grep-exit=0`.** Every hit is a figure that was already in the file at `8267cb0`, in five files
  this task had to edit: `TransactionTable.tsx` (Q15 badge link) and four test files (Q14 migrations). The command scans
  whole files, not added lines. The same pattern run over only the lines this task added prints nothing, `grep-exit=1`
  (shown under #14). No figure was added.
- **#18 (block S) prints 4 paths, `grep-exit=0`.**
  - `apps/web/lib/fareWatchStore.ts` and `apps/web/lib/travelStore.ts` are allowed by amendment A0d. Both diffs only add
    read functions; no existing function changed.
  - `apps/web/lib/tripBudgetUi.test.ts` and `apps/web/lib/tripSuggestUi.test.ts` are OUTSIDE the pattern, and A0d does
    not cover them. They read `app/trips/**`, which TV1b deletes, so Q14 says to migrate them; without that #10 fails.
    These two need a G0 amendment, or a ruling that Q14 test migrations are in scope.

| # | Result |
|---|---|
| 1 | `exit=0` |
| 2 | `exit=0` |
| 3 | `diff=0`, `0` |
| 4 | `exit=0`; 2 files, 103 tests (TB-U1..U8, TB-S1..S10 all present) |
| 5 | `exit=0`; `1794600000000_travel_items` applied; T2 gives `2` |
| 6 | `exit=0`; 49 tests (TB-P1..P13) |
| 7 | `exit=0`; 75 files passed, 1 skipped (`travelConversion.test.ts`, which needs `b8_tv1a_conv`, as at TV1a G2); 782 tests passed, 19 skipped |
| 8 | nothing, `grep-exit=1` |
| 9 | nothing, `grep-exit=1` |
| 10 | `exit=0`; 181 files (N0 179 + 2), 2601 tests (M0 2498 + 103) |
| 11 | `grep-exit=1`, `grep-exit=1` |
| 12 | `grep-exit=1` |
| 13 | `grep-exit=1` |
| 14 | **`grep-exit=0`**: 10 lines, all already in the file at `8267cb0`; over added lines only: `grep-exit=1` |
| 15 | `exit=0`, `1`, `1`, `1` |
| 16 | `exit=0`, `OK H1-H28` |
| 17 | `exit=0`; `/travel`, `/travel/[id]`, `/travel/miles` listed; `106` (= R0) |
| 18 | **4 paths, `grep-exit=0`** (see Verdict) |

No known flake appeared in any run.

## Verbatim output

### #1, #2
```
$ #1
exit=0
$ #2
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #3, #8, #9, #11, #12, #13, #14, #18
```
$ #3
diff=0
0
$ #8
grep-exit=1
$ #9
grep-exit=1
$ #11
grep-exit=1
grep-exit=1
$ #12
grep-exit=1
$ #13
grep-exit=1
$ #14
apps/web/app/api/v1/loyalty/loyalty.test.ts:232: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/app/api/v1/loyalty/loyalty.test.ts:240: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/components/TransactionTable.tsx:797: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/fareWatchUi.test.ts:118: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyalty.test.ts:106: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyalty.test.ts:115: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyalty.test.ts:133: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyalty.test.ts:134: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyalty.test.ts:135: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
apps/web/lib/loyaltyBalancesUi.test.ts:357: […line text cut: already in this tracked file at 8267cb0 (formatter fixture or comment); not copied into a second tracked file…]
grep-exit=0
$ #18 block S
apps/web/lib/fareWatchStore.ts
apps/web/lib/travelStore.ts
apps/web/lib/tripBudgetUi.test.ts
apps/web/lib/tripSuggestUi.test.ts
grep-exit=0
```

#14 run over only the lines this task added (tracked diff against `8267cb0`, new files counted whole), plus the hit count of each flagged file at `8267cb0`:
```
$ #14 restricted to lines this task added
grep-exit=1
apps/web/components/TransactionTable.tsx at 8267cb0: 1 hits
apps/web/lib/fareWatchUi.test.ts at 8267cb0: 1 hits
apps/web/lib/loyalty.test.ts at 8267cb0: 5 hits
apps/web/lib/loyaltyBalancesUi.test.ts at 8267cb0: 1 hits
apps/web/app/api/v1/loyalty/loyalty.test.ts at 8267cb0: 2 hits
```

### #4, #15, #10
```
$ #4
 Test Files  2 passed (2)
      Tests  103 passed (103)
   Duration  638ms (import 43%, transform 41%, tests 15%, worker 1%)
exit=0
$ #15
 Test Files  1 passed (1)
      Tests  13 passed (13)
   Duration  2.03s (tests 89%, import 8%, transform 3%)
exit=0
1
1
1
$ #10
 Test Files  181 passed (181)
      Tests  2601 passed (2601)
   Duration  12.35s (tests 52%, import 34%, transform 12%, worker 1%)
exit=0
```

### #5, T2, #6, #7
```
$ #5
[… node-pg-migrate SQL echo cut …]
> - 1794600000000_travel_items
### MIGRATION 1794600000000_travel_items (UP) ###
Migrations complete!
$ T2
2
exit=0
$ #6
 Test Files  1 passed (1)
      Tests  49 passed (49)
   Duration  1.48s (tests 51%, transform 29%, import 20%)
exit=0
$ #7
 Test Files  75 passed | 1 skipped (76)
      Tests  782 passed | 19 skipped (801)
   Duration  78.81s (tests 74%, import 22%, transform 3%)
exit=0
```

### #16 (contents of `$TMPDIR/htv1b.txt`, then the command's own lines)
```
H1 PASS 24 page.tsx files on disk, all 24 classified (9 text-bearing)
H2 PASS 24 pages as the recipient: all 200, 0 hold the canary in any case; /transactions lists the ordinary row and the label Gift
H3 PASS the giver sees the canary on /transactions, /accounts/zq41b_check_card, /categories/Fabricated%20Gift%20Shelf, /dashboard, /properties/1
H4 PASS with the reveal date yesterday the recipient sees the canary on all 5 pages; moved back, masked again
H5 PASS recipient searches (full, prefix, payee) render the nonsense block {"count":"0","rows":0}; the amount finds the Gift row; the giver's search finds 1
H6 PASS merchant rule on the gift's payee counts 0 rows for the recipient and 1 for the giver; its Plaid category row is absent for the recipient and present for the giver
H7 PASS 24 alternating giver/recipient requests over 6 pages and routes: each viewer always got their own answer; API bodies byte-identical per viewer
H8 PASS dev-server output (7709 bytes): 0 lines hold the canary in any case, besides 3 access-log lines echoing this script's own search URLs
H9 PASS RSC: 1 /transactions as the recipient: 15165 bytes, ordinary row present, canary absent
H10 PASS giver's /gifts lists the gift and its criterion; recipient's lists none and holds no criterion; the Gifts nav entry is present for both
H11 PASS /travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case
H12 PASS both users, 8 steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: a gift-held fee is no fee for either; revealed, fee date 2026-12-20 and expected by 2027-02-03 (Postgres dates), then overdue, received, no state without a benefit, and no Earns into once unlinked; the held row's name and amount appear on neither /travel nor the API
H13 PASS both users, 8 fixture steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: estimate 1500 points since 2026-12-05 (reading) with the held row excluded for both, counted once revealed, excluded again when held; comparison 2026-12-05 to 2026-12-20 estimated 1700 reported 1500 (-11.8%, worth a look false); cleared and unlinked show no figure; the held row's name and the payment, fee and held amounts appear on neither /travel nor the API
H14 sample Loyalty inbox | Raw mail is kept 30 days, then deleted. | Check inbox now | Not checked yet | Mail from unknown senders: 3 | attacker.test × 2 | other-sender.test × 1 | Forwarding | ZQ42A Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B2 Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42C Surface Anna: last mail 2026-12-23 | zq42c-anna@example.com | Edit forwarding addresses | ZQ42C Surface Quiet: forwarding quiet for 46 days | zq42c-boris@example.net | Edit forwarding addresses | Reading stored mail | Reading mail is not set up | Set ANTHROPIC_API_KEY on the server; stored mail waits, unread, until then. | Reading a screenshot needs the same key; until then, enter balances by hand.
H14 PASS both users, /travel and /api/v1/loyalty before and after the poll: the panel shows 9 phrases, the unauthenticated poll is 401, the owner's poll is 200 error connect_failed against a closed loopback port, /travel then shows the failed check; 10 responses hold none of the body canary, the password, the user or the loopback host
H15 PASS both users, /travel and /api/v1/loyalty: 19 phrases present and 3 absent with reading not set up; the read route is 200 disabled for the owner, 401 with no cookie and 403 for a read-scope token; apply on the unique item is 200, reaches the membership's balance in the API and on /travel, and a second apply is 409; the ambiguous item refuses another program's membership with 400; not mine and ignore empty the queue; 22 responses hold no full member number, key or loopback host
H16 PASS both users: /travel carries the control once per membership and one dot per due entry while 3 memberships are due; the read route is 401 with no credential, 403 for a read-scope token and 200 disabled with every field null for both people; the confirm route is 401, 403, then 201 with source screenshot, and 3 confirms for today empty the due list and remove every dot; both people get the same list before and after; H15's 3 absent phrases stay absent; 20 responses hold no full member number
H17 PASS both users: the stays route is 401 with no credential, 403 for a read-scope token, 400 for six refused bodies, 201 for a completed and an upcoming stay and 200 for the same code again; /travel shows "Hotel stays" once and "2 nights counted in 2026" once with both lists and masked codes, the same section for both people; the tap is 401, 403, 200 placed_by_hand, then 409, and the stay appears; a typed cancellation leaves the dash and the row stored as cancelled; H15's 3 absent phrases stay absent and H16's control count holds; 26 responses hold no full code or member number
H18 PASS both users: the segments route is 401 with no credential, 403 for a read-scope token, 400 for seven refused bodies, 201 for an upcoming and a recent leg and 200 with the same id for the same leg again; /travel shows "Upcoming flights" and "Recent flights" once each with masked codes, "Hotel stays" as often as before, and the same Flights section for both people; the tap is 401, 403, 200 placed_by_hand, then 409, and the held leg is upcoming; a typed cancellation leaves the recent leg in no list and the row stored as cancelled; H15's 3 absent phrases stay absent, H16's control count and H17's dash hold; 28 responses hold no full code or frequent-flyer number
H19 PASS both users: the redemption route is 401 with no credential, 403 for a read-scope token, 400 for five refused bodies, 200 for a typed price and a tapped instrument (used today, never before the tap); the cash-rate read is 401, 403, then 200 disabled with nothing written; the confirm refuses a source and stores the screenshot price; the elite route is 401, 403, 400 for four refused bodies, 404 for an unknown membership and 200 for a target; /travel?tab=trips shows the heading once, the price exactly as stored and the linked instrument, the same for both people, and no elite line on any page; 24 responses hold no full code or member number
H20 PASS both users: the charge route is 401 with no credential, 403 for a read-scope token, 400 for four malformed bodies and 404 for an unknown stay; a held charge and a missing one get one refusal body; /travel shows "Stay charges" once with the one offer as stored, the same for both people; a confirm, an unlink by the other person, and the pair refused afterwards; 14 responses hold no full code, member number or held text
H21 PASS both users: the transfer routes are 401 with no credential, 403 for a read-scope token, 400 for three malformed bodies and 404 for an unknown transfer; a typed departure is 201 and open, a duplicate is refused, /travel shows "Point transfers" once with the amount as stored for both people, the other person dismisses it and a second dismiss is 404; 12 responses hold no member number
H22 PASS both users: the rule route is 401 with no credential, 403 for a read-scope token, 400 for three malformed bodies and 404 for an unknown program; a typed rule is 200, /travel shows the instrument's phrase on its row and no rule text or rule control for both people, with no section heading, the other person clears it and a second clear is 200; 11 responses hold no member number
H23 PASS both users: the delete route is 401 with no credential, 403 for a read-scope token, 400 for a malformed id and 404 for an unknown one, with nothing changed; a membership with a stay is 409 MEMBERSHIP_IN_USE and keeps its rows; one with two readings and a certificate is 204 and its rows are gone; a second delete is 404; /travel drops that row and its dialog for both people and keeps the refused one; 11 responses hold no member number
H24 PASS giver: 1 mark "Hidden from ZQ24RECIP until <today+30>" as aria-label and title on the held row only, 2 marks for 2 rows the giver holds, the hold in the flight row; recipient and third viewer: masked Gift row, plain row present, 0 marks and none of 7 tokens in HTML or flight, third viewer never sees the name; no cookie and a revoked session hold none; boundary today+1 marked, today unmarked, today-1 unmarked, today+30 marked; counts 9 for all three; search finds 1 for the giver only; another giver's row unmarked for the second user; 0 marks on 4 other row pages; 0 log lines
H25 PASS owner: 200, envelope {success, data}, data {membershipId, readings, truncated:false}, 3 readings of exactly asOf/balance/unit/source ordered by as-of though the oldest arrived last: 2001-01-01 4 points import | 2001-01-05 44 points email | 2001-01-09 40 points typed; a membership with none is readings [] truncated false
H25 PASS second user: 200 with a body byte-identical to the owner's (284 bytes); neither holds ZQ41BGIFTROW
H25 PASS read-scope bearer token: 200 with the same body
H25 PASS no credential: 401; malformed id: 400 INVALID_INPUT; unknown id: 404 NOT_FOUND
H25 PASS /travel for both users: 200, the "Balance history:" icon on both seeded rows, no chart rendered on page load; 9 responses hold no member number
H26 PASS recipient: /travel, /travel?tab=past and /travel/1 answer 200 and hold no ZQ41BGIFTROW; the ordinary charge ZQ41BPLAINROW is on the trip page
H26 PASS giver: /travel/1 shows the held charge and the ordinary one; the giver's candidate list holds the held Travel row
H26 PASS recipient: GET /api/v1/trips/1 and /api/v1/trips/1/candidates by cookie and by read token answer 200 with no ZQ41BGIFTROW; the held charge is out of the recipient's list, count and line actual (charges 1 vs the giver's 2)
H26 PASS recipient: PUT /api/v1/transactions/<held row>/trip answers 404 with a body byte-identical to a missing row's; no link stored; GET of the linked held row's link is the same 404 and names no trip
H26 PASS with the reveal date yesterday the recipient's /travel/1 and /api/v1/trips/1 hold the held charge (count 2); moved back, masked again (count 1)
H26 PASS the Past trip with no gift charge: the /travel card and the API figures (actual […fabricated fixture figure cut…], estimate […cut…]) are byte-identical for both people; 6 probed routes answer 401 with no credential
H27 PASS recipient: /travel/3 answers 200 with no ZQ41BGIFTROW; ZQ1BPLAIN is in the Suggested section (1 rows)
H27 PASS giver: /travel/3 shows the held row in the Suggested section
H27 PASS recipient: GET /api/v1/trips/3/suggestions by cookie and by read token answers 200 with no ZQ41BGIFTROW, total 1 equal to the page's Suggested rows; the giver's total is 2
H27 PASS recipient: PUT and DELETE /api/v1/trips/3/dismissals/<held row> answer 404 with a body byte-identical to a missing transaction's; 0 dismissal rows for the held row
H27 PASS with the reveal date yesterday the recipient's /travel/3 and /api/v1/trips/3/suggestions suggest the held row (total 2); moved back, masked again (total 1)
H27 PASS the giver's dismissal of ZQ1BPLAIN shows under Dismissed only for the recipient, whose DELETE restores it for both; GET, PUT and DELETE answer 401 with no credential; a read token's PUT answers 403 and stores nothing
H28 PASS 10 old URLs answer 307 with the relative Location of the table, query kept (bucket, repeated x, z)
H28 PASS 9 URLs answer 200 with no Location; /travel/miles?tab=trips shows Bookings; /travel links Nights & Miles and draws the seeded item's filled pin
OK H1-H28
---
$ #16
exit=0
OK H1-H28
```

### #17
```
$ #17

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 14ms

  Creating an optimized production build ...
✓ Compiled successfully in 4.3s
  Running TypeScript ...
[… Node experimental-feature warnings and static generation lines cut …]
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /accounts
[…]
├ ƒ /api/v1/travel/map
├ ƒ /api/v1/trips
[…]
├ ƒ /receipts
├ ƒ /rules
├ ƒ /sandbox
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
106
```

## Stale-link scan (#11, first grep) before and after

Before, on the tree at `8267cb0` (lines cut at 170 characters):
```
apps/web/app/trips/[id]/page.tsx:42:  const viewer = await pageViewer(`/trips/${id}`);
apps/web/app/trips/page.tsx:30:    pageViewer('/trips'),
apps/web/components/TripsList.tsx:43:            <Link href={`/trips/${t.id}`} className="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600">{t.name}</Lin
apps/web/components/TripAddControl.tsx:33:        router.push(`/trips/${trip.id}`);
apps/web/components/FareDealsCard.tsx:33:          href="/places"
apps/web/components/TransactionTable.tsx:133:      href={`/trips/${trip.id}`}
apps/web/components/TripHeader.tsx:28:      router.push(`/trips?tab=${trip.tab}`);
apps/web/components/TripHeader.tsx:37:      <Link href={`/trips?tab=${trip.tab}`} className="text-sm text-gray-500 hover:text-gray-800">‹ Trips</Link>
apps/web/components/TripPicker.tsx:111:        {link && <a href={`/trips/${link.tripId}`} className="block text-right text-xs text-blue-600 hover:text-blue-700">Open trip
apps/web/components/TripPlaces.tsx:79:        <Link href="/places" className="text-xs text-blue-600 hover:text-blue-700">Plan a place on the Places page</Link>
apps/web/components/TripsTabs.tsx:14:        <Link key={t} href={`/trips?tab=${t}&year=${year}`} data-tab={t} aria-current={t === tab ? 'page' : undefined}
apps/web/components/Sidebar.tsx:36:  { href: '/trips',        label: 'Trips',         icon: Luggage },
apps/web/components/Sidebar.tsx:39:  { href: '/places',       label: 'Places',        icon: MapPin },
apps/web/components/PlacePlanRow.tsx:140:          <Link data-plan-trip="" href={`/trips/${plan.trip.id}`} className="break-words text-blue-600 hover:text-blue-800">{plan
grep-exit=0
```
Second grep before: `AccountEarnsInto.tsx:31 href="/travel"`, `LoyaltyCertificatePopup.tsx:83 href="/travel?tab=certificates"`,
`LoyaltyFindingsCard.tsx:38 href="/travel"`, `TravelTabs.tsx:22 href={`/travel?tab=${t}`}`.
After: both greps print nothing, `grep-exit=1` (see the verbatim section). Push payloads re-grepped: they still open
`/dashboard` only, so nothing there moved.

## Deviations and decisions the reviewer should check

1. **Where the redirects live.** `/trips`, `/trips/:id` and `/places` are 307 rules in `apps/web/next.config.ts`; Next
   carries the query across. The old Nights & Miles tab values are NOT a `next.config.ts` rule. Next's `has` matcher reads
   only the LAST value of a repeated key, so `?tab=past&tab=trips` would wrongly redirect. Instead `app/travel/page.tsx`
   calls `redirect(legacyMilesTarget(params))` before any load and outside every try. `legacyMilesTarget` is a pure
   function in `lib/travel/travelPage.ts` with unit tests: it redirects only a single, exactly spelled `tab`. It rebuilds
   the query from the parsed parameters in first-appearance order. One known limit: a key repeated with another key
   between its values (`x=1&y=2&x=3`) comes back grouped (`x=1&x=3&y=2`); Next's own rule rebuilds queries the same way.
   H28 shows over real HTTP that every entry of the Q7 table is a 307 with the relative Location, query kept exactly.
2. **H11 to H25 all re-pointed.** The spec names H11–H21, but H22, H23 and H25 also fetch loyalty content from `/travel`.
   All three now request `/travel/miles`. H13 reads its forbidden-text targets from
   `lib/fixtures/loyalty-earn-cases.json`, which names the page `/travel`. That fixture is outside block S and was not
   edited; the script maps its `'/travel'` key to the `/travel/miles` page text, with a comment.
3. **TB-P7 literals.** The world map draws countries only, so Cy's Texas pin is asserted on `?map=us`, not in the world
   `data-pin` count. The seed also adds one item with three places and three members (failure mode 15). The literal
   world filled pins are A GR, A IT, A JP, B GR, B IT, B JP, C GR, C IT. Hollow pins: B FR, C JP. Japan's outline:
   `data-visited="2"`. Chips: Ann `3 · 0 · 0`, Bob `3 · 0 · 0`, Cy `2 · 1 · 0`.
4. **TripForm left byte-identical.** PL2-UI8 pins `TripForm.tsx` as untouched, so `TripItemForm.tsx` keeps a copy of
   its month field (same markup and rule, with a comment saying why) instead of an export.
5. **The Nights & Miles page function keeps the name `TravelPage`.** T42i-U3 pins that name; the file is now
   `app/travel/miles/page.tsx`. The back link sits in a strip of the board's width above `TravelBoard`.
   `TravelBoard.tsx` is not edited.
6. **Loyalty integration suites.** `loyaltyBalances.test.ts` and `loyaltyCharges.test.ts` now import
   `@/app/travel/miles/page`. `loyalty.test.ts` T42a-C10 now scans `app/travel/miles/page.tsx`. #9 permits all three.
7. **Index state.** The pages were moved and deleted with `git mv` / `git rm`, which staged those changes. New files were
   added with `git add -N` (intent-to-add) so `git diff` shows them. Nothing is committed.
8. **Palette.** The Travel pages are gray, per the trips and places pages. Two controls use the app's existing outlined
   slate style: the Add control (`TRIP_ADD_STYLE`, as on /trips) and the "Nights & Miles ›" button, which matches it.
   This follows the files they came from.
9. **Not done here.** Two pieces of the Evidence section were not run:
   - The 1470 px "Atmos Rewards on one line" check: the demo seed has no such program, so the probe printed
     `not seeded`. The /travel/miles desktop screenshot was taken.
   - A render-time figure for about 120 real-scale items: not timed separately. TB-P12 renders 130 past items (80
     undated, 50 dated) and finds all 130 rows; the whole 49-test suite ran in 1.48 s.

## Files edited under `app/`, `components/`, `lib/`, `scripts/`, `next.config.ts`

| File | Change | Reason |
|---|---|---|
| `app/travel/page.tsx` | new (the old one moved) | The Travel page: map, Upcoming/Past, roll-up, Add, Nights & Miles button, home airports, legacy-tab redirect |
| `app/travel/[id]/page.tsx` | new | Item page replacing `/trips/[id]`; read-only fare line for upcoming items |
| `app/travel/miles/page.tsx` | moved from `app/travel/page.tsx` | Nights & Miles as a child page, plus the back link (Q13) |
| `app/trips/page.tsx`, `app/trips/[id]/page.tsx`, `app/places/page.tsx` | deleted | Replaced and redirected (Q7, Q16) |
| `next.config.ts` | 3 redirect rules | Q7 |
| `lib/travel/travelPage.ts` | new | Pure rules: params, legacy target, Past order and groups, who filter, roll-up words, request bodies, controls, fare-age words |
| `lib/travel/travelMap.ts` | new | Turns travel map facts into the existing map's members, visits, hollow pins and tooltips |
| `lib/travelStore.ts` | added `loadTravelPageMap`, `loadTravelMemberNames` | Names and colours from `household_members`; the map through the unchanged `travelMapFrom` (A0d) |
| `lib/fareWatchStore.ts` | added `loadTripFareSummary` | Read-only fare line through the unchanged `summarize` (A0d, Q9a) |
| `lib/places/params.ts` | `placesHref` builds `/travel?…` with no bucket; optional tab and year | Q15 |
| `lib/giftSurfaceRegistry.ts` | page rows: miles numeric-only, travel numeric-only, `[id]` text-bearing H26; old rows removed | Q16 |
| `scripts/gifts-surface-check.mjs` | PAGES table, H11–H27 re-pointed, H28 added, `OK H1-H28` | Q16 |
| `components/TripItemsList.tsx` | new | Rows per Q3; Date unknown group |
| `components/TripItemAnswer.tsx` | new | "Did you go?" Yes / Remove (Q10) |
| `components/TripItemForm.tsx` | new | Add/Edit form with places, members, No date, We already went (Q11) |
| `components/TripItemAddControl.tsx` | new | Tab row and Add |
| `components/TripItemHeader.tsx` | new | Item head: places, members, edit, delete, answers |
| `components/TripFareLine.tsx` | new | Read-only fare line (Q9a) |
| `components/PlacesMap.tsx` | optional `facts` prop | With `facts`, the travel facts decide hollow pins and tooltips; without it, unchanged (Q17) |
| `components/PlacesMembers.tsx`, `components/PlacesTabs.tsx` | optional `tab` and `year` passed to `placesHref` | Links keep the Travel view |
| `components/TripRollup.tsx` | item wording, footnote, `/travel` year links | Q5 |
| `components/TripsTabs.tsx` | `/travel` links; keeps map and who when given; 44 px on a phone | Q15 |
| `components/TripsList.tsx` | `/travel/<id>`; money cells exported as `TripMoneyBlock` | Q15, Q3 (one copy of the money rules) |
| `components/Sidebar.tsx` | one Travel entry, last | Q12, A0a |
| `components/TravelTabs.tsx` | `/travel/miles?tab=` links; Trips label becomes Bookings | Q13, D14 |
| `components/TransactionTable.tsx`, `TripPicker.tsx`, `TripAddControl.tsx`, `TripHeader.tsx`, `PlacePlanRow.tsx`, `TripPlaces.tsx`, `FareDealsCard.tsx`, `AccountEarnsInto.tsx`, `LoyaltyFindingsCard.tsx`, `LoyaltyCertificatePopup.tsx` | link re-points (and comment/copy) | Q15 |

## Test assertions removed or moved (Q14)

New: `lib/travel/travelPage.test.ts` (53), `lib/travel/travelPageUi.test.ts` (50), `app/api/v1/travel/travelPage.test.ts` (49).
- lib/fareWatchUi.test.ts FW1-UI6: dropped `app/places/page.tsx` imports `loadFareSummaries` and passes `fares={fares}` to the Planned section (the Planned section and the plan-keyed fare control are removed by Q9/D3); replaced by loadFareSettings + `<FareHomeAirports settings={fares} />` on /travel and loadTripFareSummary on /travel/[id].
- lib/loyalty.test.ts T42a-U8: the sidebar pin "/travel labelled Nights & Miles between /properties and /gifts" becomes "/travel labelled Travel, last, after /gifts" (A0a shape change); its fabricated-source checks follow. No other assertion moved.
- lib/placesUi.test.ts PL1-UI1: "Places is last, /trips second last, icon MapPin" replaced by "Travel last after /gifts, no /places, no /trips, no Nights & Miles label, icon Plane" (D13, A0a). PL1-UI2: the order check drops `<PlacesBucketTabs` and `<PlacesList` (bucket tabs and the visited checklist removed, D3) and gains `<TripsTabs`, `<TripItemsList`.
- lib/places/placesFill.test.ts PL1a-U3, lib/placesFillUi.test.ts PL1a-W5/W7, lib/placesUi.test.ts PL1-UI6: expected hrefs `/places?map=…&bucket=…` become `/travel?map=…` (bucket no longer written, D3/Q1); `who` still last; one new tab/year case.
- lib/placePlansUi.test.ts PL2-UI1: removed the page-level plan assertions (`/places` imports `loadPlans`, calls `loadPlans()`, passes `plansForWho(...)` to the Planned section, renders plan rows for who=9, the "Planned visits could not be loaded." sentence with the bucket tabs still drawn, and the "Places could not be loaded." sentence) because the Planned section, the plan list and the bucket tabs are removed from every page (D3, Q6, Q17). Kept and moved: no geometry import and no clock on the map's page (now /travel), `who` handed to the map, the plans route calling `loadPlans`, and "focused on 9 the map draws only 9's hollow pins" (now rendered on `PlacesMap` directly). The failed-map sentence is asserted by TB-S/TB-P on the new page.
- lib/placePlansUi.test.ts PL2-UI8: the "untouched" git guard drops `apps/web/app/trips` (deleted by TV1b, its URLs redirect, Q7); TripForm stays pinned untouched (TV1b copies the month field instead of exporting it).
- lib/placePlansTripUi.test.ts PL2b-UI6: removed `app/trips/[id]/page.tsx` contains `loadTripPlaces(id)` / renders `<TripPlaces data={places}>` and `app/places/page.tsx` contains `loadTripOptions()` (the plan-keyed Places section and plan form's trip field are removed, D3/Q6); replaced by negative pins that the new pages do not use them; the server-component and no-clock checks moved to app/travel/page.tsx and app/travel/[id]/page.tsx. PL2b-UI2/UI5: hrefs `/trips/31`→`/travel/31`, `/places`→`/travel`.
- lib/placePlansFreeUi.test.ts PL2a-UI5: no-clock check moved from app/places/page.tsx to app/travel/page.tsx.
- lib/tripsUi.test.ts T1A-UI1: "/trips labelled Trips" and "/travel labelled Nights & Miles" replaced by "/travel labelled Travel, no /trips entry, no Nights & Miles label" (D13). T1A-UI2: the tab-resolution source pin moved from app/trips/page.tsx to lib/travel/travelPage.ts (same rule); TripsTabs hrefs `/trips?…`→`/travel?…`. TRIP_PAGES now the two /travel pages.
- lib/tripBudgetUi.test.ts T1C-UI4: roll-up wording "A trip counts…" / "Planned (6 trips)" becomes the Q5 wording "An item counts… An item with no date is never counted." / "Planned (6 items)"; the page-order pin `<TripHeader trip={trip} />` becomes `<TripItemHeader trip={trip}` on app/travel/[id]/page.tsx. CHANGED/NO_SUGGEST lists point at the /travel pages.
- lib/tripSuggestUi.test.ts T1B-UI1/UI5: page paths moved to app/travel/[id]/page.tsx and app/travel/page.tsx (+ TripItemsList in the no-"suggest" list).
- lib/tripBadgeWiring.test.ts TB-W1..W5: `/trips/<id>` → `/travel/<id>` (Q15).
- lib/travel/travelUndatedUi.test.ts: removed "the trip page treats an undated item as ended for its Places section" (`tripHasEnded(trip.periodEnd, places.today)` on app/trips/[id]/page.tsx) because the plan-keyed Places section is removed (D3); replaced by: app/travel/[id]/page.tsx gates on `trip.tab === 'upcoming'` and never reads `trip.periodEnd`/`trip.start`/`.slice(`.
- lib/loyalty{AlertsUi,BalancesUi,BookingUi,CardUi,EarnUi,FlightUi,HistoryUi,InboxUi,ReadUi}.test.ts: the loyalty page selection is narrowed from `app/travel/` to `app/travel/miles/` (Q14). Page reads, fabricated ledger-scan files and expected hrefs move to `/travel/miles…`. No assertion was removed.

## Old components: what happened to each

| Component | Fate |
|---|---|
| `PlacesMap` | Reused, edited in place (optional `facts`) |
| `PlacesMapZoom` | Reused unchanged |
| `PlacesMembers` | Reused, edited in place (tab and year in links) |
| `PlacesTabs` | `PlacesMapSwitch` reused (tab and year in links); `PlacesBucketTabs` unreferenced, for TV1d |
| `FareHomeAirports` | Reused unchanged on `/travel` |
| `PlacePlanPlace` | Reused unchanged inside `TripItemForm` (place picker) |
| `PlacePlans`, `PlacePlanForm`, `PlacesList`, `PlacesVisitCell`, `FareWatchSummary`, `FareWatchDialog` | Left on disk, unreferenced by any page, for TV1d |
| `PlacePlanRow`, `TripPlaces` | Left unreferenced, for TV1d; link re-point only |
| `TripHeader`, `TripAddControl` | Left unreferenced (replaced by `TripItemHeader`, `TripItemAddControl`); link re-point only |
| `TripsList` | Unreferenced by the page; its money cells are reused through `TripMoneyBlock` |

## Phone and desktop probe

Run by the implementer with a copy of `scripts/screenshots.mjs`. It used its own scratch demo DB (`b8_tv1b_probe`, demo
seed plus fabricated `ZQTV` items and members, dropped afterwards), a minted session, `next dev` on `localhost:3197`, and
headless Chrome over CDP at 390×844 with touch and `pointer: coarse` emulated. No change to `next.config.ts` was needed,
because using `localhost` as the host avoids the `allowedDevOrigins` block. Ids: 1 is the dated item (12 countries, a
typed Kyoto, a long unbroken name), 2 is undated, 3 is pending.
```
390px /travel scrollWidth=390
390px /travel?tab=past scrollWidth=390
390px /travel/1 scrollWidth=390
390px /travel/2 scrollWidth=390
390px /travel/3 scrollWidth=390
390px /travel/miles scrollWidth=390
390px /travel/miles?tab=trips scrollWidth=390
390px /travel scrollWidth=390
390px /travel Add form name field font-size under pointer:coarse = 16px
390px /travel after opening Add scrollWidth=390
1470px /travel scrollWidth=1470
1470px /travel/miles scrollWidth=1470
1470px /travel/miles Atmos Rewards: not seeded
```
Screenshots: `phone-travel.png`, `phone-item.png`, `desktop-travel.png` and `desktop-miles.png` were saved in the
implementer's scratchpad, which is not durable. Re-run the probe to regenerate them. In the shrunk phone shots: the map,
the legend, the chips, the tabs, Add and the roll-up all sit inside 390 px. On the item page the long name wraps, and the
places and members box and the figures strip render.
