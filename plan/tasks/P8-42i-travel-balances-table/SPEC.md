# P8-42i — Nights & miles: /travel as one balances table
**Roadmap item:** ROADMAP.md §5 step 42i — /travel as tables (the page shell with four tabs, and the Balances tab as one table)
**Status:** DRAFT
**Author:** spec-writer

Base commit for every diff check below: `b18a610` (HEAD when this spec was written; only `plan/` was dirty). The orchestrator may substitute the task's real base SHA in the `BASE=` line of each fenced block.

## Goal

/travel gets four tabs, Balances, Trips, Certificates and Inbox, and Balances (the default) shows one table with one row per membership, grouped by program, instead of a stack of cards. The tab (and the Balances filter) is carried in the URL, so a reload and a `router.refresh()` after an edit land on the same view. Attention stops being a section: a membership the server lists in `overview.inboxRead.screenshotDue` gets an amber dot in its Updated cell; a 42g expiry finding for a membership shows its `findingPhrase` in that row's Expires cell; an open transfer the server flags `overdue` shows a small tag on the row of the membership its one present side is placed on. A filter chip row (All, one chip per program kind present, Needs attention) carries counts, and "Needs attention" shows its count even when it is 0. Everything a membership used to show permanently but is rarely needed (member number with copy and the confirmed remove, linked card with benefit, fee watch and earn line, what mail said, typed balance entry, the program's inactivity-rule form, the program edit panel) moves into an expansion of the row. The "Needs a screenshot" box, the always-on "Expiry watch" section, the "Elite progress" section and the row of four add buttons leave the top of the page; adding becomes one "Add" control that opens the same four forms. The Trips, Certificates and Inbox tabs carry the existing components unchanged, only relocated. No server rule is re-derived on the client, and nothing amber renders above the table.

## Non-goals

- No contract, migration, `db/schema.sql`, route, loader or store change. The payloads `loadOverview`, `loadLoyaltyExpiry`, `loadTransfers`, `loadBookings`, `loadFlights`, `loadRedemptions`, `loadStayCharges` are called as they are today (the page may stop calling `loadElite`, see below), and no route's request or response changes.
- No client-side reimplementation of any server rule: no 45-day silence constant, no "balance is old" test, no expiry window, no ten-day transfer delay, no fee-watch state. The dot, the Expires text and the transfer tag are read from the server's lists and flags only.
- No new payload key, no `today` in the overview, no new server derived field. The relative age is a display of two dates already in the payload (the as-of date and the device calendar day) and gates nothing.
- No shortened or reworded expiry phrase. The Expires cell uses `findingPhrase` (lib/domain/loyaltyAlerts.ts) verbatim; `lib/domain/loyaltyAlerts.test.ts` and the dashboard card stay byte-identical.
- No elite progress anywhere: no column, bar, section or text. The stored yearly target, `loadElite`, `loadRedemptions`' neighbours, the elite route, `LoyaltyElite*` contract types and their tests are NOT deleted or edited; only the /travel UI goes. `LoyaltyEliteSection.tsx` is removed (no dead UI left behind).
- No redesign of Trips, Certificates or Inbox contents: each existing section keeps its wording, controls, order and its "drawn only when its payload has something to show" rule. The tab only decides which of them are in the page.
- No badge, count or amber mark on a tab, in the page title or anywhere above the table (D3). An overdue transfer whose side is unplaced (`membershipId: null`) marks no Balances row; it stays visible in the Trips tab's Point transfers section only. That is accepted, not a bug.
- No change to any write behaviour: the 42a2 rules for the member number (an empty save changes nothing; "Remove number" asks first; the Confirm handler is the only sender of a null number) are unchanged.
- No sort controls, search box, column chooser, pagination, or saved views. No export.
- No new dependency, no icon library change, no new design token.
- No change to `giftSurfaceRegistry.ts`: `/travel` stays `numeric-only`; the page reads no ledger table and imports no database module itself.
- A program that has an inactivity rule but no membership loses its rule controls (they were in the Expiry watch section; the form now lives in a membership row's expansion). Accepted: a rule with no membership can produce no finding. The rule itself stays stored.
- No fix of open nits from earlier tasks and no edit of `yearEndMoves.test.ts` (known to fail on the 1st of a month).
- Out of scope: the later tasks that redesign Trips, Certificates and Inbox as tables.

## Contracts touched

none. Verified against the payloads, fact by fact:

| Table fact | Where it already is | How it attaches to a row |
|---|---|---|
| needs a screenshot | `overview.inboxRead.screenshotDue` (ids, strictly ascending, decided in Postgres) | the membership whose `id` is listed |
| balance, unit, as-of, source | `LoyaltyMembership.balance/unit/asOf/source` (null together or present together) | own row |
| tier | `LoyaltyMembership.tier` (nullable) | own row |
| card | `cardAccountId`, `cardAccountName` (null together), `benefit`, `feeWatch`, `earn` | own row |
| program name and kind | `LoyaltyProgramCard.programName/programKind` in `overview.cards`; program edit fields in `overview.programs` | group heading; kind label also on the first row of the group |
| expiry finding | `LoyaltyExpiry.findings[]` (`membershipId`, `kind`, `daysLeft`, `dueOn`, `instrumentId`, `description`, `lastActivityOn`) | the row whose `id` equals `finding.membershipId`. An `instrument_expiry` finding carries the membership the instrument belongs to; an `inactivity` finding carries the lapsing membership; a `certificate_missing` finding carries the card-linked membership. Never the program's first membership and never every membership of the program. |
| inactivity rule | `LoyaltyExpiry.rules[]` (`programId`, `months`) | the program of the row; the form is in the expansion |
| overdue transfer | `LoyaltyTransfer.overdue` (true only for an open transfer, exactly one present side) | the row whose `id` equals the present side's `membershipId`; a side with `membershipId` null marks no row |
| what mail said | `overview.inboxRead.fromMail` (at most one per membership) | the row whose `id` equals `membershipId` |

If the implementer finds a fact missing, that is a G1 amendment, not a client-side rule.

## Conventions this task must honor

- **Sign:** not applicable; no ledger amount is read, summed or negated here. Balances are canonical decimal text exactly as the payload carries them. They are displayed by `formatBalance(balance, unit)` (lib/domain/loyalty.ts) and nothing else: digits are grouped as text, a cash balance keeps its two stored decimals and its dollar sign, a zero balance is a reading and shows as `0 points`, `0 miles` and so on (never as a dash).
- **Rounding:** none. No `Number(...)`, `parseFloat`, `toFixed`, `Math.round`, `toLocaleString` or `Intl` on a balance. The only arithmetic in this task is whole-day date subtraction for the relative age, and the integer division in its wording below.
- **Landscape and exclusions:** not applicable. The page reads no ledger row itself, so `hidden` and `exclude_from_budget` have nothing to filter here; the one ledger-derived fact (the fee watch's state, shown in the expansion) arrives already computed by `loadOverview` through the gift read path, same for both users, and is not recomputed. `/travel` stays `numeric-only`.
- **Null semantics:** a membership with no reading shows `—` in Balance and `—` in Updated (no age, no source word), never `0` and never an empty cell. Null tier shows `—`. No linked card shows `—` in Card. A membership with no finding shows `—` in Expires. A due-for-screenshot membership with no reading still gets the dot (the server lists missing readings too) and still shows `—` for its balance. A `daysLeft` of null (certificate_missing) renders as `findingPhrase`'s own sentence, never as a zero count.
- **Relative age (Updated cell).** Input: the membership's `asOf` (`YYYY-MM-DD`, from Postgres as text) and "today" (`YYYY-MM-DD`). Days `d` = whole calendar days from `asOf` to today, by calendar arithmetic with no time of day and no time zone (so no DST or UTC artefact can move it by one). Words: `d <= 0` gives `today` (a reading dated up to one day ahead is accepted by the server, so a negative `d` is `today`, never "-1 days ago"); `d = 1` gives `yesterday`; `2 <= d <= 59` gives `N days ago` with `N = d`; `60 <= d <= 729` gives `N months ago` with `N = floor(d / 30)`; `d >= 730` gives `N years ago` with `N = floor(d / 365)`. The Updated cell is `<age words> · <source word>`, source words `typed`, `imported`, `email`, `screenshot` (the same words as the old source badge), joined by a space, a middle dot and a space.
- **Time source for the age.** A pure function takes both dates as arguments, so a test fixes them. In the running page "today" is the device's local calendar day through `localIsoDate()` (lib/localDate.ts), the same helper the balance editor uses for its as-of default. The board accepts an optional `today` prop (`YYYY-MM-DD`) so a test can fix it; without it the board uses the device day. No component or `app/travel` file may call `new Date(` or `Date.now(` (`lib/loyalty.test.ts` line 512 bans it in every `components/Loyalty*`, `components/Travel*` and `app/travel/*` file), and no code in this task uses the clock to decide anything other than this display. The age never decides the dot, the amber, a chip or a count.
- **Server rules that are only displayed, never re-derived:** the amber dot (`screenshotDue`), the Expires text and its amber (`LoyaltyExpiry.findings`, words from `findingPhrase`), the transfer tag (`LoyaltyTransfer.overdue`), the fee-watch state (inside the expansion), what mail said (`inboxRead.fromMail`). A membership's reading being old, an instrument's date being past, or a transfer's side date being old produces no mark by itself.
- **Needs attention (chip and count).** A membership "needs attention" when it carries at least one of the three marks above (dot, an Expires finding, a transfer tag). The chip count is the number of membership rows that need attention, so a row with two marks counts once, and every count is over all memberships regardless of the active filter.
- **Tab and filter in the URL.** Query parameter `tab` with values `balances`, `trips`, `certificates`, `inbox`; absent, empty, repeated or unknown (for example `?tab=elite`) means `balances`, with status 200 and no error text. Query parameter `filter` (Balances only) with values `hotel`, `airline`, `card_currency`, `travel_cash`, `car`, `other`, `attention`; absent or unknown means all. The page is a server component that reads `searchParams` (a promise, as `app/accounts/page.tsx` does) and must also render when called with no props at all (the existing integration test calls it that way).
- **Test hooks (observable markup attributes, because the repo has no DOM renderer).** Each membership row is one element carrying `data-membership-id="<id>"`, exactly one element per membership per render; the first visible row of each program group also carries `data-group-first="true"` and no other row does. The three marks carry `data-attention="screenshot"` (the dot, whose accessible name is exactly `Balance needs a screenshot`), `data-attention="expiry"` (one element per finding) and `data-attention="transfer"` (the tag, text exactly `Transfer past its usual delay`), each inside its own row element. Tab controls are links with `data-tab="<value>"` and `href` exactly `/travel?tab=<value>`; the active one has `aria-current="page"` and no other tab control has `aria-current`. Filter chips are links with `data-filter="all|hotel|airline|card_currency|travel_cash|car|other|attention"`, `href` exactly `/travel?tab=balances` for All and `/travel?tab=balances&filter=<value>` for the rest, the active one has `aria-current="true"`, and the chip's text is its label, a space, and its count. Labels: `All`, `Hotels`, `Airlines`, `Card points`, `Travel cash`, `Car`, `Other`, `Needs attention`. The expansion toggle is a `button` with `aria-expanded`, collapsed by default, and the row's expansion content is present in the server-rendered markup inside the row element whether or not the row is open, hidden by the platform's `hidden` mechanism while collapsed (so a static render can assert what a row holds).
- **Chips shown.** `All` and `Needs attention` are always drawn (count 0 included). A program-kind chip is drawn only when at least one membership of that kind exists (so a kind chip never reads 0).
- **Wording kept.** `Nights & Miles` as the page's h1, and its subtitle line (`No memberships yet` or `N program(s) · M membership(s)`), unchanged. `Certificates & credits` stays the heading of the Certificates tab. Every phrase pinned in `components/LoyaltyScreenshotCapture.tsx` (`Update from screenshot`, `Save balance`, ...) stays exactly once in that file. The server's reason sentence `The inbox is not bringing balances for this program.` appears once in the expansion of every due membership and nowhere else.
- **Colour.** Warning text is amber-700 (`text-amber-700`) so small text clears 4.5:1; the dot is amber; the brand cyan never encodes data. The word `amber` appears in no class or style of anything rendered before the table's first row (tabs, title, chips, the Add control).

## Toolchain prerequisites

| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `psql` and local Postgres with CREATEDB, and a migrated throwaway DB `b8_p42a_throwaway` for the integration config | **yes** | local install; `createdb b8_p42a_throwaway && npx node-pg-migrate up` with `DATABASE_URL=postgresql://localhost/b8_p42a_throwaway` | `psql -d b8_p42a_throwaway -tAc "select count(*) from loyalty_memberships"` → a number (the table exists) | filled at G0 |
| T2 | The base commit exists | **yes** | n/a | `git cat-file -t b18a610` → `commit` | filled at G0 |
| T3 | Unit baseline | **yes** | existing | `npm test 2>&1 \| tail -8` → all passed, record `Test Files  B (B)` and `Tests  T (T)` | filled at G0 |
| T4 | Lint baseline | **yes** | existing | `npm run lint; echo "exit=$?"` → record warnings, `exit=0` | filled at G0 |
| T5 | Integration baseline, with `app/api/v1/budget/yearEndMoves.test.ts` failing one test on the 1st of a month only | **yes** | existing | fenced block **#4** on the unmodified tree → `0 I 0` on any day but the 1st, `0 I 1` on the 1st; record I | filled at G0 |
| T6 | `tsc` with `--incremental false` | **yes** | existing | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` → `exit=0` | filled at G0 |
| T7 | HEAD is `b18a610` or a descendant and only `plan/` is dirty at the start | **yes** | adjudicated at G0 | `git status --short \| grep -v ' plan/' \| wc -l \| tr -d ' '` → `0` | filled at G0 |
| T8 | No iCloud-evicted (dataless) files in the checked trees | **yes** (hazard) | n/a | `find apps/web packages migrations db node_modules -flags +dataless -type f -not -path "*/.next/*" \| wc -l` → `0`, re-checked before each gate run | filled at G0 |
| T9 | `ANTHROPIC_*`, `LOYALTY_IMAP_*` and `VAPID_*` unset in the gate shell | **yes** | n/a | `env \| grep -cE '^(ANTHROPIC_\|LOYALTY_IMAP_\|VAPID_)'` → `0` | filled at G0 |
| T10 | The new unit test files do not exist yet and the implementer creates them: `apps/web/lib/domain/loyaltyBalances.test.ts` (T42i-U1) and `apps/web/lib/loyaltyBalancesUi.test.ts` (T42i-U2 to U4), and the integration file `apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts` (T42i-I1, T42i-I2) | **yes** | the implementer | `ls apps/web/lib/domain/loyaltyBalances.test.ts` → absent before, present after | filled at G0 |
| T11 | A live browser, Plaid, mailbox, model, push service | **NO** for any gate. The phone and desktop screenshots in Evidence use `apps/web/scripts/screenshots.mjs` as a pattern (Chrome over DevTools, 390x844 phone, 1440x900 desktop) against a scratch database; they are evidence, not an acceptance command | n/a | n/a | n/a |
| T12 | The live HTTP script `apps/web/scripts/gifts-surface-check.mjs` needs a running server and two users; at G2 it is syntax-checked and grepped (commands 12 and 13), and run only if the environment supports it | **NO** for a run | n/a | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` → `exit=0` | filled at G0 |

## Existing pins on /travel and what this task does to each

"Unchanged" means zero diff against `BASE`. "Moved" means the only diff hunks allowed are those whose old line ranges are listed (command 8 checks them hunk by hunk); every other line of the file is byte-identical. Line numbers are at `b18a610`.

**Unit tier (`apps/web/lib/`, run by `npm test`):**

| Test file | What it asserts on /travel | Disposition |
|---|---|---|
| `loyaltyAlertsUi.test.ts` | U4 (lines 184-223, 237-240): the `Expiry watch` heading once, `Nothing is close to expiring`, the section's phrases once each in `LoyaltyExpirySection.tsx`, `ZQ42G Hotels · ZQ42G Ana` labels, rule form counts. U3 (116-182), the card (225-234), the client (245-263), wiring (265-272), `Needs attention: ` once in the read panel (243) | **Moved**, old ranges 21-22, 32-41, 106-107, 184-223, 237-240 only. Everything else, including the card, the client, the contract assertions and the page `Promise.all` regex (271), is unchanged. The removed section assertions are replaced by T42i-U2/U3/U4 equivalents on the table (finding phrase on the row, rule form in the expansion, no `Expiry watch` heading anywhere). |
| `loyaltyBookingUi.test.ts` | U14 (69-92) source scan of the stays section: unchanged. U15 (94-120): board without bookings contains `Certificates &amp; credits` and `Update from screenshot`; `Hotel stays` before `Certificates &amp; credits`; the page JSX regex `<TravelBoard overview=… expiry={expiry} />` (117); `bookings?: LoyaltyBookings` (119) | **Moved**, old ranges 66-67 (the `render` helper) and 94-120. The page regex gains the new props (`tab`, and `elite` leaves); the Certificates ordering assertion is replaced by one asserting the two live on different tabs. |
| `loyaltyFlightUi.test.ts` | U13 (101-131) source scan: unchanged. U14 (133-170): `Certificates &amp; credits` and `Update from screenshot` in the plain board (136-137, 145, 156), Flights before Certificates, page JSX regex (165), prop types (168-169) | **Moved**, old ranges 92-93 and 133-170. |
| `loyaltyChargeUi.test.ts` | U1 (137-223) contract: unchanged. U2 (224-309): sections inside `Hotel stays`, `Redemptions`, `Elite progress` (245), `Elite progress` file scan (308) | **Moved**, old ranges 121-122 and 224-309. The `Elite progress` items leave the loops; every `Stay charges` assertion stays. |
| `loyaltyRedemptionUi.test.ts` | U1 (126-211) contract: unchanged. U2 (213-313): `Elite progress` once, ordering Redemptions before Elite, the elite lines `12 of 40 nights`, `— of 30 nights`, `Set a target for this year`, the `ELITE_FILE` scan | **Moved**, old ranges 22-123 (imports, fixtures, helper; for the elite fixture and the `ELITE_FILE` constant) and 213-313. The `Elite progress` assertions are deleted, not rewritten; the Redemptions assertions stay. |
| `loyaltyTransferUi.test.ts` | U5 (127-219) contract: unchanged. U6 (221-): board renders `Point transfers` | **Moved**, old ranges 114-115 only (the `board` helper renders the Trips tab). |
| `loyaltyHoldGuardUi.test.ts` | U1 contract and U2 (134-): sections `Hotel stays` and `Flights` by render | **Moved**, old range 107 only (the `render` helper renders the Trips tab). |
| `loyaltyScreenshotUi.test.ts` | U11 (22-42): capture path, and line 41 requires `components/LoyaltyMembershipLine.tsx` to render `<LoyaltyScreenshotCapture membershipId={m.id}`. U12 (44-75) wording, built from `CAPTURE` plus `DUE` (46). U13 (77-89): `Needs a screenshot` once in `LoyaltyScreenshotDue.tsx`, the reason sentence, the early return, and the board regex (83); the read panel's `Needs attention: ` once and `Nothing needs attention` once (84-88) | **Moved**, old ranges 18, 40-41, 46, 77-83. Lines 84-89 (the read panel untouched) are unchanged. `LoyaltyScreenshotDue.tsx` is deleted. |
| `loyalty.test.ts` | line 516-518: a source regex requires `m.balance === null ? <span …>—</span>` in `components/LoyaltyMembershipLine.tsx`; lines 410-412 the registry and the HTTP script's `PAGES` entry `'app/travel/page.tsx': { cls: 'numeric-only', url: () => '/travel' }`; 478-481 only `LoyaltyCopyNumber.tsx` names `/member-number`; 493-494 the page names no member number; 511-513 the clock and float ban across every `Loyalty*`/`Travel*` component and `app/travel` file | **Moved**, old range 516-516 only: the path literal may change to the file that renders the table's Balance cell, the regex on 517 stays byte-identical, so the null branch must still be the literal `m.balance === null ? <span …>—</span>` shape. Everything else is unchanged and must pass. |
| `loyaltyNits.test.ts` | the 42a2 member-number editor: `LINE_FILE = 'components/LoyaltyMembershipLine.tsx'` (26), U1 executes its `onSave`, U2 the one-null-sender rule over all `components/` and `app/travel/`, U3 `startEmpty` has one user | **Unchanged**, or **moved** at old range 26-26 only (the path literal) when the editors move to another file; the editors' code must then satisfy U1-U3 unmodified. |
| `loyaltyCardUi.test.ts`, `loyaltyEarnUi.test.ts`, `loyaltyInboxUi.test.ts`, `loyaltyReadUi.test.ts` | hygiene scans over all `components/Loyalty*`, `Travel*` and `app/travel/*` (no ledger read, no db import, no `innerHTML`, `fetch` placement, once-counts of pinned phrases in their owner files) | **Unchanged.** Every new component this task adds is swept by them. |
| `lib/domain/loyaltyAlerts.test.ts`, `lib/domain/loyaltyAgent.test.ts`, `packages/contracts/loyalty.test.ts` | `findingPhrase` words, the agent tool, the contract | **Unchanged.** |

**Integration tier (`app/api/v1/loyalty/`, run by `vitest.integration.config.mts`, not in CI):**

| Test file | What it asserts | Disposition |
|---|---|---|
| `loyaltyBookings.test.ts` | line 399: the `Hotel stays` section from `TravelBoard` | **Moved**, old range 399-399 only (renders the Trips tab). |
| `loyaltyFlights.test.ts` | lines 433-435: Flights and Hotel stays from `TravelBoard` | **Moved**, old range 433-435 only (Trips tab). |
| `loyaltyCharges.test.ts` | lines 204-206: calls `TravelPage()` with no props and reads `Stay charges` | **Moved**, old range 204-206 only (the call passes a `searchParams` promise for `tab=trips`). |
| `loyaltyInbox.test.ts` | line 681 and 752-753: forwarding lines and `Loyalty inbox` from `TravelBoard` | **Moved**, old ranges 681-681 and 752-752 (Inbox tab). |
| `loyaltyRead.test.ts` | line 813-814 and 828: the page contains `Needs attention: ` and holds no secret | **Moved**, old range 813-813 only (Inbox tab). The secret scan over that html stays. |
| every other file under `app/api/v1/` | routes, loaders | **Unchanged.** |

**HTTP surface script `apps/web/scripts/gifts-surface-check.mjs`** (live, needs a server; the `PAGES` entry on line 140 stays exactly `'app/travel/page.tsx': { cls: 'numeric-only', url: () => '/travel' }`):

- H11 (label `Nights & Miles`, masked suffix `9876`, no full number), H12 (fee watch, `overdue`/`received` absent while awaiting), H13 (earn lines), and H16's non-due case read the default `/travel`: unchanged, except that the expansion content is in the markup, so the masked suffix and fee-watch text are still found. H12 step 3 requires that `/travel` HTML does not contain the lowercase words `overdue` or `received` while awaiting, so no class name, attribute or visible text added by this task may contain either word (the tag text is `Transfer past its usual delay`).
- H14 and H15 (inbox panel, reading queue) fetch `/travel?tab=inbox`.
- H16 (the old `Needs a screenshot` heading shown or absent) becomes: the count of `data-attention="screenshot"` elements equals the number of due memberships, and 0 when none are due.
- H17 and H18 (`Hotel stays`), H19 (`Redemptions`; its `Elite progress` checks are deleted), H20 (`Stay charges`), H21 (`Point transfers`) fetch `/travel?tab=trips`.
- H22 (`Expiry watch` exactly once) becomes: the finding's phrase appears on `/travel` (Balances) in a `data-attention="expiry"` element, the heading `Expiry watch` appears nowhere, and the rule route checks are unchanged.
- Every other assertion text in those sections is unchanged.

## Acceptance commands

| # | Command | Expected | Would break if |
|---|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` | a prop, helper, deleted component import or a page prop type disagrees |
| 2 | `O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"` | `exit=0`, 0 errors, no more warnings than T4 | a new lint error or warning |
| 3 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 \| tail -8` | `Test Files  (B+2) passed (B+2)` and `Tests  (T+4) passed (T+4)`, B and T from T3; no failed file | any carried unit test fails (once-counts, the 42a2 rules, the hygiene sweeps, the 42g card and `findingPhrase`), or a new unit test is missing or extra |
| 4 | the fenced block **#4** below | `0 (I+2) 0` on any day but the 1st of a month; `0 (I+2) 1` on the 1st (the `dom=` line says which); I from T5 | an integration test other than the known `yearEndMoves` one fails, or T42i-I1/I2 are absent or extra |
| 5 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/domain/loyaltyBalances.test.ts 2>&1 \| tail -6); grep -cE "it\('T42i-U1:" apps/web/lib/domain/loyaltyBalances.test.ts` | `Tests  1 passed (1)` then `1` | the age words, the boundaries (59/60, 729/730, `today` for a future date), the leap-day or year-boundary case are wrong; a stub cannot pass because U1 asserts the fixed table in "Failure modes" below |
| 6 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyBalancesUi.test.ts 2>&1 \| tail -6); grep -cE "it\('T42i-U[234]:" apps/web/lib/loyaltyBalancesUi.test.ts` | `Tests  3 passed (3)` then `3` | the marks, chips, counts, tab and filter handling, grouping, expansion contents or absences below are wrong |
| 7 | `U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyBalances.test.ts 2>&1 \| tail -6); grep -cE "it\('T42i-I[12]:" apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts` | `Tests  2 passed (2)` then `2` | the real loaders feed the table wrongly: a server-decided due membership, finding or overdue flag is not marked, or a re-derived one is |
| 8 | the fenced block **#8** below | the lines printed there, exactly | a pinned test is edited outside its allowed old-line ranges, or a carried file changed |
| 9 | the fenced block **#9** below | `OK contracts untouched`, `OK carried code unchanged`, `OK scope`, `OK no clock`, `OK no figures` | a contract, migration, route, loader, store, registry or domain file other than a new one was touched, a file outside the allowed list changed, a clock or float call or a money-looking figure was added |
| 10 | the fenced block **#10** below | `OK removed headings`, `OK removed components`, `OK add forms intact`, `OK expiry phrase source` | `Needs a screenshot`, `Expiry watch` or `Elite progress` is still in a component, a removed component is still referenced, a POST path of the four add forms moved or a body key changed, or the Expires text is not `findingPhrase` |
| 11 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0` | the HTTP script has a syntax error |
| 12 | the fenced block **#12** below | `OK registry line`, `OK script tabs`, `OK script no old headings` | the `PAGES` entry or the registry changed, H14-H22 still read the Balances tab for content that moved, or the script still asserts a removed heading |
| 13 | `grep -cE "T42i-" plan/tasks/P8-42i-travel-balances-table/EVIDENCE.md` | a number of 17 or more (one line per mutation M1 to M17 naming the test it made fail) | mutation evidence is missing; see Evidence required |

**#4 (the whole integration suite, accounting for the known failing file by name).**
```
U=postgresql://localhost/b8_p42a_throwaway
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE
O="$(mktemp)"
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const all=r.testResults.flatMap(f=>f.assertionResults.map(a=>({f:f.name,s:a.status})));const inY=x=>x.f.endsWith("/budget/yearEndMoves.test.ts");console.log(all.filter(x=>x.s==="failed"&&!inY(x)).length+" "+all.length+" "+all.filter(x=>x.s==="failed"&&inY(x)).length)' "$O"
echo "dom=$(date +%d)"
```

**#8 (pin moves are exactly the listed hunks).** The function takes a file and old-line ranges; it fails if any diff hunk touches an old line outside them. A file listed with no ranges must have no diff.
```
BASE=b18a610
chk() { f="$1"; shift; git diff -U0 $BASE -- "$f" | awk -v F="$f" -v R="$*" 'BEGIN{n=split(R,r," ")} /^@@/{split($2,o,","); a=substr(o[1],2)+0; b=(o[2]==""?1:o[2]+0); e=(b==0?a:a+b-1); ok=0; for(i=1;i<=n;i++){split(r[i],x,"-"); if(a>=x[1]&&e<=x[2]) ok=1} if(!ok){print F": hunk "a"-"e" outside the allowed ranges"; bad=1}} END{exit bad}' || echo "FAIL $f"; }
W=apps/web/lib; A=apps/web/app/api/v1/loyalty
chk $W/loyaltyAlertsUi.test.ts 21-22 32-41 106-107 184-223 237-240
chk $W/loyaltyBookingUi.test.ts 66-67 94-120
chk $W/loyaltyFlightUi.test.ts 92-93 133-170
chk $W/loyaltyChargeUi.test.ts 121-122 224-309
chk $W/loyaltyRedemptionUi.test.ts 22-123 213-313
chk $W/loyaltyTransferUi.test.ts 114-115
chk $W/loyaltyHoldGuardUi.test.ts 107-107
chk $W/loyaltyScreenshotUi.test.ts 18-18 40-41 46-46 77-83
chk $W/loyalty.test.ts 516-516
chk $W/loyaltyNits.test.ts 26-26
chk $A/loyaltyBookings.test.ts 399-399
chk $A/loyaltyFlights.test.ts 433-435
chk $A/loyaltyCharges.test.ts 204-206
chk $A/loyaltyInbox.test.ts 681-681 752-752
chk $A/loyaltyRead.test.ts 813-813
for f in $W/loyaltyCardUi.test.ts $W/loyaltyEarnUi.test.ts $W/loyaltyInboxUi.test.ts $W/loyaltyReadUi.test.ts $W/domain/loyaltyAlerts.test.ts $W/domain/loyaltyAgent.test.ts packages/contracts/loyalty.test.ts; do chk $f; done
echo "done"
```
Expected output: exactly the single line `done` (no `FAIL`, no `hunk` line).

**#9 (scope, carried code, no clock, no figures).**
```
BASE=b18a610
{ git diff --name-status $BASE -- packages/contracts db migrations; git status --porcelain -- packages/contracts db migrations; } | grep -c . | grep -qx 0 && echo "OK contracts untouched"
D=$( { git diff --name-status $BASE -- apps/web/lib apps/web/app/api apps/web/components/LoyaltyInstrumentList.tsx apps/web/components/LoyaltyInbox*.tsx apps/web/components/LoyaltyStays*.tsx apps/web/components/LoyaltyFlights*.tsx apps/web/components/LoyaltyRedemptions*.tsx apps/web/components/LoyaltyCharges*.tsx apps/web/components/LoyaltyTransfers*.tsx apps/web/components/LoyaltyScreenshotCapture.tsx apps/web/components/LoyaltyFindingsCard.tsx apps/web/lib/giftSurfaceRegistry.ts | grep -vE '\.test\.ts$' | grep -vE '^A'; } )
[ -z "$D" ] && echo "OK carried code unchanged"
ALL=$( { git diff --name-only $BASE; git ls-files --others --exclude-standard; } | sort -u )
echo "$ALL" | grep -vE '^(plan/|ROADMAP\.md$|apps/web/app/travel/page\.tsx$|apps/web/components/(Travel|Loyalty)[A-Za-z]*\.tsx$|apps/web/lib/(domain/)?loyaltyBalances[A-Za-z]*(\.test)?\.ts$|apps/web/lib/(loyaltyAlertsUi|loyaltyBookingUi|loyaltyFlightUi|loyaltyChargeUi|loyaltyRedemptionUi|loyaltyTransferUi|loyaltyHoldGuardUi|loyaltyScreenshotUi|loyalty|loyaltyNits)\.test\.ts$|apps/web/app/api/v1/loyalty/(loyaltyBalances|loyaltyBookings|loyaltyFlights|loyaltyCharges|loyaltyInbox|loyaltyRead)\.test\.ts$|apps/web/scripts/gifts-surface-check\.mjs$)' | grep -c . | grep -qx 0 && echo "OK scope"
NEW=$( echo "$ALL" | grep -E '^apps/web/(components|app/travel|lib)/.*\.tsx?$' | grep -vE '\.test\.ts$' | while read f; do [ -f "$f" ] && echo "$f"; done )
! grep -nE 'new Date\(|Date\.now\(|toISOString|parseFloat|toFixed|Math\.round|toLocaleString|Intl\.' $(echo "$NEW" | grep -E 'components/(Travel|Loyalty)|app/travel') </dev/null 2>/dev/null && echo "OK no clock"
! git diff $BASE -U0 -- apps/web | grep -E '^\+' | grep -nE '[$][0-9]|[0-9]{1,3}(,[0-9]{3})+\.[0-9]{2}' && echo "OK no figures"
```
Expected: the five lines `OK contracts untouched`, `OK carried code unchanged`, `OK scope`, `OK no clock`, `OK no figures`, in that order and nothing else. (Fabricated test fixtures use words and small whole numbers, never money-shaped figures; the `ZQ42I` prefix marks fabricated names.)

**#10 (removals and what must remain).**
```
cd apps/web
! grep -rnE 'Needs a screenshot|Expiry watch|Elite progress' components app/travel | grep -vE ':[0-9]+:[[:space:]]*(//|\*|/\*|\{/\*)' && echo "OK removed headings"
! grep -rnE 'LoyaltyScreenshotDue|LoyaltyExpirySection|LoyaltyEliteSection' components app/travel lib --include='*.ts' --include='*.tsx' --exclude='*.test.ts' && echo "OK removed components"
[ "$(grep -rhoE "'/api/v1/loyalty/(members|programs|memberships|instruments)'" components | sort | uniq -c | tr -s ' ' | tr '\n' ';')" = " 1 '/api/v1/loyalty/instruments'; 1 '/api/v1/loyalty/members'; 1 '/api/v1/loyalty/memberships'; 1 '/api/v1/loyalty/programs';" ] && echo "OK add forms intact"
grep -rlE "findingPhrase" components | grep -c . | grep -qE '^[2-9]$' && ! grep -rnE "expires (in|today)|lapses (in|today)|has not arrived" components && echo "OK expiry phrase source"
```
Expected: `OK removed headings`, `OK removed components`, `OK add forms intact`, `OK expiry phrase source` and nothing else. The last check means at least two components (the dashboard card and the table) import `findingPhrase`, and no component spells a finding's words itself. The first check relies on `components/LoyaltyInboxReadPanel.tsx` keeping only `Needs attention: ` (with a colon), which is not one of the three patterns.

**#12 (the HTTP script and the registry).**
```
cd apps/web
grep -cF "'app/travel/page.tsx': { cls: 'numeric-only', url: () => '/travel' }" scripts/gifts-surface-check.mjs | grep -qx 1 && grep -cF "{ file: 'app/travel/page.tsx', classes: ['numeric-only'] }" lib/giftSurfaceRegistry.ts | grep -qx 1 && echo "OK registry line"
[ "$(grep -v '^[[:space:]]*//' scripts/gifts-surface-check.mjs | grep -c '/travel?tab=trips')" -ge 5 ] && [ "$(grep -v '^[[:space:]]*//' scripts/gifts-surface-check.mjs | grep -c '/travel?tab=inbox')" -ge 2 ] && echo "OK script tabs"
! grep -v '^[[:space:]]*//' scripts/gifts-surface-check.mjs | grep -nE "Elite progress|>Expiry watch<|'Needs a screenshot'" && echo "OK script no old headings"
```
Expected: `OK registry line`, `OK script tabs`, `OK script no old headings`. (`?tab=trips` is requested by H17, H18, H19, H20 and H21, `?tab=inbox` by H14 and H15, hence at least 5 and 2 non-comment occurrences.)

### What the three new unit tests and two integration tests must assert (so a stub or a no-op cannot pass)

All fixtures are fabricated (`ZQ42I` names, small whole numbers, no money-shaped figures except through the existing `formatBalance` paths on fabricated strings). Static renders use `renderToStaticMarkup` with comments stripped, the existing pattern, and the board is rendered with a fixed `today`.

- **T42i-U1** (`lib/domain/loyaltyBalances.test.ts`, pure): a fixed table of `(asOf, today)` to words. With `today = 2026-06-10`: `2026-06-10` gives `today`; `2026-06-11` (one day ahead) gives `today`; `2026-06-12` gives `today`; `2026-06-09` gives `yesterday`; `2026-06-08` gives `2 days ago`; `2026-04-12` gives `59 days ago`; `2026-04-11` gives `2 months ago`; `2025-06-10` gives `12 months ago`; `2024-06-11` gives `24 months ago`; `2024-06-10` gives `2 years ago`. Also `('2024-02-28','2024-03-01')` gives `2 days ago` (leap year), `('2025-02-28','2025-03-01')` gives `yesterday`, `('2025-12-31','2026-01-01')` gives `yesterday`. The Updated text for a reading is `12 days ago · email` style; for no reading it is `—`.
- **T42i-U2** (marks, chips, counts, by static render of the board with a fixture of six memberships A to F across a hotel, an airline and a card-points program, E's program having a second member): (a) membership A is in `screenshotDue` and has an `asOf` equal to today: its row has exactly one `data-attention="screenshot"` element with accessible name `Balance needs a screenshot`. (b) Membership B is not in `screenshotDue` and has an `asOf` 400 days old: its row has no dot. (c) Membership C is not in `screenshotDue` and has no reading at all: no dot, Balance `—`, Updated `—`. (d) Membership D is in `screenshotDue` with no reading: the dot, Balance `—`, and the sentence `The inbox is not bringing balances for this program.` in its expansion, once. (e) A finding with `membershipId` = E (an `inactivity` finding) puts exactly one `data-attention="expiry"` element containing `membership lapses in 30 days without activity` (the `findingPhrase` words) in E's row and in no other row, though E's program has a second member; a past-dated instrument with no finding marks no row; a `certificate_missing` finding shows `the annual certificate has not arrived` and no count; two findings on one membership show two `data-attention="expiry"` elements in payload order. (f) An open transfer with `overdue: true` placed on membership F gives F's row one `data-attention="transfer"` element with the text `Transfer past its usual delay`; an open transfer with `overdue: false` whose side date is 400 days before today gives no tag; an overdue transfer whose side has `membershipId: null` gives no tag on any row; a complete transfer gives none. (g) The chips: `All 6`, `Hotels n`, `Airlines n`, `Card points n` with the right counts, no `Travel cash`, `Car` or `Other` chip when no such program exists, and `Needs attention 4`: A and D carry the dot, E the inactivity finding, F the transfer tag, and A additionally carries an `instrument_expiry` finding, so A has two marks and still counts once (the count is distinct marked rows, not marks); B and C carry none. With a fixture of no marks at all the chip reads `Needs attention 0` and is still drawn, and `All` still shows its count. (h) `data-attention` appears nowhere before the first row, and the markup from the start up to the first `data-membership-id` contains neither the substring `amber` nor `Needs a screenshot`. (i) `hasMore: true` on the expiry payload renders the sentence `Showing the soonest findings only.` once on Balances; `hasMore: false` renders it zero times.
- **T42i-U3** (structure): (a) no `tab`, `?tab=` empty, `?tab=elite`, `?tab=Trips` and `tab` given twice all render Balances, with `aria-current="page"` on exactly the Balances tab link; `tab=trips` renders the stays, flights, redemptions, stay-charge and transfer sections in that order (each under its own existing rule) and no `data-membership-id`; `tab=certificates` renders `Certificates &amp; credits` and the instrument list and nothing of Trips or Inbox; `tab=inbox` renders `Loyalty inbox` and `Needs attention: ` and no table. The four tab links have the hrefs `/travel?tab=balances`, `/travel?tab=trips`, `/travel?tab=certificates`, `/travel?tab=inbox`. (b) The board's text on any tab contains none of `Needs a screenshot`, `Expiry watch`, `Elite progress`, `Nothing is close to expiring`, `Inactivity rules` as a heading, nor any elite line (`of 40 nights`, `Set a target for this year`). (c) `filter=hotel` renders only the hotel rows, the chips keep their unfiltered counts, and the first visible row of the program group carries `data-group-first="true"` even when it is not the group's first membership; `filter=attention` renders exactly the marked rows; `filter=hotel` with no hotel membership renders an empty-state sentence (`Nothing matches this filter.`) and no row, with the `All` chip present; an unknown filter value renders all rows. (d) Grouping: the program name is drawn once per group, in the group-first row, and `data-group-first="true"` appears exactly once per visible group; programs and memberships keep the order of `overview.cards`. (e) Exactly one `data-membership-id` element per membership. (f) The Updated cell and the Balance cell of a membership with a reading show `formatBalance` text and `<age words> · <source word>`; a zero balance shows `0 points`, not `—`. (g) With no `expiry` prop the table renders, every Expires cell is `—` and no inactivity-rule control is present; with no `transfers` prop no tag is drawn. (h) The page: `app/travel/page.tsx` is a server component taking `searchParams`, renders when called with no props (Balances), and the board is rendered with `tab` and `filter` from the URL. (i) The subtitle and `Nights &amp; Miles` are unchanged.
- **T42i-U4** (the expansion and the Add control): each row's expansion, present in the markup and hidden while collapsed (toggle `aria-expanded="false"`), contains: the masked member number with its copy control and `Remove number` only when a number is stored (and none when `memberNumberMasked` is null), the card link with benefit, fee-watch line and earn line for a linked card, what mail said for a membership present in `fromMail`, the typed balance entry control, one `Update from screenshot` control per row (exactly one per `data-membership-id`, none anywhere else on the page), the inactivity-rule form (`Months without activity`, `Save rule`, `Clear rule`, the saved months or `No inactivity rule`) for that row's program, and the program edit panel (name, kind, unit, aliases). For a program with two memberships, the rule form is reachable from each of the two rows. The `Expiry watch` heading is absent while that form is present. With the expiry payload absent no rule form is drawn and nothing is guessed. The page has one Add control; its four choices (Person, Program, Membership, Certificate) open the same forms with the same POST paths and body keys as before (checked by command 10's grep and by reading the source); the four add buttons are not drawn as four buttons in a row.
- **T42i-I1** (integration, real loaders, real Postgres, `TravelPage` called with a `searchParams` promise): seeds, with dates as offsets of Postgres `CURRENT_DATE`, a household with: a membership whose program the inbox is not bringing balances for and whose coverage makes the server list it in `screenshotDue` (reuse the seeding of `loyaltyScreenshotDue.test.ts`); a membership with a reading 400 days old that the server does NOT list; an instrument expiring in 5 days and one expiring in 61 days (the first yields a finding, the second does not); a membership with an inactivity rule making it lapse in the window; an open typed transfer dated `CURRENT_DATE - 11` placed on a membership (overdue) and one dated `CURRENT_DATE - 10` (not overdue, the server's rule is "strictly greater than ten"). Asserts on the rendered Balances html: the dot only on the server-listed membership; no dot on the old unlisted one; one `data-attention="expiry"` for the 5-day instrument in its membership's row only, none for the 61-day one; the tag only on the 11-day transfer's row; the chip `Needs attention` equals the number of distinct marked rows; and, run again for both signed-in users' payloads (the page has no per-user filter), identical row marks. Asserts the html holds no full member number or code canary used in the seed.
- **T42i-I2** (integration, ages from a Postgres day): renders `TravelBoard` with the real `loadOverview()` and `today` set to Postgres's `CURRENT_DATE` text (read from the database, never `new Date()`), with readings at `CURRENT_DATE - 0`, `- 1`, `- 12`, `- 100` and a reading dated `CURRENT_DATE + 1`, and asserts `today`, `yesterday`, `12 days ago · typed`, `3 months ago · typed` and `today` for the future-dated reading, plus `—` for a membership with no observation and no `0` standing in for a missing balance.

## Negative controls

| # | Rule | Input that must be rejected / excluded | Asserted by |
|---|---|---|---|
| 1 | The dot comes only from `screenshotDue` | a membership with a reading 400 days old that is not listed gets no dot; a membership with a fresh reading that is listed does get one | acceptance #6 (U2 a, b), #7 (I1) |
| 2 | A missing reading is shown as `—`, never `0`, and a due membership with no reading still gets the dot | a membership with null `balance`, `unit`, `asOf`, `source` not listed: no dot, `—` in Balance and Updated; the same listed: dot and `—` | #6 (U2 c, d), #7 (I2) |
| 3 | A zero reading is a reading | balance `"0"` with unit points shows `0 points` | #6 (U3 f) |
| 4 | A finding marks only its own membership | an `inactivity` finding on one member of a two-member program marks that row only; a past-dated instrument with no finding marks nothing; a 61-day instrument produces no finding | #6 (U2 e), #7 (I1) |
| 5 | The Expires words are `findingPhrase`'s, not re-spelled | a component containing `expires in`, `lapses in` or `has not arrived` as its own text | #10 (`OK expiry phrase source`), #6 (U2 e), carried `lib/domain/loyaltyAlerts.test.ts` unchanged (#8) |
| 6 | `certificate_missing` has no count | a finding with `daysLeft: null` renders the sentence and no digit | #6 (U2 e) |
| 7 | The transfer tag is the server's flag only | an open transfer with `overdue: false` and a 400-day-old side date: no tag; an overdue one placed on a membership: tag on that row only; an overdue one with `membershipId: null`: no tag on any row; a complete transfer: no tag; exactly ten days old: no tag, eleven: tag | #6 (U2 f), #7 (I1) |
| 8 | Needs attention counts rows, not marks, and shows 0 | a row with two marks counts once; no marks anywhere leaves a visible `Needs attention 0` chip | #6 (U2 g) |
| 9 | Kind chips only when present | no `Travel cash`, `Car`, `Other` chip when no such program exists; no chip reads 0 except `Needs attention` and possibly `All` | #6 (U2 g) |
| 10 | Nothing amber above the table, no banner | the markup before the first row contains `amber`, `Needs a screenshot`, or a count beside the title | #6 (U2 h), #10 (`OK removed headings`) |
| 11 | The old sections are gone | `Needs a screenshot`, `Expiry watch`, `Elite progress`, `Nothing is close to expiring` on any tab; `LoyaltyScreenshotDue`, `LoyaltyExpirySection`, `LoyaltyEliteSection` referenced | #6 (U3 b), #10 |
| 12 | Elite is a UI removal only | the elite route, `loadElite`, the contract types and `loyaltyRedemptionUi.test.ts` U1 (126-211) are edited | #9 (`OK carried code unchanged`, `OK contracts untouched`), #8 |
| 13 | The tab is in the URL and falls back safely | `?tab=elite`, `?tab=Trips`, empty, repeated: Balances, 200, no error; the page called with no props renders Balances | #6 (U3 a, h) |
| 14 | The tab survives a refresh | the active tab is a function of the URL only, with `aria-current="page"` on exactly one link; chip and tab hrefs are the exact strings above | #6 (U3 a) |
| 15 | Expiry watch is gone but its form is reachable | the heading absent while `Months without activity`, `Save rule`, `Clear rule` are in the expansion of every row of the program; with no `expiry` prop, no form | #6 (U4), #10 |
| 16 | Program name only on the first row of its group | `data-group-first="true"` more than once per group, or on a row that is not the first visible row (under a filter) | #6 (U3 c, d) |
| 17 | One row per membership, one screenshot control per row | two `data-membership-id` for one membership, or `Update from screenshot` outside a row or twice in one | #6 (U3 e, U4) |
| 18 | The relative age never decides anything | a stale-aged unlisted reading is never amber; an age change alters no chip count | #6 (U2 b, g), #6 (U1) |
| 19 | The age words at the boundaries | 59 days vs 60, 729 vs 730, a future date, leap day, year boundary | #5 (U1) |
| 20 | The 42a2 member-number rules are unchanged | an empty member-number save sends a request; "Remove number" sends in one tap; a second null sender | #3 via carried `loyaltyNits.test.ts` U1 to U3, #8 (only line 26 may move) |
| 21 | The null balance branch shape stays | the table's Balance cell without `m.balance === null ? <span …>—</span>` | #3 via carried `loyalty.test.ts` line 517, #8 |
| 22 | The page leaks no secret | a full member number, a full confirmation code, or an instrument description canary in any tab's html outside its own expected place | #7 (I1), carried integration tests #4 |
| 23 | Surface classification | `/travel` registered other than `numeric-only`, or a ledger table or db module read by `app/travel` | #12 (`OK registry line`), carried hygiene tests #3 |
| 24 | HTTP script reads the right tab | H17-H21 requesting `/travel` (Balances) and asserting Trips headings | #12 (`OK script tabs`) |
| 25 | `overdue` and `received` never appear in /travel text while awaiting | a class, aria-label or text with those words | HTTP script H12 step 3 (syntax-checked #11, run when the environment supports it), and #6 (U2 f: the tag text is exactly `Transfer past its usual delay`) |

## Evidence required

- `plan/tasks/P8-42i-travel-balances-table/EVIDENCE.md` with, for each of the mutations below, one line `T42i-… M<n>: <what was broken> -> <test that failed>`, each from really applying the mutation to the implementation, seeing the named test fail, and reverting (command 13 counts at least 17 `T42i-` lines).
  - M1 the dot derived from the reading's age instead of the list. M2 the dot dropped when the reading is null. M3 a null balance shown as `0`. M4 a zero count chip hidden. M5 a finding attached to the program's first membership. M6 the transfer tag derived from the side's date. M7 an unplaced overdue transfer marking the first row. M8 `Needs attention` counting marks. M9 an elite line rendered. M10 an amber class on the chip row. M11 an unknown `tab` returning an error or a 404. M12 the tab ignored on the server render. M13 the age using ceil, or printing `-1 days ago` for a future reading. M14 the program name on every row's group-first marker. M15 the group-first marker on the group's first membership when a filter hid it. M16 the `hasMore` sentence dropped. M17 the rule form drawn when no expiry payload was passed, or missing from the second member's row.
- Screenshots of the Balances table, from fabricated data only, taken with a copy of `apps/web/scripts/screenshots.mjs` (the repo's phone-UI harness: it creates its own scratch database `b8_screens`, mints a test session, and drives headless Chrome over DevTools; it needs `allowedDevOrigins` set or nothing hydrates): at **390x844 phone** and **1440x900 desktop**, each of: default Balances with at least one dot, one expiry phrase and one transfer tag visible; `?filter=attention`; one row expanded; the Add control open; and the other three tabs. In the phone shot measure and paste into EVIDENCE.md the result of `document.documentElement.scrollWidth <= window.innerWidth` (must be `true`; no horizontal page scroll), and for each visible row at 390 the first line's text (it must contain the program name and the balance) and the second line (member, tier, age, short attention note). The screenshot files are not committed if they show anything other than the fabricated `ZQ42I` data; no real figures anywhere (AGENTS.md rule).
- The browser console of those runs shows no hydration warning on `/travel` (the age uses the device day on both server and client render; see Failure modes); paste the console line count.
- The output of commands 1 to 13 in GATES.md, with the baseline numbers B, T, I.
- A short list in EVIDENCE.md of each deleted file (`LoyaltyScreenshotDue.tsx`, `LoyaltyExpirySection.tsx`, `LoyaltyEliteSection.tsx`) and where its surviving behaviour now lives (the reason sentence, the rule form and its `saveInactivityRule` call, nothing for elite).

## Failure modes to test

- Client-side re-derivation of a server rule: any date arithmetic on `asOf` that decides a dot; any `daysLeft` or window constant; any `overdue`-like test on a transfer side date.
- `screenshotDue` holds ids; a membership missing from `overview.cards` must be skipped, never guessed (the old component did the same).
- A finding's `membershipId` mapped to the wrong row (the program's first, or all of the program's rows).
- A transfer's overdue flag attached to the wrong side's membership, or to both sides; an unplaced side (`membershipId: null`) crashing the lookup or marking row 0.
- `null` versus `0`: a missing balance shown as `0`; a zero balance shown as `—`; `0` printed in a chip for a kind that does not exist; `Needs attention 0` hidden.
- Off-by-one in the age: 59/60 and 729/730 boundaries, a future-dated reading printing a negative, `floor` replaced by `round`, UTC versus local day moving a date, and the leap day.
- Hydration mismatch: the age text computed from the server's clock on the server render and from the device's day on the client (near local midnight or across time zones). The page must produce no hydration warning; if the implementer chooses a mechanism, it must keep the server html and the client html equal. Report which in EVIDENCE.md.
- Double counting: a membership with two marks counted twice in `Needs attention`; a JOIN-like duplication where `flatMap` over cards and findings yields a row twice.
- Group-first marker wrong under a filter (the first visible row, not the first stored); program name repeated; a program whose only membership is filtered out leaving an orphan heading.
- Chips counts computed after filtering instead of before; a chip link dropping `tab=balances`; a tab link keeping a stale `filter`.
- An unknown or repeated query value throwing (`tab=a&tab=b` gives an array), or `searchParams` read synchronously (it is a promise in this Next version; read `node_modules/next/dist/docs/` for the page props convention before writing).
- `router.refresh()` after an edit throwing the person back to Balances, or clearing the filter, because the tab were kept in component state only.
- The expansion's content absent from the markup (not testable) or visible while collapsed; `aria-expanded` not toggling; focus lost on toggle; the toggle and screenshot buttons smaller than a finger target on the phone (at least 32 px high, as the existing `min-h-8` controls).
- A second `Update from screenshot` per row (one in the row, one inside the reused membership line) or none in a row.
- A new component swept by the hygiene tests failing for `new Date(`, `fetch` placement, `innerHTML`, a `member_number` or `/member-number` mention, a `.length}` or a `total:` pattern.
- The `Needs attention` chip text colliding with the pinned `Needs attention: ` (with colon and space) and `Nothing needs attention` strings, or with `FORBIDDEN_SECTION` scans in other files; the chip must not use the colon form.
- The phrase `overdue` or `received` appearing in `/travel` html (H12) through a class name, `data-` value or aria-label.
- Elite: leaving `LoyaltyEliteSection` imported, or deleting the elite route, loader or types.
- The page still calling `loadElite()` only to throw the result away (a wasted query), or no longer calling a loader the Trips tab needs.
- Trips, Certificates or Inbox losing their "drawn only when" rules, or their order, when moved under a tab; Trips with nothing to draw rendering a blank tab (it must render a one-line `Nothing here yet.`).
- An `expiry` finding whose instrument description is rendered only when the row is expanded but is missing from the expansion: the description, due date and last-activity date that 42g's section showed must stay reachable in the row's expansion.
- Both users see the same page (no per-user filter): a mark that differs by viewer is a leak or a bug.
- Phone: horizontal page scroll at 390 px; chips wrapping off-screen; long program or member names overflowing (must wrap with `break-words`).

## Rollback

Revert the task's commit (`git revert <sha>`). There is no migration, no schema change, no stored data written or restored, and no contract change, so nothing else needs undoing: the URL parameters `tab` and `filter` are harmless on the reverted page (ignored), the stored yearly elite target was never touched and the old page reads it again, and the three deleted components return with the revert. If a deployed page misbehaves before a revert can ship, `/travel` with no query still renders Balances, and the Trips, Certificates and Inbox content stays reachable at `/travel?tab=trips`, `/travel?tab=certificates` and `/travel?tab=inbox`.

## G0 amendments (orchestrator, 2026-12-07)

- **A0.1** Every fenced block (#4, #8, #9, #10, #12) is run with `bash` (saved to a file and run as `bash <file>`), never pasted into zsh: zsh fails an unquoted `--include=*.ts` with "no matches found" and does not word-split `$VAR`.
- **A0.2** #10's first line ignores comment lines, because the carried `components/LoyaltyInboxReadPanel.tsx` (which #9 forbids touching) mentions "Needs a screenshot" in a comment. The check is about rendered text.
- **A0.3** #10's `--include`/`--exclude` globs are quoted; #9's no-clock grep reads `</dev/null` so an empty file list cannot hang on stdin.
- **A0.4** #12's leftover no-op loop line is removed.
- **A0.5** T42i-U2's fixture is six memberships A to F (the draft said five while naming six); `All 6`; the two-marks case is A (dot plus an `instrument_expiry` finding).
- **A0.6** Non-goals gain the accepted loss of rule controls for a program with a rule and no membership.
- Vacuity runs on the unmodified tree, recorded in GATES.md: #8 prints `done`, and a whitespace edit at line 3 of `lib/loyalty.test.ts` made it print `hunk 3-3 outside the allowed ranges` / `FAIL`; #9 prints its three applicable OK lines on a clean tree; #10 fails `OK removed headings` and `OK removed components` today (expected) and passes `OK add forms intact`; #12 passes `OK registry line` and fails `OK script tabs` today (expected).

- **A0.7 Baselines measured at G0 on `b18a610`:** B = 137 test files, T = 1508 tests (all passed); lint exit 0 with 5 warnings, 0 errors; I = 475 integration tests, `0 475 0` on the 7th. So command #3 expects `Test Files  139 passed (139)` and `Tests  1512 passed (1512)`; command #4 expects `0 477 0` (or `0 477 1` on the 1st); command #2 expects no more than 5 warnings.
