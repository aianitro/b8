# EVIDENCE — P8-42i14-travel-delete-membership

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `bc43762`; the working tree is uncommitted.
Checks were run from the repo root on the final tree. Outputs are verbatim, except that the
whole-suite integration run is cut to its counting lines (its log lines are fabricated test data).
All data is fabricated (`ZQ42I` / `ZQ42I14` names, small whole numbers).

## What changed

**Consumer updates assigned at G1 (first step).**
- `app/api/v1/loyalty/loyaltyResponses.ts`: `MEMBERSHIP_IN_USE: 409` in `STATUS`, and a fallback
  message in `MESSAGE` that names kinds of reference only: `Trips, transfers, redemptions or mail
  readings still point at this membership. Nothing was deleted.` The store passes a more precise
  sentence for each known reference (below); this fallback is what the foreign-key backstop answers.
- The six pinned test files gained the code: `lib/loyaltyBookingContract.test.ts` and
  `lib/loyaltyFlightContract.test.ts` (exact list plus `'MEMBERSHIP_IN_USE'`),
  `lib/loyaltyAlertsUi.test.ts`, `lib/loyaltyTransferUi.test.ts`, `lib/loyaltyChargeUi.test.ts` and
  `lib/loyaltyRedemptionUi.test.ts` (`toHaveLength(12)` became `13`). In the last two, the comment
  above the pin said "the twelve error codes" and now says "thirteen"; nothing else changed.
- After this step: `tsc` exit 0 and `npm test` 139 files / 1512 tests passed.

**The feature.**
- `lib/loyaltyStore.ts`: `deleteMembership(id)`, beside the other membership functions. In one
  transaction (`inTransaction`), in this order:
  1. `SELECT 1 FROM loyalty_memberships WHERE id = $1 FOR UPDATE`; no row means 404.
  2. One statement checks every refusing reference of CONTRACT.md, in a fixed order: stays,
     segments, transfers on either side, inbox reads by `membership_id` OR by `observation_id` in
     the membership's observations, booking reads, flight reads, and redemptions by
     `instrument_id` in the membership's instruments. The first found decides the 409 sentence.
  3. Delete observations, then instruments, then the membership. Earn rules and the elite target
     cascade.
  - A 23503 anywhere becomes 409 `MEMBERSHIP_IN_USE` (fallback message), never a 500 and never
    the 400 that `fromPgError` gives a create.
  - One log line on success: `loyalty membership deleted` with `{ count: 1 }`.
  - The file header's "append-only observations" paragraph now says the one DELETE is this one.
- `app/api/v1/loyalty/memberships/[id]/route.ts`: `DELETE`. Order: `callerOf` first (401/403),
  then the id (400), then the store. Success is `new Response(null, { status: 204 })`.
- `components/LoyaltyRequest.tsx`: `sendDelete(path)`. It sends DELETE with no body. 204 counts as
  success; any other answer gives the server's message.
- `components/LoyaltyDeleteMembership.tsx` (new): the trash icon and its native `<dialog>`, built
  on the `LoyaltyCardPopup` pattern:
  - The dialog is server-rendered closed and opened with `showModal()`.
  - Escape, Close and a backdrop click close it, and focus returns to the icon.
  - Cancel carries `autoFocus` and is also focused explicitly on open.
  - Delete is red.
  - While sending, all three buttons are disabled, and neither Escape nor the backdrop closes the
    dialog.
  - On a refusal the dialog stays open with the server's sentence, and focus goes back to Cancel.
  - On success the dialog closes and the page runs `router.refresh()`.
  - `deleteDialogAction` holds these decisions as a plain function, for the unit test.
- `components/LoyaltyMembershipLine.tsx`: the trash icon is a new last action cell
  (`data-cell="delete"`), after the camera. Each grid gains one `2rem` column, at every width.
- `components/TravelBalancesTable.tsx`: counts every instrument of each membership in
  `overview.instruments` (used ones included, since they are deleted too) and passes the count to
  the row.
- `scripts/gifts-surface-check.mjs`: a new step **H23**, covering the route the way H21 and H22
  cover theirs. It checks:
  - over real HTTP for both people: 401, 403 for a read-scope token, 400 for a malformed id and
    404 for an unknown one;
  - 409 with nothing changed for a membership with a stay;
  - 204 and the rows gone for a membership with readings and a certificate;
  - 404 for a second delete;
  - the row and its dialog gone from /travel for both people;
  - no member number in any response.

  The final line is now `OK H1-H23`. `lib/giftSurfaceRegistry.ts` is unchanged: the route file
  is already listed (`numeric-only`), and the registry is per file, not per method.

**Pins edited because the row gained a control** (not among the six named files, called out here
because they are edits to existing tests):
- `lib/loyaltyBalancesUi.test.ts`:
  - the desktop grid template string gains `_2rem`;
  - the two phone column templates gain `_2rem`;
  - the counts of `aria-haspopup="dialog"` and `<dialog` go from 9 to 15 (six new delete dialogs).
- `lib/loyalty.test.ts` line 414: `OK H1-H22` became `OK H1-H23`.

**New tests.**
- `lib/loyaltyDeleteUi.test.ts`: T42i14-U1 (markup) and T42i14-U2 (handler and `sendDelete`).
- `app/api/v1/loyalty/loyaltyDelete.test.ts`: T42i14-I1 to I5, against real Postgres.

## Gaps and judgement calls, stated plainly

1. **The readings count is not in the page payload.** `LoyaltyMembership` carries only the
   current reading, so the page cannot know how many readings a membership has. As instructed,
   no loader field was added. The dialog says:
   - `No balance readings` when the membership has no current reading. A null balance means no
     observation at all, so this is exact.
   - `All its balance readings` otherwise.

   The certificate count is exact (`N certificates`, from `overview.instruments`). A zero is
   worded as `No certificates` / `No balance readings`, because an existing pin (T42i-U2) asserts
   that a row with no reading shows no standalone `0`. ITEM.md asks for `N balance readings`; this
   item is partial for that reason. A real count would need a payload field, which is a contract
   change.
2. **A linked card is not exercised in the integration test.** Its release is the row's own
   `card_account_id` going with the row, and nothing else references it. No `accounts` row was
   seeded.
3. **Palette.** /travel is `gray-*` (the file and its siblings), and the dialog follows it. The
   red is the one used for destructive confirms elsewhere (`bg-red-600` / `hover:bg-red-700`,
   matching the red of `ConfirmDeleteTransaction`, which uses `-500/-600` on `slate-*`
   surfaces). The trash icon is `text-gray-400`, `hover:text-red-600 hover:bg-red-50`.
4. **The phone row is 32 px narrower for text.** The fourth action column takes the room from the
   program name and member cells. The 390 screenshots show more truncation of long names (for
   example `Aurora Sta…`) than before. There is still no horizontal scroll, and the full names
   stay in `title`.
5. **A false positive in P8-42i's no-figures regex.** It matches SQL placeholders such as `$1`
   in the new store and test code. None of them is money. The grep line is under "No figures"
   below.

## Check 1 (tsc), Check 3 (npm test), gift-surface syntax
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0

$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  140 passed (140)
      Tests  1514 passed (1514)
   Start at  18:47:41
   Duration  8.55s (tests 60%, import 26%, transform 12%, worker 2%)

    Isolate  140 workers spawned · ~146ms startup each (spawn + environment, per file)
             at least ~2.77s faster with isolate: false — reuses workers across files instead of one per file


$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"
exit=0
```
The counts went from 139 files and 1512 tests (after the consumer step) to 140 and 1514: one new
file with two tests.

## Check 2 (lint)
```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
These are the same five warnings as before, in files this task does not touch.

## Check 4 (the whole integration suite; P8-42i block #4, plus a list of failures and the new count)
```
0 482 0
T42i14-I count 5
dom=10
```
482 is 477 before plus the five new T42i14-I tests. Nothing failed, so no `FAILED` line printed.

## Integration file alone
```
$ DATABASE_URL=postgresql://localhost/b8_p42a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyDelete.test.ts
      Tests  5 passed (5)
```
What each test proves against Postgres:
- **I1.** A delete with two readings, two instruments (one used), an earn rule and an elite target:
  - It answers 204 with an empty body, and all of those rows go.
  - The other two memberships' rows are byte-identical to before, and so are both people and both
    programs.
  - `loadOverview` no longer has the membership.
  - Exactly one log line is written, with only `count`, `level`, `message`, `scope` and `time`.
  - A second delete is 404 with nothing changed.
- **I2.** Each of nine references, made alone on a fresh world, gives 409 `MEMBERSHIP_IN_USE`
  with its own sentence, a whole-table snapshot identical before and after, and no delete log line.
  The nine references:
  1. a cancelled stay;
  2. a segment;
  3. a dismissed transfer, out side;
  4. a transfer, in side;
  5. an inbox read by `membership_id`;
  6. an inbox read naming another membership but this membership's `observation_id`;
  7. a stale booking read;
  8. a placed-by-hand flight read;
  9. a redemption of another membership's award stay paid with this membership's instrument.
- **I3.** An unknown id is 404, four malformed ids are 400, a read-scope token is 403
  `INSUFFICIENT_SCOPE` and no credential is 401. None of them changes anything.
- **I4.** The foreign key as the backstop:
  - A throwaway table with an FK to `loyalty_memberships`, unknown to the check, makes the
    membership's own DELETE fail.
  - The answer is 409 with the fallback message.
  - The snapshot is identical: the readings and instruments deleted earlier in the transaction are
    back.
  - The table is dropped in `finally`.
- **I5.** A race:
  - A stay is inserted in an open transaction on another connection, so it holds the FK share
    lock.
  - The delete waits on its `FOR UPDATE`; after 400 ms it has not answered.
  - After the other connection commits, the delete answers 409 for the stay, and nothing is
    deleted.

## Mutations (script `mut/mut.py` in the session scratchpad: apply, run, restore, prove byte-identical)
```
== M1 delete without the transaction
    × T42i14-I4: a reference the check does not know is refused by its foreign key as the same 409, and the whole delete rolls back 22ms
    Tests  1 failed | 4 passed (5)
    reverted byte-identical: True
== M2 one refusing reference skipped (transfer in side)
    × T42i14-I2: every refusing reference is 409 MEMBERSHIP_IN_USE with its own sentence, and nothing is deleted 95ms
    Tests  1 failed | 4 passed (5)
    reverted byte-identical: True
== M2b one refusing reference skipped (inbox read by observation_id)
    × T42i14-I2: every refusing reference is 409 MEMBERSHIP_IN_USE with its own sentence, and nothing is deleted 81ms
    Tests  1 failed | 4 passed (5)
    reverted byte-identical: True
== M3 observations left behind
    × T42i14-I1: a delete removes the membership with its readings, instruments, earn rule and elite target, and nothing else; a second delete is 404 21ms
    Tests  1 failed | 4 passed (5)
    reverted byte-identical: True
== M4 read scope allowed
    × T42i14-I3: unknown id 404, malformed id 400, read scope 403 and no credential 401, each changing nothing 13ms
    Tests  1 failed | 4 passed (5)
    reverted byte-identical: True
== M5a the dialog handler deleting on Cancel
    × T42i14-U2: Cancel sends nothing; Delete sends DELETE to the exact path; a refusal keeps the dialog open with the message 4ms
    Tests  1 failed | 1 passed (2)
    reverted byte-identical: True
== M5b the Cancel button pressing Delete
    × T42i14-U1: one trash icon per row after the camera; its dialog closed, titled, counted, Cancel focused first and a red Delete 19ms
    Tests  1 failed | 1 passed (2)
    reverted byte-identical: True
```
What each mutation was:
- **M1** runs the same statements on the pool, with no transaction. The forced failure is I4's
  unknown FK, and it leaves the readings and instruments deleted: a partial delete.
- **M2** drops `OR in_membership_id = $1`. The delete then reaches the FK, which answers the
  generic sentence, and I2 fails on the message.
- **M2b** drops the `observation_id` clause.
- **M3** removes the observations DELETE, so the membership DELETE fails with 23503 and the answer
  is 409, not 204.
- **M4** removes `callerOf` from DELETE.
- **M5a** makes Cancel send in the handler.
- **M5b** wires the Cancel button to `press('delete')`.

## Check 7 (build)
```
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## Gift-surface script, live run
```
$ node apps/web/scripts/gifts-surface-check.mjs   # last lines
H22 PASS both users: the rule route is 401 with no credential, 403 for a read-scope token, 400 for three malformed bodies and 404 for an unknown program; a typed rule is 200, /travel shows the instrument's phrase on its row and no rule text or rule control for both people, with no section heading, the other person clears it and a second clear is 200; 11 responses hold no member number
H23 PASS both users: the delete route is 401 with no credential, 403 for a read-scope token, 400 for a malformed id and 404 for an unknown one, with nothing changed; a membership with a stay is 409 MEMBERSHIP_IN_USE and keeps its rows; one with two readings and a certificate is 204 and its rows are gone; a second delete is 404; /travel drops that row and its dialog for both people and keeps the refused one; 11 responses hold no member number
OK H1-H23
exit=0
```
H1 to H21 passed in the same run. The first run came before the last component edit, which adds
the refocus on Cancel after a refusal (see "Browser" below). The script was re-run on the final
tree: 23 `PASS` lines, `OK H1-H23`, `exit=0`.

## P8-42i block #10
```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```
The client sends to `` `/api/v1/loyalty/memberships/${membershipId}` ``, a template literal. The
`OK add forms intact` count of the quoted `'/api/v1/loyalty/memberships'` stays at one.

## No clock, no figures
- `grep -nE 'new Date\(|Date\.now\(|toISOString|parseFloat|toFixed|Math\.round|toLocaleString|Intl\.'`
  over the four touched components finds nothing (exit 1).
- The figures grep matches only SQL placeholders such as `$1` in the new SQL and its tests, as
  noted above. There are no money-shaped figures; fixture balances are single and double digits.

## Browser (scratch DB)

The harness is `travel-shots-i14.mjs` in the session scratchpad, a copy of `screenshots.mjs`. Setup:
- It used its own database, `b8_screens`, dropped afterwards, with fabricated rows.
- The refused membership is given a typed stay.
- Two memberships are given readings and a certificate: one is deleted at each size.
- `apps/web/.next/dev` and `.next/probe` were cleared first.
- `next.config.ts` was patched with `distDir` and `allowedDevOrigins` for the run, restored from
  its copy afterwards, and is not in `git status`.
- The DELETE requests were recorded from CDP's `Network.requestWillBeSent`.
- The DB rows were read with `psql`, as `membership,observations,instruments,stays`.

| step | desktop 1470x900 | phone 390x844 |
|---|---|---|
| trash icon | 32x32 on all 11 rows, after the camera, `text-gray-400` | 32x32 on all 10 rows, after the camera |
| open | open; focus on Cancel; dialog 511-959 x 294-606, inside the viewport | open; focus on Cancel; dialog 16-374 x 274-570, inside the viewport |
| Cancel | closed; focus on the trash icon; 0 DELETE requests | the same |
| Escape | closed; focus on the trash icon | the same |
| backdrop click | closed; focus on the trash icon; still 0 DELETE requests | the same |
| Delete on the membership with a stay | 1 DELETE to `/api/v1/loyalty/memberships/4`; dialog still open; alert `A hotel stay is recorded on this membership. Nothing was deleted.`; focus on Cancel; DB `1,1,0,1` before and after | the same |
| Delete on a membership with readings and a certificate | dialog showed `All its balance readings`, `1 certificate`; 1 DELETE to `/api/v1/loyalty/memberships/2`; row gone after refresh; DB `1,2,1,0` then `0,0,0,0` | the same with `/api/v1/loyalty/memberships/7`; DB `1,2,1,0` then `0,0,0,0` |
| horizontal scroll | none (1470/1470), before and after the delete | none (390/390), before and after the delete |
| console | 0 hydration warnings; the only error is the browser's own `Failed to load resource: ... 409 (Conflict)` | the same |

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i14/`:
- `desktop-1470-table.png`
- `desktop-1470-dialog.png`
- `desktop-1470-dialog-409.png`
- `desktop-1470-dialog-delete.png`
- `desktop-1470-after-delete.png`
- `phone-390-table.png`
- `phone-390-dialog.png`
- `phone-390-dialog-409.png`
- `phone-390-dialog-delete.png`
- `phone-390-after-delete.png`

There were two runs. The first showed focus on `BODY` after the 409, because the disabled Delete
button had dropped it. The refocus on Cancel was then added, and the table above is from the
second run.

## Scope (`git status --short`)
```
 M apps/web/app/api/v1/loyalty/loyaltyResponses.ts
 M apps/web/app/api/v1/loyalty/memberships/[id]/route.ts
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/components/LoyaltyRequest.tsx
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/lib/loyalty.test.ts
 M apps/web/lib/loyaltyAlertsUi.test.ts
 M apps/web/lib/loyaltyBalancesUi.test.ts
 M apps/web/lib/loyaltyBookingContract.test.ts
 M apps/web/lib/loyaltyChargeUi.test.ts
 M apps/web/lib/loyaltyFlightContract.test.ts
 M apps/web/lib/loyaltyRedemptionUi.test.ts
 M apps/web/lib/loyaltyStore.ts
 M apps/web/lib/loyaltyTransferUi.test.ts
 M apps/web/scripts/gifts-surface-check.mjs
 M packages/contracts/loyalty.test.ts
 M packages/contracts/loyalty.ts
?? apps/web/app/api/v1/loyalty/loyaltyDelete.test.ts
?? apps/web/components/LoyaltyDeleteMembership.tsx
?? apps/web/lib/loyaltyDeleteUi.test.ts
?? plan/tasks/P8-42i14-travel-delete-membership/
```
The two `packages/contracts` files are G1's, which this task did not edit. No migration and no
`db/schema.sql` change.

## A1 (G3 nits N1 and N2, REVIEW-1.md)

### N1: a redemption link racing the delete
**Fix.** In `deleteMembership` (`lib/loyaltyStore.ts`), right after the membership's `FOR UPDATE`
and before the reference check, the delete now runs:

```
SELECT 1 FROM loyalty_instruments WHERE membership_id = $1 FOR UPDATE
```

A comment there and the block comment above the function say why. A redemption's `instrument_id`
foreign key checks the instrument row, not the membership, so the membership lock did not
serialize it.

**Test.** New integration test `T42i14-I6` in `app/api/v1/loyalty/loyaltyDelete.test.ts` uses two
connections. This order is made deterministic:
1. Connection A opens a transaction and points another membership's award-stay redemption at one
   of the target's instruments (`UPDATE … SET instrument_id`). A does not commit.
2. The DELETE starts. After 400 ms it has still not answered: it is waiting on the instrument row.
3. A commits.
4. The DELETE answers 409 `MEMBERSHIP_IN_USE` with the redemption sentence.
5. The redemption's `instrument_id` still equals the instrument, never NULL. The membership, its
   2 instruments and its 2 readings are all still there.

**Mutation A1-M1.** Drop the instruments lock. I6 then fails with
`AssertionError: expected 204 to be 409`. Without the lock, the check missed the uncommitted link
and the instruments DELETE waited for A. It then deleted the instrument, and ON DELETE SET NULL
emptied the link: this is the silent unlink the reviewer described.

### N2: a 404 after a lost 204
**Fix.** `components/LoyaltyRequest.tsx`: `sendDelete` now returns `DeleteResult`. A refusal
carries its HTTP `status`, or `null` when the server was not reached.

`deleteDialogAction` (`components/LoyaltyDeleteMembership.tsx`) treats a 404 as success: it closes
the dialog and refreshes. Any other refusal still keeps the dialog open with its message.

**Test.** `T42i14-U2` gained these assertions:
- A fake send answering 404 `No such record.` gives `{ sent: true, error: null }`, with one close
  and one refresh.
- An unreachable server still shows its message, and the dialog does not close.
- The `sendDelete` assertions now include the status: 409, 404 and `null`.

**Mutation A1-M2.** Show the 404 as an error again. U2 fails.

### Mutations (script `mut/mutA1.py` in the session scratchpad)
```
== A1-M1 instruments lock dropped (N1)
    × T42i14-I6: a redemption pointed at one of its certificates while the delete starts is never silently unlinked; the delete is refused 438ms
    Tests  1 failed | 5 passed (6)
    reverted byte-identical: True
== A1-M2 a 404 shown as an error again (N2)
    × T42i14-U2: Cancel sends nothing; Delete sends DELETE to the exact path; a refusal keeps the dialog open with the message; a 404 closes and refreshes 5ms
    Tests  1 failed | 1 passed (2)
    reverted byte-identical: True
```

### Re-runs on the A1 tree
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  140 passed (140)
      Tests  1514 passed (1514)
   Start at  18:58:43
   Duration  8.59s (tests 59%, import 26%, transform 13%, worker 2%)

    Isolate  140 workers spawned · ~144ms startup each (spawn + environment, per file)
             at least ~2.73s faster with isolate: false — reuses workers across files instead of one per file
$ P8-42i block #4 (whole integration suite)
0 483 0
T42i14-I count 6
dom=10
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
$ P8-42i block #10
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
$ shasum -a 256 packages/contracts/loyalty.ts packages/contracts/loyalty.test.ts | cut -c1-12
4974d5f8bfb1
31c4d4822014
```

### Notes
- The integration count is 483: the 482 from before plus I6.
- The unit counts are unchanged: N2's assertions were added inside U2.
- The contract digests match GATES.md G1's frozen values.
- A1 started no dev server and did not touch `next.config.ts`.
- Files changed by A1:
  - `lib/loyaltyStore.ts`
  - `components/LoyaltyRequest.tsx`
  - `components/LoyaltyDeleteMembership.tsx`
  - `app/api/v1/loyalty/loyaltyDelete.test.ts`
  - `lib/loyaltyDeleteUi.test.ts`
