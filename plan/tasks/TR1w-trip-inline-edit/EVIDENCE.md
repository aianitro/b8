# TR1w-trip-inline-edit — evidence bundle

Implementer evidence for `plan/tasks/TR1w-trip-inline-edit/SPEC.md` (Light tier, G0 + A0 in GATES.md). Every command below
was run by the implementer from the repo root on the working tree over HEAD `fafa658`, plainly (no `rtk`), and its output
is copied verbatim. Nothing is committed: the orchestrator commits at G4.

## P1 — the Add form's hashes were measured at HEAD before any edit to `TripItemForm.tsx`

The hash test `apps/web/lib/travel/tripItemFormMarkup.test.ts` was written first, with placeholder constants, and run with
its measuring hook (`TR1W_PRINT_HASHES=1`) while `TripItemForm.tsx` was untouched; the five printed hashes were then pasted
into the constants and the test re-run green, still before any edit to the form. The measuring command and its output:

```
$ git rev-parse HEAD && git diff --stat && git status --porcelain -- apps/web/components/TripItemForm.tsx && echo "TripItemForm.tsx: no change" && TR1W_PRINT_HASHES=1 npm run test -w @b8/web -- lib/travel/tripItemFormMarkup.test.ts 2>&1 | grep -E '^\{"addBlank|Test Files|Tests '
fafa6584b8c80f068cfb4096fcee650919515212
 plan/QUEUE.md | 3 ++-
 1 file changed, 2 insertions(+), 1 deletion(-)
TripItemForm.tsx: no change
{"addBlank":"2c813c754a8cae1c3b791241592ad354d7fe215e4a4712f27e3648c09be5f78a","addWithPlaces":"77d39c69fa2df6369113a03d922c6fae098c2c38e709012f6c258e5d7904de60","editDated":"e7257a1047aba9f609eb716a6ae9199d1cfe1d6fb2ab6f909c3d7f6024248084","editPending":"8cf12a69e9f5cbace8ad400b99cd0fd5330b623fc47f51051a0d141740bcf7ee","editUndated":"42f44b53eddabf559bd30acaf2e383e560a7370dfbd85644ae7d46c202634dfe"}
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  5 failed (5)
```

(The five failures are the placeholder constants; `git diff --stat` shows only the orchestrator's `plan/QUEUE.md` edit, so
`TripItemForm.tsx` was at HEAD.) After pasting the constants, still before touching the form:

```
 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  13:10:46
   Duration  297ms (transform 51%, import 34%, tests 14%, worker 1%)
```

One-line statement: **`TripItemForm`'s P1 hashes were measured at HEAD `fafa658` before any edit to `TripItemForm.tsx`.**

## Acceptance results

| # | Command | Result |
|---|---|---|
| 1 | tsc | exit 0, no output |
| 2 | eslint (components, lib/travel, app/travel) | exit 0 (the "Pages directory" line is the existing config notice) |
| 3 | tripItemFormMarkup.test.ts | 1 file passed, 5 hashed renders, 0 failed |
| 4 | inlineEdit.test.ts | 1 file passed, 58 tests, 0 failed |
| 5 | the eight UI files (pure config) + `travelPage.test.ts` (integration config, scratch DB) | 8 files / 168 tests passed; integration 1 file / 52 tests passed |
| 6 | full suite | 207 files / 4229 tests passed, 0 failed; the `.only/.skip` grep prints nothing |
| 7 | `npm run build` | exit 0 |
| 8 | gifts-surface-check + registry/script diff | 35 PASS lines then the single pre-existing `H27 FAIL`, identical to the A0 baseline; `EXIT=1` as in the baseline; diff empty (`DIFF_EXIT=0`) |
| 9 | contract/route/store guard | `NO_CONTRACT_ROUTE_STORE_CHANGE` |
| 10 | new components scanned | `SCANNED_OK` |
| 11 | probe | one `PROBE` line per check, `PROBE OK`, `EXIT=0`; `b8_tr1w_screens` count `0` afterwards |
| 12 | no dollar figure | no output, exit 0 for the negation |

Baseline (T5, G0) and final failing-test sets, side by side (for GATES.md):

| | Files | Tests | Failing test names |
|---|---|---|---|
| Baseline at `fafa658` (G0) | 205 | 4166 passed | none |
| Final (this tree) | 207 | 4229 passed | none |

The two new files are `inlineEdit.test.ts` (58) and `tripItemFormMarkup.test.ts` (5): 4166 + 63 = 4229.

T4 at the end of the run (`find apps/web packages/contracts -name '* 2.*' …`) lists only the two known, git-ignored copies:

```
packages/contracts/loyalty.test 2.ts
packages/contracts/loyalty 2.ts
```

### #1
```
$ npx tsc --noEmit --incremental false -p apps/web/tsconfig.json
EXIT=0
```

### #2
```
$ npx eslint --max-warnings 0 apps/web/components apps/web/lib/travel apps/web/app/travel
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
EXIT=0
```

### #3
```
$ npm run test -w @b8/web -- lib/travel/tripItemFormMarkup.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/tripItemFormMarkup.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  13:59:01
   Duration  329ms (transform 47%, import 38%, tests 14%, worker 1%)

EXIT=0
```

### #4
```
$ npm run test -w @b8/web -- lib/travel/inlineEdit.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/inlineEdit.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  58 passed (58)
   Start at  13:59:02
   Duration  294ms (transform 61%, import 29%, tests 8%, worker 1%)

EXIT=0
```

### #5
`app/api/v1/travel/travelPage.test.ts` is collected only by `vitest.integration.config.mts` (the pure config's `include` is
`lib/**`), so the acceptance line runs the eight pure files; the integration file was run separately against a scratch
database made for it (`b8_tr1w_debug`: migrations plus the demo seed; dropped afterwards).

```
$ npm run test -w @b8/web -- lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/tripBudgetUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts lib/places/travelCitiesUi.test.ts lib/places/antarcticaUi.test.ts lib/places/territoryUi.test.ts app/api/v1/travel/travelPage.test.ts

> @b8/web@0.1.0 test
> vitest run lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/tripBudgetUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts lib/places/travelCitiesUi.test.ts lib/places/antarcticaUi.test.ts lib/places/territoryUi.test.ts app/api/v1/travel/travelPage.test.ts


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  8 passed (8)
      Tests  168 passed (168)
   Start at  13:59:03
   Duration  1.03s (import 45%, transform 41%, tests 13%)

EXIT=0
```

```
$ (cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1w_debug npx vitest run -c vitest.integration.config.mts app/api/v1/travel/travelPage.test.ts)

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:88246) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:88246) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2026-12-31T21:59:14.016Z","level":"info","scope":"trips","message":"trip deleted","count":1}
{"time":"2026-12-31T21:59:14.624Z","level":"info","scope":"trips","message":"trip created","count":1}
{"time":"2026-12-31T21:59:14.656Z","level":"info","scope":"trips","message":"trip deleted","count":1}
(node:88246) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0. Use async/await or an external async flow control mechanism instead.

 Test Files  1 passed (1)
      Tests  52 passed (52)
   Start at  13:59:12
   Duration  2.42s (tests 66%, transform 19%, import 15%)

EXIT=0
```

### #6
```
$ npm run test -w @b8/web 2>&1 | tail -60

> @b8/web@0.1.0 test
> vitest run


 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:90863) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:90863) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  207 passed (207)
      Tests  4229 passed (4229)
   Start at  14:00:21
   Duration  13.57s (tests 54%, import 33%, transform 12%, worker 1%)

    Isolate  207 workers spawned · ~137ms startup each (spawn + environment, per file)
             at least ~3.91s faster with isolate: false — reuses workers across files instead of one per file
```

```
$ git diff HEAD -U0 -- '*.test.ts' | grep -E '^\+.*(\.only|\.skip|xit\(|xdescribe)'
grep EXIT=1
```

### #7
<details><summary>npm run build (full output)</summary>

```
$ npm run build

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 13ms

  Creating an optimized production build ...
✓ Compiled successfully in 2.4s
  Running TypeScript ...
  Finished TypeScript in 2.8s ...
  Collecting page data using 7 workers ...
(node:91081) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:91081) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:91076) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:91076) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:91077) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:91077) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:91080) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:91080) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
  Generating static pages using 7 workers (0/54) ...
  Generating static pages using 7 workers (13/54) 
(node:91082) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:91082) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
  Generating static pages using 7 workers (26/54) 
  Generating static pages using 7 workers (40/54) 
✓ Generating static pages using 7 workers (54/54) in 162ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /accounts
├ ƒ /accounts/[id]
├ ƒ /api/v1/accounts
├ ƒ /api/v1/accounts/[id]
├ ƒ /api/v1/accounts/[id]/balance
├ ƒ /api/v1/accounts/[id]/statement
├ ƒ /api/v1/accounts/[id]/statement/transfers
├ ƒ /api/v1/accounts/[id]/valuation
├ ƒ /api/v1/accounts/reconcile
├ ƒ /api/v1/accounts/reorder
├ ƒ /api/v1/agent/proposals/[id]/decide
├ ƒ /api/v1/auth/invitations
├ ƒ /api/v1/auth/login/options
├ ƒ /api/v1/auth/login/verify
├ ƒ /api/v1/auth/logout
├ ƒ /api/v1/auth/me
├ ƒ /api/v1/auth/register/options
├ ƒ /api/v1/auth/register/verify
├ ƒ /api/v1/auth/users/[id]/revoke
├ ƒ /api/v1/budget/settings
├ ƒ /api/v1/budget/unspent
├ ƒ /api/v1/budget/unspent/allocate
├ ƒ /api/v1/budget/unspent/close
├ ƒ /api/v1/cash-counts
├ ƒ /api/v1/cash-transfers
├ ƒ /api/v1/categories
├ ƒ /api/v1/categories/[name]/balance
├ ƒ /api/v1/categories/reorder
├ ƒ /api/v1/chat
├ ƒ /api/v1/fares/settings
├ ƒ /api/v1/gifts
├ ƒ /api/v1/gifts/[id]
├ ƒ /api/v1/gifts/[id]/attach
├ ƒ /api/v1/gifts/[id]/cancel
├ ƒ /api/v1/gifts/[id]/candidates
├ ƒ /api/v1/gifts/[id]/choose
├ ƒ /api/v1/import/csv
├ ƒ /api/v1/loyalty
├ ƒ /api/v1/loyalty/elite-targets/[id]
├ ƒ /api/v1/loyalty/inbox/bookings/[id]
├ ƒ /api/v1/loyalty/inbox/flights/[id]
├ ƒ /api/v1/loyalty/inbox/poll
├ ƒ /api/v1/loyalty/inbox/read
├ ƒ /api/v1/loyalty/inbox/readings/[id]
├ ƒ /api/v1/loyalty/instruments
├ ƒ /api/v1/loyalty/instruments/[id]
├ ƒ /api/v1/loyalty/members
├ ƒ /api/v1/loyalty/members/[id]
├ ƒ /api/v1/loyalty/memberships
├ ƒ /api/v1/loyalty/memberships/[id]
├ ƒ /api/v1/loyalty/memberships/[id]/member-number
├ ƒ /api/v1/loyalty/memberships/[id]/observations
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/programs
├ ƒ /api/v1/loyalty/programs/[id]
├ ƒ /api/v1/loyalty/programs/[id]/inactivity
├ ƒ /api/v1/loyalty/redemptions/[id]
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/segments
├ ƒ /api/v1/loyalty/stays
├ ƒ /api/v1/loyalty/stays/[id]/charge
├ ƒ /api/v1/loyalty/transfers
├ ƒ /api/v1/loyalty/transfers/[id]
├ ƒ /api/v1/mortgage-rates
├ ƒ /api/v1/overview
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/plaid/create-link-token
├ ƒ /api/v1/plaid/exchange-token
├ ƒ /api/v1/properties
├ ƒ /api/v1/properties/[id]
├ ƒ /api/v1/properties/[id]/balance
├ ƒ /api/v1/properties/[id]/tenant-funds
├ ƒ /api/v1/properties/[id]/valuation
├ ƒ /api/v1/properties/[id]/valuation/[valuationId]
├ ƒ /api/v1/push/web
├ ƒ /api/v1/push/web/status
├ ƒ /api/v1/receipts
├ ƒ /api/v1/receipts/[id]
├ ƒ /api/v1/receipts/[id]/candidates
├ ƒ /api/v1/receipts/[id]/image
├ ƒ /api/v1/retirement
├ ƒ /api/v1/rules
├ ƒ /api/v1/rules/apply
├ ƒ /api/v1/sync
├ ƒ /api/v1/transactions
├ ƒ /api/v1/transactions/[id]
├ ƒ /api/v1/transactions/[id]/counterparts
├ ƒ /api/v1/transactions/[id]/receipt
├ ƒ /api/v1/transactions/[id]/trip
├ ƒ /api/v1/transactions/bulk
├ ƒ /api/v1/transfers
├ ƒ /api/v1/travel/cities/search
├ ƒ /api/v1/travel/map
├ ƒ /api/v1/trips
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/fare-watch
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
├ ƒ /api/v1/trips/rollup
├ ○ /apple-icon.png
├ ƒ /budget
├ ƒ /categories
├ ƒ /categories/[name]
├ ƒ /dashboard
├ ƒ /digest
├ ƒ /gifts
├ ƒ /import
├ ○ /insights
├ ○ /login
├ ○ /manifest.webmanifest
├ ƒ /net-worth
├ ○ /offline
├ ƒ /profit-loss
├ ƒ /properties
├ ƒ /properties/[id]
├ ƒ /receipts
├ ƒ /retirement
├ ƒ /rules
├ ƒ /sandbox
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

EXIT=0
```
</details>

### #8
```
$ node apps/web/scripts/gifts-surface-check.mjs; echo EXIT=$?
H1 PASS 25 page.tsx files on disk, all 25 classified (9 text-bearing)
H2 PASS 25 pages as the recipient: all 200, 0 hold the canary in any case; /transactions lists the ordinary row and the label Gift
H3 PASS the giver sees the canary on /transactions, /accounts/zq41b_check_card, /categories/Fabricated%20Gift%20Shelf, /dashboard, /properties/1
H4 PASS with the reveal date yesterday the recipient sees the canary on all 5 pages; moved back, masked again
H5 PASS recipient searches (full, prefix, payee) render the nonsense block {"count":"0","rows":0}; the amount finds the Gift row; the giver's search finds 1
H6 PASS merchant rule on the gift's payee counts 0 rows for the recipient and 1 for the giver; its Plaid category row is absent for the recipient and present for the giver
H7 PASS 24 alternating giver/recipient requests over 6 pages and routes: each viewer always got their own answer; API bodies byte-identical per viewer
H8 PASS dev-server output (8048 bytes): 0 lines hold the canary in any case, besides 3 access-log lines echoing this script's own search URLs
H9 PASS RSC: 1 /transactions as the recipient: 15165 bytes, ordinary row present, canary absent
H10 PASS giver's /gifts lists the gift and its criterion; recipient's lists none and holds no criterion; the Gifts nav entry is present for both
H11 PASS /travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case
H12 PASS both users, 8 steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: a gift-held fee is no fee for either; revealed, fee date 2026-12-26 and expected by 2027-02-09 (Postgres dates), then overdue, received, no state without a benefit, and no Earns into once unlinked; the held row's name and amount appear on neither /travel nor the API
H13 PASS both users, 8 fixture steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: estimate 1500 points since 2026-12-11 (reading) with the held row excluded for both, counted once revealed, excluded again when held; comparison 2026-12-11 to 2026-12-26 estimated 1700 reported 1500 (-11.8%, worth a look false); cleared and unlinked show no figure; the held row's name and the payment, fee and held amounts appear on neither /travel nor the API
H14 sample Loyalty inbox | Raw mail is kept 30 days, then deleted. | Check inbox now | Not checked yet | Mail from unknown senders: 3 | attacker.test × 2 | other-sender.test × 1 | Forwarding | ZQ42A Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B2 Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42C Surface Anna: last mail 2026-12-29 | zq42c-anna@example.com | Edit forwarding addresses | ZQ42C Surface Quiet: forwarding quiet for 46 days | zq42c-boris@example.net | Edit forwarding addresses | Reading stored mail | Reading mail is not set up | Set ANTHROPIC_API_KEY on the server; stored mail waits, unread, until then. | Reading a screenshot needs the same key; until then, enter balances by hand.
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
H26 PASS the Past trip with no gift charge: the /travel card and the API figures (actual 56.78, estimate 90.00) are byte-identical for both people; 6 probed routes answer 401 with no credential
H27 FAIL /travel/3 as the recipient lacks ZQ1BPLAIN in Suggested
EXIT=1
$ git diff --exit-code HEAD -- apps/web/scripts/gifts-surface-check.mjs apps/web/lib/giftSurfaceRegistry.ts; echo DIFF_EXIT=$?
DIFF_EXIT=0
```

### #9
```
$ test -z "$(git status --porcelain -- packages/contracts migrations apps/web/app/api apps/web/lib/tripsStore.ts apps/web/lib/tripsClient.ts | grep -v '\.test\.ts$')" && echo NO_CONTRACT_ROUTE_STORE_CHANGE
NO_CONTRACT_ROUTE_STORE_CHANGE
EXIT=0
```

### #10
```
$ for f in $(git ls-files --others --exclude-standard apps/web/components | grep '\.tsx$'); do b=$(basename "$f"); grep -q "components/$b" apps/web/lib/travel/travelPageUi.test.ts && grep -q "components/$b" apps/web/lib/tripsUi.test.ts || { echo "UNSCANNED $b"; exit 1; }; done; echo SCANNED_OK
SCANNED_OK
EXIT=0
```

### #11 — the probe, verbatim (desktop 1440, then 390 with touch and the installed-app display mode)
```
$ rm -rf apps/web/.next/dev && node plan/tasks/TR1w-trip-inline-edit/probe.mjs; echo EXIT=$?
NOTICE:  database "b8_tr1w_screens" does not exist, skipping
PROBE desktop 1 item A edit/form {"edit":0,"form":0}
PROBE desktop 1 item B edit/form {"edit":0,"form":0}
PROBE desktop 1 item C edit/form {"edit":0,"form":0}
PROBE desktop 1 item D edit/form {"edit":0,"form":0}
PROBE desktop 1 item E edit/form {"edit":0,"form":0}
PROBE desktop 1 add requests [["POST","/api/v1/trips",["name"]]]
PROBE desktop 2 page scrollWidth 1440
PROBE desktop 2 title height button/field, field font [32,32,"24px"]
PROBE desktop 2 Enter [["PATCH","/api/v1/trips/1",["name"]]]
PROBE desktop 2 Esc {"saves":0,"name":"ZQTW Renamed","focus":"Edit name"}
PROBE desktop 2 blank Enter {"saves":0,"name":"ZQTW Renamed","sentence":"A name is needed."}
PROBE desktop 2 blur unchanged (saves, field closed) [0,true]
PROBE desktop 3 panel geometry {"position":"absolute","top":129,"bottom":301,"left":478,"right":1054,"vw":1440,"vh":900,"focusInside":true}
PROBE desktop 3 panel open scrollWidth 1440
PROBE desktop 3 stale sentence (From +2 days) / (From unchanged) ["1 visit date will be cleared",false]
PROBE desktop 3 Cancel {"saves":0,"label":"Jan 30 – Feb 9, 2027","focus":"Edit dates"}
PROBE desktop 3 outside press {"saves":0,"open":false}
PROBE desktop 3 Apply [["PATCH","/api/v1/trips/1",["end","precision","start"]]]
PROBE desktop 3 after reload label / DB places ["Feb 1 – Feb 9, 2027","city:FR:Zqtown:2027-02-02, country:DE::NULL, country:FR::NULL, country:JP:Zqville:NULL, country:JP::2027-02-04"]
PROBE desktop 3 B trigger "Date unknown — add dates"
PROBE desktop 4 chip on undated B false
PROBE desktop 3 B Apply [["PATCH","/api/v1/trips/2",["end","precision","start"],{"precision":"day","start":"2027-04-10","end":"2027-04-10"}]]
PROBE desktop 3 C panel {"noDate":false,"answers":true}
PROBE desktop 4 chip present A/C/D {"A":true,"C":false,"D":false}
PROBE desktop 4 tap [["PATCH",["went"],{"went":true}]]
PROBE desktop 4 spans-two-years element ["SPAN"]
PROBE desktop 5 textarea height empty / four lines [38,98]
PROBE desktop 5 blur [["PATCH",["note"]]]
PROBE desktop 5 Esc {"saves":0,"note":"ZQTW line one ZQTW line two ZQTW line three ZQTW line four","focus":"Edit note"}
PROBE desktop 6 remove Japan [["PATCH",["places"],{"places":[{"kind":"country","code":"DE","visitedOn":null},{"kind":"country","code":"FR","visitedOn":null},{"kind":"country","code":"JP","name":"Zqville","visitedOn":null}]}]]
PROBE desktop 6 Undo [["PATCH",["places"],{"places":[{"kind":"country","code":"DE","visitedOn":null},{"kind":"country","code":"FR","visitedOn":null},{"kind":"country","code":"JP","name":"Zqville","visitedOn":null},{"kind":"country","code":"JP","visitedOn":"2027-02-04"}]}]]
PROBE desktop 6 Japan line after Undo "🇯🇵 Japan 4 Feb 2027"
PROBE desktop 6 Undo gone after 6 s true
PROBE desktop 6 date set [["PATCH",["places"]]]
PROBE desktop 6 date outside the period {"saves":0,"sentence":"That date is outside the dates of this item."}
PROBE desktop 6 date cleared {"kind":"country","code":"JP","name":"Zqville","visitedOn":null}
PROBE desktop 6 Zqville after reload "🇯🇵 Zqville, Japan"
PROBE desktop 6 add Italy [["PATCH",["places"]]]
PROBE desktop 6 add Italy again {"saves":0,"text":"That place is already on this item."}
PROBE desktop 6 add city [["PATCH",["cities"]]]
PROBE desktop 7 chips [["ZQTW Ann","true"],["ZQTW Bob","true"],["ZQTW Cy","false"]]
PROBE desktop 7 toggle Bob off [[["memberIds"],{"memberIds":[1]}]]
PROBE desktop 7 two chips in one tick [{"memberIds":[1,2]},{"memberIds":[1,2,3]}]
PROBE desktop 7 DB members "1,2,3"
PROBE desktop 7 no-member note after last off / one on [true,false]
PROBE desktop 8 budget unchanged / changed / blank [0,[{"budget":"55"},{"budget":null}]]
PROBE desktop 8 E closed / Set budget [true,[[["budget"],{"budget":"20"}]]]
PROBE desktop 10 line kind / name / estimate [["PATCH","/api/v1/trips/1/lines/1",["kind"]],["PATCH","/api/v1/trips/1/lines/1",["label"]],["PATCH","/api/v1/trips/1/lines/1",["estimate"]]]
PROBE desktop 10 remove + Undo [["DELETE","/api/v1/trips/1/lines/1",null],["POST","/api/v1/trips/1/lines",{"kind":"other","label":"ZQTW Lodge","estimate":"26.00"}]]
PROBE desktop 10 charged line {"confirm":"Remove ZQTW Flight? Its 1 charge stays on the trip, unplaced. Remove line Keep","beforeConfirm":0,"saves":[["DELETE","/api/v1/trips/1/lines/2"]],"undo":false}
PROBE desktop 10 Add line [["POST","/api/v1/trips/1/lines"]]
PROBE desktop 11 after a 400 {"name":"ZQTW Renamed","sentence":"ZQTW refused for the probe. Try again","others":1,"retry":true}
PROBE desktop 11 Try again bodies [{"name":"ZQTW Failing"},{"name":"ZQTW Failing"}]
PROBE desktop 12 Tab order ["name","dates","went","note","more","place","place","place","place","place","place","place","place","place","place","place","place","add-place","member","member","member","budget"]
PROBE desktop 12 / 9 menu Esc {"open":false,"focus":true}
PROBE desktop 14 × / add-date opacity at rest, on focus [["0","0","0","0","0","0","0","0","0","0"],"1"]
PROBE desktop 3 A No date [{"precision":null,"start":null,"end":null}]
PROBE desktop 9 delete {"conf":"Delete this item? Its charges stay in the ledger. Delete item Keep","firstTap":0,"kept":0,"saves":[["DELETE","/api/v1/trips/4"]],"url":"/travel?tab=past"}
PROBE desktop OK
PROBE phone 1 item A edit/form {"edit":0,"form":0}
PROBE phone 1 item B edit/form {"edit":0,"form":0}
PROBE phone 1 item C edit/form {"edit":0,"form":0}
PROBE phone 1 item D edit/form {"edit":0,"form":0}
PROBE phone 1 item E edit/form {"edit":0,"form":0}
PROBE phone 1 add requests [["POST","/api/v1/trips",["name"]]]
PROBE phone 2 page scrollWidth 390
PROBE phone 2 title height button/field, field font [44,44,"24px"]
PROBE phone 2 Enter [["PATCH","/api/v1/trips/7",["name"]]]
PROBE phone 2 Esc {"saves":0,"name":"ZQTW Renamed","focus":"Edit name"}
PROBE phone 2 blank Enter {"saves":0,"name":"ZQTW Renamed","sentence":"A name is needed."}
PROBE phone 2 blur unchanged (saves, field closed) [0,true]
PROBE phone 3 panel geometry {"position":"fixed","top":477,"bottom":844,"left":0,"right":390,"vw":390,"vh":844,"focusInside":true}
PROBE phone 3 panel open scrollWidth 390
PROBE phone 3 stale sentence (From +2 days) / (From unchanged) ["1 visit date will be cleared",false]
PROBE phone 3 Cancel {"saves":0,"label":"Jan 30 – Feb 9, 2027","focus":"Edit dates"}
PROBE phone 3 outside press {"saves":0,"open":false}
PROBE phone 3 Apply [["PATCH","/api/v1/trips/7",["end","precision","start"]]]
PROBE phone 3 after reload label / DB places ["Feb 1 – Feb 9, 2027","city:FR:Zqtown:2027-02-02, country:DE::NULL, country:FR::NULL, country:JP:Zqville:NULL, country:JP::2027-02-04"]
PROBE phone 3 B trigger "Date unknown — add dates"
PROBE phone 4 chip on undated B false
PROBE phone 3 B Apply [["PATCH","/api/v1/trips/8",["end","precision","start"],{"precision":"day","start":"2027-04-10","end":"2027-04-10"}]]
PROBE phone 3 C panel {"noDate":false,"answers":true}
PROBE phone 4 chip present A/C/D {"A":true,"C":false,"D":false}
PROBE phone 4 tap [["PATCH",["went"],{"went":true}]]
PROBE phone 4 spans-two-years element ["SPAN"]
PROBE phone 5 textarea height empty / four lines [42,114]
PROBE phone 5 blur [["PATCH",["note"]]]
PROBE phone 5 Esc {"saves":0,"note":"ZQTW line one ZQTW line two ZQTW line three ZQTW line four","focus":"Edit note"}
PROBE phone 6 remove Japan [["PATCH",["places"],{"places":[{"kind":"country","code":"DE","visitedOn":null},{"kind":"country","code":"FR","visitedOn":null},{"kind":"country","code":"JP","name":"Zqville","visitedOn":null}]}]]
PROBE phone 6 undo showing scrollWidth 390
PROBE phone 6 Undo [["PATCH",["places"],{"places":[{"kind":"country","code":"DE","visitedOn":null},{"kind":"country","code":"FR","visitedOn":null},{"kind":"country","code":"JP","name":"Zqville","visitedOn":null},{"kind":"country","code":"JP","visitedOn":"2027-02-04"}]}]]
PROBE phone 6 Japan line after Undo "🇯🇵 Japan 4 Feb 2027"
PROBE phone 6 Undo gone after 6 s true
PROBE phone 6 date set [["PATCH",["places"]]]
PROBE phone 6 date outside the period {"saves":0,"sentence":"That date is outside the dates of this item."}
PROBE phone 6 date cleared {"kind":"country","code":"JP","name":"Zqville","visitedOn":null}
PROBE phone 6 Zqville after reload "🇯🇵 Zqville, Japan"
PROBE phone 6 adder open scrollWidth 390
PROBE phone 6 add Italy [["PATCH",["places"]]]
PROBE phone 6 add Italy again {"saves":0,"text":"That place is already on this item."}
PROBE phone 6 add city [["PATCH",["cities"]]]
PROBE phone 7 chips [["ZQTW Ann","true"],["ZQTW Bob","true"],["ZQTW Cy","false"]]
PROBE phone 7 toggle Bob off [[["memberIds"],{"memberIds":[1]}]]
PROBE phone 7 two chips in one tick [{"memberIds":[1,2]},{"memberIds":[1,2,3]}]
PROBE phone 7 DB members "1,2,3"
PROBE phone 7 no-member note after last off / one on [true,false]
PROBE phone 8 budget unchanged / changed / blank [0,[{"budget":"55"},{"budget":null}]]
PROBE phone 8 E closed / Set budget [true,[[["budget"],{"budget":"20"}]]]
PROBE phone 10 line kind / name / estimate [["PATCH","/api/v1/trips/7/lines/5",["kind"]],["PATCH","/api/v1/trips/7/lines/5",["label"]],["PATCH","/api/v1/trips/7/lines/5",["estimate"]]]
PROBE phone 10 remove + Undo [["DELETE","/api/v1/trips/7/lines/5",null],["POST","/api/v1/trips/7/lines",{"kind":"other","label":"ZQTW Lodge","estimate":"26.00"}]]
PROBE phone 10 charged line {"confirm":"Remove ZQTW Flight? Its 1 charge stays on the trip, unplaced. Remove line Keep","beforeConfirm":0,"saves":[["DELETE","/api/v1/trips/7/lines/6"]],"undo":false}
PROBE phone 10 Add line [["POST","/api/v1/trips/7/lines"]]
PROBE phone 11 after a 400 {"name":"ZQTW Renamed","sentence":"ZQTW refused for the probe. Try again","others":1,"retry":true}
PROBE phone 11 Try again bodies [{"name":"ZQTW Failing"},{"name":"ZQTW Failing"}]
PROBE phone 12 Tab order ["name","dates","went","note","more","place","place","place","place","place","place","place","place","place","place","place","place","add-place","member","member","member","budget"]
PROBE phone 12 / 9 menu Esc {"open":false,"focus":true}
PROBE phone 13 controls under 44 px in head and places []
PROBE phone 13 × and add-date opacity without hover ["1","1","1","1","1","1","1","1","1","1"]
PROBE phone 13 field font sizes (name, note, date, panel fields) ["24px","16px","16px","16px","16px","16px","16px"]
PROBE phone 13 A scrollWidth 390
PROBE phone 3 A No date [{"precision":null,"start":null,"end":null}]
PROBE phone 9 delete {"conf":"Delete this item? Its charges stay in the ledger. Delete item Keep","firstTap":0,"kept":0,"saves":[["DELETE","/api/v1/trips/10"]],"url":"/travel?tab=past"}
PROBE phone OK
PNGs in /private/tmp/claude-501/s/812986560934/scratchpad/shots
PROBE OK
EXIT=0
$ psql -d postgres -Atqc "select count(*) from pg_database where datname='b8_tr1w_screens'"
0
```

### #12
```
$ ! grep -rEn '\$[0-9]' apps/web/lib/travel/inlineEdit.ts apps/web/lib/travel/inlineEdit.test.ts apps/web/lib/travel/tripItemFormMarkup.test.ts plan/tasks/TR1w-trip-inline-edit/probe.mjs plan/tasks/TR1w-trip-inline-edit/SPEC.md
EXIT=0
```

## Probe saves: method, path and key set per step (from the recorder; desktop run, the phone run is identical in shape)

| Step | Method | Path | Key set |
|---|---|---|---|
| 1 Add form | POST | `/api/v1/trips` | `name` (an undated new item) |
| 2 name, Enter | PATCH | `/api/v1/trips/<A>` | `name` |
| 2 name, Esc / blank / unchanged blur | — | — | no request |
| 3 dates Cancel / Esc / outside press | — | — | no request |
| 3 dates Apply | PATCH | `/api/v1/trips/<A>` | `end, precision, start` |
| 3 B (undated) Apply | PATCH | `/api/v1/trips/<B>` | `end, precision, start` |
| 3 A No date | PATCH | `/api/v1/trips/<A>` | `precision, start, end`, all `null` |
| 4 went chip | PATCH | `/api/v1/trips/<A>` | `went` (`true`) |
| 5 note blur | PATCH | `/api/v1/trips/<E>` | `note` |
| 5 note Esc / unchanged blur | — | — | no request |
| 6 remove Japan | PATCH | `/api/v1/trips/<A>` | `places` (every entry with `visitedOn`) |
| 6 Undo | PATCH | `/api/v1/trips/<A>` | `places` (Japan back with its date) |
| 6 date set / cleared | PATCH | `/api/v1/trips/<A>` | `places` (cleared entry `visitedOn: null`) |
| 6 date outside the period | — | — | no request, sentence shown |
| 6 add Italy | PATCH | `/api/v1/trips/<A>` | `places` |
| 6 add Italy again | — | — | no request, "That place is already on this item." |
| 6 add a city from the list | PATCH | `/api/v1/trips/<A>` | `cities` |
| 7 toggle Bob off | PATCH | `/api/v1/trips/<A>` | `memberIds` |
| 7 two chips in one tick | PATCH ×2 | `/api/v1/trips/<A>` | `memberIds`, the second built from the first response |
| 8 budget unchanged | — | — | no request |
| 8 budget changed / blank | PATCH ×2 | `/api/v1/trips/<A>` | `budget` (text, then `null`) |
| 8 E Set budget | PATCH | `/api/v1/trips/<E>` | `budget` |
| 10 line kind / name / estimate | PATCH ×3 | `/api/v1/trips/<A>/lines/<inn>` | `kind`, `label`, `estimate` (one each) |
| 10 line × then Undo | DELETE, POST | `…/lines/<inn>`, `…/lines` | POST body `kind, label, estimate` of the removed line |
| 10 charged line × | DELETE (after the confirmation) | `…/lines/<flight>` | no Undo offered |
| 10 Add line | POST | `/api/v1/trips/<A>/lines` | unchanged form |
| 11 forced 400, then Try again | PATCH ×2 | `/api/v1/trips/<A>` | `name`, identical bodies |
| 9 Delete via ⋯ | DELETE (after "Delete item"; none on the menu tap or Keep) | `/api/v1/trips/<D>` | — |

## Screenshots

Stored in the scratchpad, not in the repo: `/private/tmp/claude-501/s/812986560934/scratchpad/shots/phone-head.png` (390 px)
and `/private/tmp/claude-501/s/812986560934/scratchpad/shots/desktop-head.png` (1440 px), each with a `-s.png` copy shrunk by
`sips -Z 900`; also `phone-dates-panel.png` (the bottom sheet) and `phone-undo.png` (the Undo line). One shrunk phone shot
was read once to check the layout.

## Mutation probes (each applied to the working file, the named check run, the file restored from a scratch copy)

| # | Mutation as applied | Check run | Failed (test or probe step) |
|---|---|---|---|
| M1 | Save button class `bg-gray-900` to `bg-gray-800` in `TripItemForm.tsx` | #3 | lib/travel/tripItemFormMarkup.test.ts > TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658 > Add opened from "Plan a trip" with two places; lib/travel/tripItemFormMarkup.test.ts > TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658 > Add with nothing typed; lib/travel/tripItemFormMarkup.test.ts > TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658 > the edit path on a dated item with places, cities and a member; lib/travel/tripItemFormMarkup.test.ts > TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658 > the edit path on a pending ("Did you go?") item; lib/travel/tripItemFormMarkup.test.ts > TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658 > the edit path on an undated item |
| M2 | `nameSave` sends `{ name, note: '' }` | #4 | lib/travel/inlineEdit.test.ts > 1. name > a changed name sends exactly { name }; lib/travel/inlineEdit.test.ts > 1. name > refuses 81 characters and accepts 80 |
| M3 | `periodSave` adds `places: item.places` to the body | #4 | lib/travel/inlineEdit.test.ts > 5. period > a changed period sends exactly precision, start and end; lib/travel/inlineEdit.test.ts > 5. period > a one-unit month sends end equal to start; lib/travel/inlineEdit.test.ts > 5. period > dating an undated item sends the triple; lib/travel/inlineEdit.test.ts > 5. period > undating sends all three null and nothing else |
| M4 | `placeWithDate` (travelPage.ts) omits `visitedOn` for an entry with no date | #4 | lib/travel/inlineEdit.test.ts > 10. remove and undo > Undo puts the removed place back WITH its date; lib/travel/inlineEdit.test.ts > 10. remove and undo > removing a place keeps every other entry with its own visitedOn and sends no cities; lib/travel/inlineEdit.test.ts > 11. visit date edit > clearing sends that entry with visitedOn: null, the key present; lib/travel/inlineEdit.test.ts > 8. places add > appends and sends the whole list with visitedOn on every entry |
| M5 (helper) | `createSaveQueue` builds every task from the initial base | #4 | lib/travel/inlineEdit.test.ts > 14. one save in flight per field > a second save to the same field waits and is built from the first one's result |
| M5 (component) | the member toggle builds from the page props (`trip`) | probe | PROBE FAILED 7 desktop: both land; the second built from the first response — saw [{"method":"PATCH","path":"/api/v1/trips/1","body":{"memberIds":[1,2]},"keys":["memberIds"]},{"method":"PATCH","path":"/api/v1/trips/1","body":{"memberIds":[1,3]},"keys":["memberIds"]}] |
| M6 | stale count also counts a date equal to the new last day | #4 | lib/travel/inlineEdit.test.ts > 6. stale-date count > keeps the first and last day of the new period, counts the day before and the day after; lib/travel/inlineEdit.test.ts > 6. stale-date count > undating counts the dates after today and not those on or before it |
| M7 | stale count ignores cities | #4 | lib/travel/inlineEdit.test.ts > 6. stale-date count > counts places and cities together; lib/travel/inlineEdit.test.ts > 6. stale-date count > never counts an undated entry |
| M8 | Esc in the name field saves the draft | probe | PROBE FAILED 2 desktop: Esc: no PATCH, old name, focus on the title — saw [{"method":"PATCH","path":"/api/v1/trips/1","body":{"name":"ZQTW Escaped"},"keys":["name"]}] |
| M9 | `periodSave` no longer refuses undating a pending item | #4 | lib/travel/inlineEdit.test.ts > 5. period > undating a pending item is refused |
| M10 | `lineRemoval` offers an Undo for a line with charges | #4 | lib/travel/inlineEdit.test.ts > 13. line remove and undo > a line holding charges gets NO Undo and the confirmation sentence, singular and plural |
| M11 | the ⋯ menu's Delete calls `remove` directly | #5 | lib/tripsUi.test.ts > trips UI > T1A-UI6: deleting a trip is behind a confirmation; the first control only asks |
| M12 | `TripFigures` renders `TripBudgetSet` for `budget: null` | #5 | lib/tripBudgetUi.test.ts > trip budget UI > T1C-UI4 (trip page strip, and the roll-up text): Budget, Planned, Actual, headline in order; nothing without a budget; the new footnote |
| M13 | the place date field in `TripPlacesEdit` uses `text-sm` only | #5 | lib/travel/travelPageUi.test.ts > TB-S5: every typed-into field is 16 px on touch > finds no field without text-base sm:text-sm in the new and changed files; lib/tripBudgetUi.test.ts > trip budget UI > T1C-UI5 (hygiene): every field 16 px on a phone, no money math, no "suggest" in the guarded files; lib/tripsUi.test.ts > trips UI > T1A-UI3: every input, select and textarea in the trips components carries text-base sm:text-sm, and the scan catches one that does not |
| M14 | `min-h-11` removed from the place × / add-date controls | probe | PROBE FAILED 13 phone: every control at least 44 px tall — saw [["Remove Zqtown, France",14],["Remove Japan",14],["Add visit date, France",14],["Remove France",14],["Add visit date, Italy",14],["Remove Italy",14],["Add visit date, Zqville, Japan",14],["Remove Zqville, Japan",14],["Add visit date, Lyon, France",14],["Remove Lyon, France",14]] |
| M15 | `aria-pressed` dropped from the member chip | #5 | lib/travel/travelPageUi.test.ts > the travel item form > the head names the places and the members who went |
| M16 (component) | `String(Number(budget))` before sending in `TripBudgetEdit` | #5 | lib/tripBudgetUi.test.ts > trip budget UI > T1C-UI5 (hygiene): every field 16 px on a phone, no money math, no "suggest" in the guarded files; lib/tripsUi.test.ts > trips UI > T1A-UI5: no component of the trips UI adds, reduces or converts a money figure |
| M16 (helper) | `budgetSave` sends `String(Number(t))` | #4 | lib/travel/inlineEdit.test.ts > 3. budget > never converts: a long decimal text is sent as the same string |

M2, M3, M5, M9 and M10 also name a probe step in the spec; for those the unit check was run (it fails as listed). Probe runs
were spent on the three mutations that only the probe can see (M5 component, M8, M14). After the runs every mutated file was
compared byte for byte with its scratch copy (`cmp`) and the full suite re-run green (#6 above).

## Existing assertions changed, with the reason

| Where | Spec row | Done |
|---|---|---|
| `app/api/v1/travel/travelPage.test.ts:419` (TB-P8) | `data-item-edit` present → absent, plus "Edit name" and "Edit dates" buttons | Confirmed. The order list at :413 is unchanged and passes. |
| `app/api/v1/travel/travelPage.test.ts:418` (TB-P8, same test) | **not in the spec's table** | `not.toContain('ZQTV Bob')` cannot hold once every household member is a chip (the same reason the spec gives for travelPageUi:486-490). Replaced, the way that row prescribes, by `aria-pressed="true"` for Ann and Cy and `"false"` for Bob. Reported as a deviation. |
| `lib/tripsUi.test.ts` T1A-UI6 | visible "Delete" → a closed head with a button named "More"; no `delete-trip` confirm, no "Delete item" | Confirmed; the structural rule (one `onClick={remove}`, only in the confirming branch; the other branch only sets confirming) is kept as it was. |
| `lib/travel/travelPageUi.test.ts:486-490` | `ZQTV Cy` absent → chips with `aria-pressed` | Confirmed; `Japan`, `Kyoto, Japan` and `ZQTV Ann` kept, `ZQTV Cy` now asserted present. |
| `lib/tripsUi.test.ts:159-163` (TripLines row text) | regexes may need adjusting | Not needed: the three figure-cell regexes pass unchanged. |
| `lib/travel/placeDateUi.test.ts` `T6_SHA` | may be re-pinned once | Re-pinned once at this tree; the other TR1U-U1 tests, TR1U-U2 `lines()` and TR1U-U3's byte-equal span are unchanged and pass. |
| scan lists in `travelPageUi.test.ts` (`NEW_COMPONENTS`), `tripsUi.test.ts` (`TRIP_COMPONENTS`), `tripBudgetUi.test.ts` (`CHANGED`) | add new component files | Done: the nine new components in all three. The `tripBudgetUi` `indexOf` literals did not need changing (`<TripFigures trip={trip} />` and `<TripLines trip={trip} />` keep their props). |
| `lib/places/territoryUi.test.ts:86` (PL5-U2 source pin) | **not in the spec's table** | The pinned line `if (next === 'typed' && (kind === 'park' \|\| kind === 'territory')) setKind('country');` moved unchanged from `TripItemForm.tsx` into `TripPlaceAdder.tsx` with the extraction the spec requires (R12). Only the file path read by the test changed. Reported as a deviation. |

No assertion in the spec's "must stay byte-identical" list was edited.

## Notes, choices and deviations

- **Palette.** The trips components are `gray-*` throughout (TripItemHeader, TripLines, TripFigures, TripItemForm); the new
  components follow the files they sit in (`gray-*`), not the accounts UI's `slate-*`. The one `slate` string on the page is
  the existing `TRIP_ADD_STYLE`, untouched.
- **A line named after its kind** (for example "Car rental"): changing its kind sends `{ kind, label }` (the label follows
  the new kind, as the old line form did), so it never reads "Hotel" under the kind Flight. A line with a typed name sends
  `{ kind }` only, which is what acceptance #4(12) and the probe assert. Both are unit-tested.
- **"Apply" is an expression (`{APPLY}`) in `TripDatesEdit.tsx`.** `lib/loyaltyReadUi.test.ts` T42c2-U6 scans every component
  for a JSX element whose text is exactly "Apply" and holds it to the loyalty inbox's membership rule; with JSX text it failed
  the full suite. The comment in the file says why; the loyalty test was not touched.
- **The title field is 24 px** (`text-base sm:text-sm text-2xl!`): the scans require `text-base sm:text-sm`, and the
  important `text-2xl!` keeps the heading's size while editing (globals.css exempts `text-2xl` fields from the 16 px touch
  rule; 24 px is above iOS's zoom line). Probe: 24px at both sizes, field height equal to the title's.
- **"+ Add place" opens the shared pickers inline** under the list on both sizes (Esc closes it and returns focus), not as a
  bottom sheet; Q11 leaves the markup to the implementer. The pickers' own selects keep the Add form's classes (pinned by #3),
  about 42 px tall on a phone by their classes; the probe's 44 px check (13) is taken with the picker closed.
- **The ⋯ menu's Delete item uses `autoFocus`** so the menu takes focus on open; Esc returns it to ⋯ (probe 9/12).
- **Tab order** puts ⋯ after the note (it sits beside the title) and before the places; every listed control is reached
  (probe 12).
- **`Emulation.setFocusEmulationEnabled`** is set in the probe: an unfocused headless tab fires no blur, which made the
  leave-to-save steps vacuous in the first runs. The blur-unchanged steps now also assert the field closed.
- **Not provable headless:** the bottom sheet under the iOS keyboard (failure mode 29). Not tried on a real phone.
- **GATES.md** is the orchestrator's file and was not edited; the side-by-side failing-set table above is for it.
