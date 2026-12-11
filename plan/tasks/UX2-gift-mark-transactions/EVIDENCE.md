# UX2-gift-mark-transactions — evidence

Implementer run of 2026-12-11, main tree on `main`, HEAD `be88ff4`, nothing committed. All data is
fabricated: `ZQ24` names, a reveal date thirty days on from Postgres's `CURRENT_DATE`, and small
whole-number amounts invented for the screenshots. The day of the month was the 11th, so the
`yearEndMoves.test.ts` exception did not apply and was not used.

## Deviations the orchestrator must rule on

1. **`apps/web/lib/loyalty.test.ts` is changed, and it is outside the declared surface (acceptance 10).**
   T42a-U8 pins the surface script's final line as the literal `console.log('OK H1-H23');`. The spec
   requires that line to become `OK H1-H24` (acceptance 5), so acceptance 8 cannot be green without
   changing this pin. The edit is one line, the pinned literal moving from H23 to H24. Every earlier
   task that added an H step made the same edit in its own commit (`ea4e9d8`, `d89e60f`, `aa6c6f7`).
   Revert it, and acceptance 8 fails with exactly that one test. This needs an amendment that adds
   the file to the surface; I did not work around the pin in any other way.
2. **Acceptance 3 runs three files, not four.** `app/api/v1/gifts/giftSurfaces.test.ts` is outside the
   unit config's `include` (`lib/**/*.test.ts`), so `npm run test -w @b8/web -- …` reports
   `Test Files  3 passed (3)`. I ran it separately through the integration config: `15 passed (15)`,
   output below. It is also part of command 11.
3. **The RSC flight payload carries the hold's two facts, not the composed sentence.** The mark is drawn
   inside `TransactionTable`, a client component, so the server sends the row's
   `"gift_hold":{"reveal":"<date>","recipient":"ZQ24RECIP"}` and the sentence is composed in the
   component. For the giver, the HTML holds the sentence exactly once as `aria-label` and once as
   `<title>`. The flight holds the hold once per held row the giver gave. H24 asserts both.
4. **N1 lists `lucide-gift` as absent for the recipient, but one is present, from before this change.**
   The sidebar's Gifts nav entry has always drawn a lucide `Gift` icon on every signed-in page,
   including the login page an anonymous viewer gets. H24 therefore counts a mark as an `svg` tag that
   names `lucide-gift` and also carries `aria-label="Hidden from`. It asserts zero such tags for every
   non-giver, and the same nav-icon count for every viewer. The golden diff (E1) proves that nav icon
   is byte-identical to `be88ff4`.
5. **"Here 1" in H24 step 2 is 2 in this database.** The H1–H23 seed's own gift row, given by the same
   giver and held thirty days on, is still held when H24 runs. H24 therefore compares the mark count
   with Postgres's count of held rows the giver gave on tracked accounts, and asserts the H24 row's
   mark individually. The PASS line reports `2 marks for 2 rows the giver holds`.

## Design, briefly

- `lib/giftReadPath.ts` gains `giftHoldSql(a, viewer)` and the `GiftHold` type. No existing helper
  changed. It is a scalar subquery: `jsonb_build_object('recipient', u.display_name, 'reveal',
  g.reveal_date::text)` where `g.reveal_date > CURRENT_DATE AND g.giver_user_id = <viewer literal>::int`.
  It runs in the same statement that reads the row through `visibleTransactions(viewer)`. A NULL
  viewer matches nobody, because `=` against NULL is NULL. `gift_transactions.transaction_id` is the
  primary key, so the subquery returns at most one value and the row set is unchanged. W11 is
  satisfied because the function takes a required `viewer: GiftViewer`.
- `app/transactions/page.tsx` selects it last, as `gift_hold`, and maps each row with
  `({ gift_hold, ...row }) => (gift_hold === null ? row : { ...row, gift_hold })`. A row with no hold
  therefore carries no key at all, and the other keys keep their order.
- `components/GiftHoldMark.tsx` is new. It follows `ReceiptMark`: lucide `Gift`, 13px, `text-slate-400`
  (the table's palette), `role="img"`, `aria-label` and `<title>` set to `Hidden from <name> until
  <date>`. A blank or non-string name reads `the recipient`. It renders no visible text. Only
  `components/TransactionTable.tsx` imports it, and renders it for rows that have `gift_hold`.
- `lib/giftSurfaceRegistry.ts`: comment only. `/transactions` keeps `text-bearing` and `H2`, and the
  comment says H24 proves the mark and byte-identity (E8). The script's `PAGES` is unchanged at 22
  entries, and H1 passes.

## Acceptance

### 1 — `(cd apps/web && npx tsc --noEmit --incremental false)`
```
exit=0
```
No output, then `exit=0`.

### 2 — `npm run lint`
```
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

lint exit=0
```
None of the five warnings is in a file this task touched; they are pre-existing.

### 3 — `npm run test -w @b8/web -- lib/giftSurfaceWiring.test.ts lib/giftMask.test.ts lib/enrichedDisplayWiring.test.ts app/api/v1/gifts/giftSurfaces.test.ts`
```
 Test Files  3 passed (3)
      Tests  34 passed (34)
exit=0
```
`giftSurfaces.test.ts` through the integration config
(`cd apps/web && DATABASE_URL=postgresql://localhost/b8_p42a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/gifts/giftSurfaces.test.ts`):
```
 Test Files  1 passed (1)
      Tests  15 passed (15)
exit=0
```
No assertion in `giftSurfaceWiring.test.ts` was edited, and the file has no diff at all.

### 4 — `npm run test -w @b8/web -- lib/giftMarkWiring.test.ts`
```
 Test Files  1 passed (1)
      Tests  5 passed (5)
exit=0
```
Cases, all rendered with `react-dom/server` `renderToStaticMarkup` over the real `TransactionTable`
(router mocked), not the mark alone:
- UX2-M1 (a): exactly one `aria-label="Hidden from ZQ24RECIP until 2099-01-02"`, one `<title>`, one
  `lucide-gift`, `role="img"`, all on the held row; the plain row has none; the category stays.
- UX2-M2 (b, N3): a row object with no `gift_hold` key renders byte-identically to the same row with
  the key removed. With the hold, the markup minus the one gift `svg` equals the markup without it.
- UX2-M3 (c, N6): an AST scan finds no `new Date`, `Date.now`, `.toISOString` or reveal comparison in
  the mark, the table, the read path or the page's `getData`. The page's two pre-existing
  `new Date().getFullYear()` calls (the budget drilldown's year) are pinned. The SQL uses
  `> CURRENT_DATE` and `giver_user_id =` the viewer. The page has exactly one
  `pageViewer('/transactions')`, no `next/headers`, `cookies`, `headers`, `credentialFrom` or
  `viewerOf`, and the null-key strip. The checker is first run against fabricated violating sources.
- UX2-M4 (d, N9): only `components/TransactionTable.tsx` imports the mark module, and only
  `app/transactions/page.tsx` imports `giftHoldSql`.
- UX2-M5 (N12): `''`, `'   '`, `null` and `undefined` names read `Hidden from the recipient until
  2099-01-02`, with no `null`, no `undefined` and no double space. A name with quotes, angle
  brackets, an apostrophe and an emoji is escaped.

Vacuity: I copied only this test file into the `be88ff4` worktree and ran it there:
```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  5 failed (5)
```

### 5 — `node apps/web/scripts/gifts-surface-check.mjs`
```
H1 PASS 22 page.tsx files on disk, all 22 classified (8 text-bearing)
H2 PASS 22 pages as the recipient: all 200, 0 hold the canary in any case; /transactions lists the ordinary row and the label Gift
H3 PASS the giver sees the canary on /transactions, /accounts/zq41b_check_card, /categories/Fabricated%20Gift%20Shelf, /dashboard, /properties/1
H4 PASS with the reveal date yesterday the recipient sees the canary on all 5 pages; moved back, masked again
H5 PASS recipient searches (full, prefix, payee) render the nonsense block {"count":"0","rows":0}; the amount finds the Gift row; the giver's search finds 1
H6 PASS merchant rule on the gift's payee counts 0 rows for the recipient and 1 for the giver; its Plaid category row is absent for the recipient and present for the giver
H7 PASS 24 alternating giver/recipient requests over 6 pages and routes: each viewer always got their own answer; API bodies byte-identical per viewer
H8 PASS dev-server output (7438 bytes): 0 lines hold the canary in any case, besides 3 access-log lines echoing this script's own search URLs
H9 PASS RSC: 1 /transactions as the recipient: 13716 bytes, ordinary row present, canary absent
H10 PASS giver's /gifts lists the gift and its criterion; recipient's lists none and holds no criterion; the Gifts nav entry is present for both
H11 PASS /travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case
H12 PASS both users, 8 steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: a gift-held fee is no fee for either; revealed, fee date 2026-12-06 and expected by 2027-01-20 (Postgres dates), then overdue, received, no state without a benefit, and no Earns into once unlinked; the held row's name and amount appear on neither /travel nor the API
H13 PASS both users, 8 fixture steps over /travel, /accounts/zq41b_check_card and /api/v1/loyalty: estimate 1500 points since 2026-11-21 (reading) with the held row excluded for both, counted once revealed, excluded again when held; comparison 2026-11-21 to 2026-12-06 estimated 1700 reported 1500 (-11.8%, worth a look false); cleared and unlinked show no figure; the held row's name and the payment, fee and held amounts appear on neither /travel nor the API
H14 sample Loyalty inbox | Raw mail is kept 30 days, then deleted. | Check inbox now | Not checked yet | Mail from unknown senders: 3 | attacker.test × 2 | other-sender.test × 1 | Forwarding | ZQ42A Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42B2 Surface Member: no forwarding address set | Edit forwarding addresses | ZQ42C Surface Anna: last mail 2026-12-09 | zq42c-anna@example.com | Edit forwarding addresses | ZQ42C Surface Quiet: forwarding quiet for 46 days | zq42c-boris@example.net | Edit forwarding addresses | Reading stored mail | Reading mail is not set up | Set ANTHROPIC_API_KEY on the server; stored mail waits, unread, until then. | Reading a screenshot needs the same key; until then, enter balances by hand.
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
OK H1-H24
acc5 exit=0
```

### 6 — golden diff (E1)
See E1 below: `diff -r` printed nothing and exited 0.

### 7 — the script again, immediately
Last lines:
```
H24 PASS giver: 1 mark "Hidden from ZQ24RECIP until <today+30>" as aria-label and title on the held row only, 2 marks for 2 rows the giver holds, the hold in the flight row; recipient and third viewer: masked Gift row, plain row present, 0 marks and none of 7 tokens in HTML or flight, third viewer never sees the name; no cookie and a revoked session hold none; boundary today+1 marked, today unmarked, today-1 unmarked, today+30 marked; counts 9 for all three; search finds 1 for the giver only; another giver's row unmarked for the second user; 0 marks on 4 other row pages; 0 log lines
OK H1-H24
acc7 exit=0
```
The PASS line set equals run 5's: `diff <(grep -o '^H[0-9]* PASS' acc5) <(grep -o '^H[0-9]* PASS' acc7)`
printed nothing, with `same PASS set: 24 lines`.

### 8 — `npm test`
```
 Test Files  142 passed (142)
      Tests  1523 passed (1523)
```
That is not lower than the G0 baseline of 1518, and includes the one-line `loyalty.test.ts` pin change
(deviation 1). Before that change the same run was
`Tests  1 failed | 1522 passed (1523)`, the failure being T42a-U8 on the pinned `OK H1-H23`.

### 9 — `git diff --stat be88ff4 -- migrations db packages/contracts`
Printed nothing, exit 0.

### 10 — `git diff --name-only be88ff4` (plus untracked files)
```
apps/web/app/transactions/page.tsx
apps/web/components/TransactionTable.tsx
apps/web/lib/giftReadPath.ts
apps/web/lib/giftSurfaceRegistry.ts
apps/web/lib/loyalty.test.ts
apps/web/scripts/gifts-surface-check.mjs
plan/QUEUE.md
apps/web/components/GiftHoldMark.tsx            (untracked, new)
apps/web/lib/giftMarkWiring.test.ts             (untracked, new)
plan/tasks/UX2-gift-mark-transactions/*         (untracked)
```
Everything is in the declared surface except `apps/web/lib/loyalty.test.ts` (deviation 1). The
`plan/QUEUE.md` change was there before I started; I did not touch it. `AGENTS.md` and
`next.config.ts` are clean.

### 11 — integration suite (P8-42i block #4, under bash)
```
0 483 0
dom=11
```

## E1 — recipient byte-identity record

- Baseline worktree: `git worktree add --detach /private/tmp/claude-501/s/882329914714/scratchpad/base be88ff4`,
  with `npm ci --prefer-offline --ignore-scripts` run inside it. Symlinked `node_modules` were tried
  first; Turbopack refuses them with `Symlink [project]/apps/web/node_modules is invalid, it points out
  of the filesystem root`. The worktree has been removed (`git worktree list` shows only the main tree).
- Dump option: the environment variable `GIFTS_CHECK_DUMP_DIR=<dir>`. H24 fetches the giver's,
  recipient's, third viewer's, anonymous and revoked-session `/transactions` (HTML), plus the three
  `RSC: 1` bodies, before asserting anything. With the variable set, it also writes each body to
  `<dir>/<viewer>.html|.rsc`, prefixed by its status line. Unset, nothing is written and the requests
  are identical.
- Invocation: the current script was copied into the worktree, so both runs seed identical state.
  `GIFTS_CHECK_DUMP_DIR=…/dump-base node apps/web/scripts/gifts-surface-check.mjs` ran in the
  worktree, and `GIFTS_CHECK_DUMP_DIR=…/dump-current node apps/web/scripts/gifts-surface-check.mjs` ran
  in the main tree. Baseline result, as expected with no mark at `be88ff4`:
  H1–H23 PASS, then `H24 FAIL the giver's page has 0 aria-labels for the mark`. The dump had already been written.
- Compared: `recipient.html`, `recipientRsc.rsc`, `third.html`, `thirdRsc.rsc`, `anonymous.html` and
  `revoked.html`. The giver's files are excluded because they differ by design.
- Normalization, in `normalize.mjs`, reproduced in full below. Every rule replaces a value that
  differs between two dev servers or two requests. No rule removes a row, a cell, an attribute, a
  tooltip, a JSON key, or any of the N1 tokens. The raw and normalized counts of row tokens are
  equal: for example `recipient.html` keeps `ZQ24PLAIN=4/4`, `>Gift<=2/2`,
  `Fabricated Gift Shelf=22/22`, `merchant_name=9/9`, `<tr=10/10` and `aria-label=2/2`.
  - R1: Turbopack dev chunk file names `/_next/static/chunks/<name>.js|css` become `<CHUNK>`.
  - R2: the dev renderer's per-server React key prefix (a 21-character token) becomes `<SESSIONKEY>`.
  - R4: the per-request render id written as `self.__next_r="…"` becomes `<REQUESTID>`.
  - R3: ISO timestamps become `<TS>`. The values are each row's `created_at`, written when each run
    inserted the row; only the value changes and the key stays.
  - R5, for the RSC payload: flight row ids, both definitions `id:` and references `$id`, `$Lid` and
    `$@id`, are renumbered by first appearance. This was needed because a dev run can allocate an id
    and never emit it. Measured under tamper T2, the recipient's HTML flight shifted every id from
    row `ca` on by one, with identical rows. In the HTML the flight scripts are decoded and joined
    first; the markup outside them is compared byte for byte.
- Result: `diff -r norm-base norm-current` printed nothing, `diff exit=0`.

```js
// Normalizes the UX2 golden dumps: argv[2] = source dir, argv[3] = output dir. Only the giver-free
// files are compared; each rule replaces a value that differs between two dev servers, never a key.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [src, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter((f) => !f.startsWith('giver'))) {
  let t = readFileSync(join(src, f), 'utf8');
  // R1: dev chunk file names (content-hashed by Turbopack per build).
  t = t.replace(/(\/_next\/static\/chunks\/|next_static\/chunks\/)[^"'\s\\<>]+?\.(js|css)/g, (_, p, e) => `${p}<CHUNK>.${e}`);
  // R2: the per-server session prefix Next's dev renderer uses in React element keys.
  const m = /\["\$","[^"]+","([A-Za-z0-9_-]{21})[a-z]"/.exec(t.replace(/\\"/g, '"'));
  if (m) t = t.split(m[1]).join('<SESSIONKEY>');
  // R4: the per-request render id Next writes as `self.__next_r` in the HTML (and reuses as a key prefix).
  const r = /self\.__next_r=\\?"([A-Za-z0-9_-]+)\\?"/.exec(t);
  if (r) t = t.split(r[1]).join('<REQUESTID>');
  // R3: ISO timestamps (row created_at as inserted by each run; values only, keys kept).
  t = t.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, '<TS>');
  // R5: flight row ids renumbered by order of definition. Next's dev renderer allocates these per
  // request and a run can skip one (an id allocated, never emitted), shifting every later id by one.
  // Only the ids change: each row's content, and every reference, keep their bytes otherwise.
  const renumber = (flight) => {
    // Every id — a row's definition or a `$`-reference, including dev debug-info references to rows
    // this payload never defines — numbered by its first appearance in text order.
    const map = new Map();
    const name = (id) => { if (!map.has(id)) map.set(id, `#${map.size}`); return map.get(id); };
    return flight.replace(/(^|\n)([0-9a-f]+):|\$([A-Z@]?)([0-9a-f]+)(?=[":,\]\\])/g,
      (all, pre, def, tag, ref) => (def !== undefined ? `${pre}${name(def)}:` : `$${tag}${name(ref)}`));
  };
  if (f.endsWith('.rsc')) t = renumber(t);
  else {
    // The HTML: markup outside the flight scripts compared as is; the flight decoded, joined, renumbered.
    const pushes = [];
    const markup = t.replace(/<script>self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)<\/script>/g, (all, s) => { pushes.push(JSON.parse(s)); return '<script>FLIGHT</script>'; });
    t = `${markup}\n---FLIGHT---\n${renumber(pushes.join(''))}`;
  }
  writeFileSync(join(out, f), t);
}
```

## E2 — token scan (current tree's dump, counts, case-insensitive)

The reveal date is shown as `<reveal>`, which is Postgres's `CURRENT_DATE + 30`.
```
recipient.html     Hidden from=0  lucide-gift=1  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=4
recipientRsc.rsc   Hidden from=0  lucide-gift=0  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=2
third.html         Hidden from=0  lucide-gift=1  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=4
thirdRsc.rsc       Hidden from=0  lucide-gift=0  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=2
anonymous.html     Hidden from=0  lucide-gift=1  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=0
revoked.html       Hidden from=0  lucide-gift=1  aria-label="Hidden=0  <title>Hidden=0  <reveal>=0  data-gift=0  data-hold=0  data-mark=0  gift_hold=0  ZQ24ROW=0  ZQ24RECIP=0  ZQ24PLAIN=0
giver.html         Hidden from=4  lucide-gift=3  aria-label="Hidden=2  <title>Hidden=2  <reveal>=6  data-gift=0  data-hold=0  data-mark=0  gift_hold=2  ZQ24ROW=13  ZQ24RECIP=3  ZQ24PLAIN=4
giverRsc.rsc       Hidden from=0  lucide-gift=0  aria-label="Hidden=0  <title>Hidden=0  <reveal>=2  data-gift=0  data-hold=0  data-mark=0  gift_hold=2  ZQ24ROW=6  ZQ24RECIP=1  ZQ24PLAIN=2
```
The one `lucide-gift` in each non-giver HTML is the sidebar nav icon (deviation 4); it is
byte-identical to `be88ff4`. The giver's HTML counts cover two held rows: the H24 row (`ZQ24RECIP`,
an aria-label and a title) and the H1 seed's row, held for "Owner". The `ZQ24RECIP` string appears
once as an aria-label, once as a `<title>`, and once in the flight data. The giver's standalone RSC
carries `ZQ24RECIP` once, inside the H24 row's `gift_hold`.

## E3 — golden render mechanism
`GIFTS_CHECK_DUMP_DIR`, in `apps/web/scripts/gifts-surface-check.mjs` H24, as described in E1. It
is documented in the script's header comment and in the H24 block's comment.

## E4, E5 — screenshots and computed-style probe (fabricated data, own scratch DB `b8_ux2_shots`, dropped afterwards)

Moved out of the repo by the orchestrator at G2 (fabricated dollar amounts; AGENTS.md), now in the session scratchpad `ux2-shots/`: `ux2-giver-390.png`, `ux2-recipient-390.png` (390×844, device scale 2,
touch, `display-mode: standalone`), `ux2-giver-1440.png` and `ux2-recipient-1440.png` (1440×900).
The harness is a scratch copy of the `screenshots.mjs` pattern, run with `allowedDevOrigins`
temporarily added to `apps/web/next.config.ts`; that file was restored and has no diff. No keyboard
was raised, so `visualViewport` was not shadowed. The held row has a deliberately long merchant
name, to test wrapping at 390px. Probe output, verbatim:
```
NOTICE:  database "b8_ux2_shots" does not exist, skipping
{
  "giver-390": {
    "marks": 1,
    "overflow": {
      "scrollWidth": 356,
      "clientWidth": 356,
      "ok": true
    },
    "document": {
      "scrollWidth": 390,
      "clientWidth": 390
    },
    "mark": {
      "role": "img",
      "ariaLabel": "Hidden from ZQ24RECIP until 2027-01-10",
      "title": "Hidden from ZQ24RECIP until 2027-01-10",
      "box": {
        "x": 223,
        "y": 393,
        "w": 13,
        "h": 13,
        "right": 236,
        "bottom": 406
      }
    },
    "checkbox": {
      "x": 33,
      "y": 347,
      "w": 13,
      "h": 13,
      "right": 46,
      "bottom": 360
    },
    "amount": {
      "x": 233,
      "y": 344,
      "w": 124,
      "h": 20,
      "right": 357,
      "bottom": 364
    },
    "name": {
      "x": 96,
      "y": 370,
      "w": 230,
      "h": 38,
      "right": 326,
      "bottom": 408
    },
    "overlapsCheckbox": false,
    "overlapsAmount": false,
    "nameVisible": true,
    "addedTextNodes": []
  },
  "giver-1440": {
    "marks": 1,
    "overflow": {
      "scrollWidth": 1154,
      "clientWidth": 1154,
      "ok": true
    },
    "document": {
      "scrollWidth": 1440,
      "clientWidth": 1440
    },
    "mark": {
      "role": "img",
      "ariaLabel": "Hidden from ZQ24RECIP until 2027-01-10",
      "title": "Hidden from ZQ24RECIP until 2027-01-10",
      "box": {
        "x": 646,
        "y": 262,
        "w": 13,
        "h": 13,
        "right": 659,
        "bottom": 275
      }
    },
    "checkbox": {
      "x": 269,
      "y": 259,
      "w": 13,
      "h": 13,
      "right": 282,
      "bottom": 272
    },
    "amount": {
      "x": 950,
      "y": 224,
      "w": 81,
      "h": 87,
      "right": 1031,
      "bottom": 311
    },
    "name": {
      "x": 472,
      "y": 239,
      "w": 184,
      "h": 38,
      "right": 656,
      "bottom": 277
    },
    "overlapsCheckbox": false,
    "overlapsAmount": false,
    "nameVisible": true,
    "addedTextNodes": []
  },
  "recipient-390": {
    "marks": 0,
    "overflow": {
      "scrollWidth": 356,
      "clientWidth": 356,
      "ok": true
    },
    "document": {
      "scrollWidth": 390,
      "clientWidth": 390
    }
  },
  "recipient-1440": {
    "marks": 0,
    "overflow": {
      "scrollWidth": 1154,
      "clientWidth": 1154,
      "ok": true
    },
    "document": {
      "scrollWidth": 1440,
      "clientWidth": 1440
    }
  }
}
```
At 390px: the table container has `scrollWidth 356 <= clientWidth 356`, and the document
`390 <= 390`. The mark overlaps neither the checkbox nor the amount, and the name stays visible
(it wraps to two lines, with the mark at its end). `role` is `img`; `aria-label` and `<title>`
are the exact string; `addedTextNodes` is `[]`, so the change adds no text node, icon only, and the
16px rule has nothing to apply to. The recipient's pages have `marks: 0`.
Palette: `text-slate-400`, the same as `ReceiptMark`, and the table is `slate-*` throughout.

## E6 — H24 stdout excerpt
From acceptance 5 above:
```
H24 PASS giver: 1 mark "Hidden from ZQ24RECIP until <today+30>" as aria-label and title on the held row only, 2 marks for 2 rows the giver holds, the hold in the flight row; recipient and third viewer: masked Gift row, plain row present, 0 marks and none of 7 tokens in HTML or flight, third viewer never sees the name; no cookie and a revoked session hold none; boundary today+1 marked, today unmarked, today-1 unmarked, today+30 marked; counts 9 for all three; search finds 1 for the giver only; another giver's row unmarked for the second user; 0 marks on 4 other row pages; 0 log lines
OK H1-H24
```

## E7 — tamper runs (each restored afterwards; the restored files were compared byte for byte with the kept copies)

- **T1, hold serialized for every viewer.** In `page.tsx`, the strip was replaced with
  `transactions: txns.rows.map((row) => row as TxRow)`, so every row carries `gift_hold: null`.
  Acceptance 5 fails: `H24 FAIL the giver's flight carries a hold on a row the giver did not give`. Acceptance 6 fails, with `diff -r` reporting 4 files:
```
diff -r norm-base/recipient.html norm-t1/recipient.html
diff -r norm-base/recipientRsc.rsc norm-t1/recipientRsc.rsc
diff -r norm-base/third.html norm-t1/third.html
diff -r norm-base/thirdRsc.rsc norm-t1/thirdRsc.rsc
```
  The recipient's flight shows `gift_hold":null}`.
- **T2, `>=` instead of `>`.** In `giftHoldSql`, `AND g.reveal_date >= CURRENT_DATE`. Acceptance 5
  fails: `H24 FAIL reveal CURRENT_DATE: the giver's mark is still shown`. Acceptance 6 does NOT fail under T2, and correctly so. That operator is only in the
  giver's hold expression, which matches only rows the viewer gave, so the recipient's and the third
  viewer's bytes cannot change; the normalized `diff -r` is empty. The boundary is guarded by H24
  step 6 and by UX2-M3's SQL assertion.
- **Baseline, no implementation (`be88ff4`).** Acceptance 5 fails: `H24 FAIL the giver's page has 0 aria-labels for the mark`. Acceptance 4 fails with
  5 of 5 tests.

## E8 — registry note
`app/transactions/page.tsx` stays `{ classes: ['text-bearing'], scenario: 'H2' }`, with a comment above
it saying H24 proves the giver's mark and the recipient's byte-identity. `PAGES` in the script is
unchanged at 22 entries; H1 reports `22 page.tsx files on disk, all 22 classified (8 text-bearing)`.
W4 needed no change.
