# P8-42g-loyalty-alerts — expiry and missing-certificate findings are evaluated daily from stored data and shown in a new `Expiry watch` section on /travel and a dashboard card that exist only while something is due, and announced once per threshold per recipient by a content-free push to every active b8 user; inactivity expiry rules are typed per program; the daily digest is not touched

**Roadmap item:** ROADMAP.md §5 Phase 8 step 42g; LOYALTY-ROADMAP.md §3 (surfaces table: Dashboard, Push — 42g; Daily digest dropped by owner decision, see Deviations), §6 42g, §7 guardrails (member numbers never in mail or push); origin `plan/tasks/P8-42g-loyalty-alerts/ITEM.md` (binding except where "Deviations from the ITEM" says otherwise). "42b" means the card fee watch, "42c2" the inbox reading queue and its Needs-attention panel, "42e1/42e1b" stays and flight segments, "42e2" redemptions, "42f" transfers, all as merged at HEAD `ea4e9d8`.
**Status:** FROZEN at G0 2026-12-02 (amendment A0 at G1, A1 at G3)
**Author:** spec-writer

**Owner decisions (2026-12-02), recorded.** (1) **No digest widget**: the digest stays free of loyalty content, there is no amendment to the P0.5-33 allowlist, and `digest.ts`, `digestRead.ts`, `digest.test.ts` and the digest sender are byte-identical. (2) Lead times: findings show from 60 days before a due date; push at 30 days and at 7 days before; a missing certificate is pushed once. (3) Inactivity rules are typed per program; a program with no rule gives no inactivity finding; nothing is seeded; one new route. (4) **Push goes to both b8 users**: every finding goes to every active (non-revoked) b8 user, whichever household member holds the membership, including findings about the non-user member; dedupe is per recipient; a revoked user gets nothing. (5) Defaults stand: the reading queue stays out (Q4), the card sits inside the alert bell (Q5), the no-activity anchor is the earliest reading (Q8), a zero balance is never an inactivity finding (Q9), a due date that has passed drops out silently (Q10), the caveats of Q11.

**How figures are handled (AGENTS.md public-repo rule).** The same rule as 42f. No balance, point amount, member number, fee date, fee amount or real program rule goes into code, comments, fixtures, tests, logs or commit messages. Fabricated data only: programs, members and descriptions named `ZQ42G ...`, aliases starting `zq42g`, sender domains on `.test`; a member number or a description canary is built at run time inside the test (never written as a literal). A fabricated balance has at most two digits and is a repeated digit (`11`, `22`). Dates are day offsets from Postgres `CURRENT_DATE`. An id that must not exist is built in the test (`2 ** 30`). No run of six or more digits and no comma-grouped number appears in this spec or in any file the task adds. `tsc` runs with `--incremental false`. Every command is for `/bin/bash` 3.2 and uses no `set -e`. Scans separate test files from source by PATH (`':(exclude,glob)**/*.test.ts'`, or a `case` on the file name), never by line text. **A path containing `[id]` is never used as a regex**: it is matched with `grep -F`, a quoted `case` pattern or bash literal substitution; `git show` takes repo-relative paths and a git pathspec containing `[id]` is avoided or written `:(literal)`. Push and the network are faked in every test; this task makes no model call and sends no mail.

## Goal
Today the household's loyalty data can say that a certificate expires, that a membership has a lapse rule, or that a card's annual certificate never arrived, and nothing tells anyone unless they open /travel. After this task:

1. **A findings list, derived on every read.** Three kinds of finding exist: `instrument_expiry` (a typed or imported certificate or credit that expires within the window), `inactivity` (a membership with a positive balance and a typed inactivity rule whose lapse date is within the window) and `certificate_missing` (the 42b fee watch already says `overdue` for a linked card). One loader, `loadLoyaltyExpiry()`, answers all consumers; nothing about a finding is stored (D1 to D4).
2. **Typed inactivity rules.** A person types, per program, the number of months without activity after which that program's balance lapses, or clears it. No program has a rule until someone types one (D3).
3. **Three surfaces, one list.** A new `/travel` section titled exactly `Expiry watch`; a dashboard card inside the alert bell that renders nothing when the list is empty (D8); a push (D6).
4. **Push, once per threshold per recipient.** A daily step records, per finding, lead-time threshold and recipient, that a notice went out, and sends at most one content-free ping per active b8 user per run, only for thresholds not yet noticed to that user (D5, D6).
5. **The digest is untouched.** No loyalty content reaches mail; no allowlist amendment is made.

No ledger row is read or written by this task's own code; the one ledger-derived fact (`certificate_missing`) is taken from the existing 42b fee watch, which reads through `visibleTransactions(null)` and is not copied.

## Decisions
Each is binding; the short reason is for the reviewer.

**G1 amendment A0 (orchestrator, 2026-12-02; raised by contract-guardian).**
1. **Retention never re-arms a live finding.** D5's "removed 30 days after their due date" would delete a
   `certificate_missing` notice (its due date is the expected-by date, already past while the finding lives) and the
   next run would push again — a ping every day, against owner decision 2 ("pushed once") and negative control 8.
   Amended: a notice row is deleted only when its due date is more than 30 days past **and** no current finding has
   the same kind, subject id and due date. A notice of a live finding is kept however old.
2. **The `certificate_missing` threshold is stored as `0`** (the contract's CHECK allows only 0 for that kind and only
   7 or 30 for the other two). It is a named local in `apps/web/lib/domain/loyaltyAlerts.ts`, not a contract export.
3. **Test, inside the existing scenarios (no new `it`, so counts and baselines are unchanged):** T42g-I4 gains a
   `certificate_missing` finding whose expected-by date is more than 30 days in the past and whose notices exist for
   both users: one run sends no request and both rows remain; and a dated finding's notice more than 30 days past due
   with no live finding is removed by the same run.
4. **Mutation M-A0:** retention by date alone → I4 fails (a request is sent, or the row is gone).

**G3 amendment A1 (orchestrator, 2026-12-03; from REVIEW-1 N1, N2).**
1. **The daily step reads the uncapped derivation** (`deriveLoyaltyFindings()`), never the display-capped loader, so a
   finding past `LOYALTY_FINDINGS_MAX` is still announced and A0 retention still sees it as live. **Test, inside
   T42g-I4 (no new `it`):** seed more than `LOYALTY_FINDINGS_MAX` findings so that one dated finding and one
   `certificate_missing` whose notices are more than 30 days past due both fall beyond the display cap; one run must
   announce the dated one to both users and must neither re-ping nor delete the old `certificate_missing` notices.
   **Mutation M-A1:** the step reads `(await loadLoyaltyExpiry()).findings` → I4 fails.
2. **D2 activity is a balance change only.** Two consecutive readings with equal balance digits are not activity
   even when their units differ. **Test, inside T42g-I2:** readings of equal digits with a changed unit do not move
   the anchor. **Mutation M-A1b:** treat a unit change as activity → I2 fails.

**D1 — What a finding is, and the window.** A finding is derived at read time from Postgres `CURRENT_DATE`; nothing about it is stored. The window is `LOYALTY_FINDING_WINDOW_DAYS` = 60 days. `daysLeft` is the integer `due date minus CURRENT_DATE`, computed in Postgres, never in JavaScript, and is never negative: a finding whose due date is before today is **not a finding** (an expiry that has passed is a lapse, not a warning; stated limitation, Q10). `daysLeft` 0 means the last day. Instruments and memberships are treated as valid **through** their due date.
- **`instrument_expiry`:** an instrument with `expires_on` not null, `used_on` null, and `0 <= expires_on - CURRENT_DATE <= 60`. An instrument with no expiry date is never a finding. A used instrument is never a finding. An instrument's `kind` does not matter. The subject is the instrument; its due date is its `expires_on`.
- **`inactivity`:** a membership whose program has a typed rule of N months (D3), whose **current balance is positive** (the newest observation by the existing newest-wins order: as-of date, then recorded time, then id; a membership with no observation or a zero balance has nothing to lapse and is never a finding), that has a last-activity date (D2), and whose due date `last activity + N months` (Postgres date plus interval, whatever the calendar yields) satisfies `0 <= due - CURRENT_DATE <= 60`. The subject is the membership; `lastActivityOn` is the date used.
- **`certificate_missing`:** a linked-card membership whose 42b fee watch state is `overdue`. Its `daysLeft` is null (a past-due state, not a countdown) and its `dueOn` is the fee watch's expected-by date. The finding disappears when the watch leaves `overdue` (the certificate is seen) and re-arms for the next fee. **The fee watch is reused, not re-derived**: no second copy of the fee phrases or the refund rule exists in the app (command 18).
- Ordering: dated findings first by `daysLeft` ascending, then `certificate_missing` entries by expected-by date ascending; ties by kind (`instrument_expiry`, `inactivity`, `certificate_missing`), then program name folded to lower case, then subject id. At most `LOYALTY_FINDINGS_MAX` = 50 entries; `hasMore` is true exactly when more than 50 findings exist.

**D2 — What counts as activity (inactivity anchor).** From stored data only, for one membership, the last-activity date is the greatest of:
1. a **booked** stay of that membership whose `check_out` is on or before `CURRENT_DATE` (date: `check_out`);
2. a **booked** segment of that membership whose `flight_date` is on or before `CURRENT_DATE` (date: `flight_date`); a redemption is a stay or segment and so is counted through them;
3. a transfer side of that membership (out side or in side, typed or from mail, **not dismissed**) whose date is on or before `CURRENT_DATE`;
4. a **balance change**: in the membership's observations ordered by the newest-wins order, two consecutive readings whose balances differ; the activity is dated at the **earlier** reading's as-of date. *Why the earlier:* the change happened after that date and no later than the other, and a notice must never be late; the cost is a notice up to one statement cycle early. A reading that repeats the same balance is not activity.
**Nothing else counts:** an observation that merely repeats a balance, a cancelled stay or segment, a stay or flight dated in the future, a dismissed transfer, an instrument's issue or use date, a card charge, an earn estimate, and a reading of another membership. If no activity from 1 to 4 exists but the membership has at least one observation, the anchor is the **earliest observation's as-of date** (stated limitation: the true last activity may be earlier, so the notice may be late; Q8). With no activity and no observation there is no anchor and no finding.

**D3 — Where inactivity rules come from.** A typed per-program value, stored as `months`, an integer from 1 to `LOYALTY_INACTIVITY_MONTHS_MAX` (120). **No program has a rule unless a person typed one; nothing is seeded and no default exists** (a wrong default would be a false alarm on every program that never expires; programs' real rules are not guessed). A person sets or clears it through the new route (D11). Changing the months changes the due date and so re-arms the notices (D5). Absent rule: no `inactivity` finding for any member of that program.

**D4 — Needs attention is not widened.** The existing `/travel` "Needs attention" panel is the 42c2 reading queue (apply / not mine / ignore). Its phrases, counts, schemas and its stated rule "the queue is NOT an alert: no push, digest line or dashboard card" are **unchanged**. The findings of D1 live in a new section beside it and nowhere inside it. "Non-empty" for the card and the push means the findings list of D1 is non-empty; the reading queue never reaches them (Q4). Neither the new section nor the card contains the words `Needs attention`.

**D5 — Dedupe: a table is required, and why.** The scheduler can skip days (its own header says a sleeping machine skips a run), so "notify exactly N days before" would miss. The rule is: a finding has **lead thresholds** `LOYALTY_FINDING_LEAD_DAYS` = 30 and 7 (for `instrument_expiry` and `inactivity`) and a single threshold for `certificate_missing`. A threshold is **crossed** when `daysLeft` is less than or equal to it (a `certificate_missing` finding crosses its one threshold as soon as it exists). A notice is the fact "threshold T of finding F was announced to user U". The daily step records notices in a new table, `loyalty_alert_notices`, uniquely keyed by (kind, subject id, due date, threshold, **recipient user id**). The due date is part of the key, so editing an instrument's expiry date, an inactivity rule or the activity that moves a due date re-arms the notices; the same unchanged finding never does. Rows hold no member number, balance, description, name or program name, and are removed 30 days after their due date. **At most one notice per finding per threshold per recipient**, with these exact consequences: a finding first seen with 5 days left crosses both 30 and 7 and records both for each recipient in one step with one ping per recipient; a finding with 45 days left crosses neither and sends nothing; a notice is never repeated on a later day. A recipient whose ping reached no device has **no notice recorded for them**, and the other recipient's notices are unaffected, so the first recipient is retried alone on a later run. Stated limitation: the send happens before the record (D6), so a process crash between the two can repeat one ping the next day (Q11).

**D6 — The daily step and its push routing.** `runLoyaltyAlertsDaily()` (exported from `apps/web/lib/loyaltyAlerts.ts`, no parameter) resolves with `undefined` on every path, never rejects, and logs only fixed messages that carry no data. It takes its own advisory lock on a dedicated client (a name no other loyalty lock uses; not obtained: return at once, send nothing, write nothing; released on every path), so the startup run and the timer cannot both ping. It runs in the daily job **after `runLoyaltyChargeMatchDaily()` and before `runDailyDigest()`**. Algorithm, as observable behaviour:
1. Load the findings of D1, the **active recipients** (every b8 user whose `revoked_at` is null) and the recorded notices.
2. **Routing: every finding goes to every active recipient**, whichever household member holds the membership, and whether or not that member is a b8 user. The household member's `user_id` plays no part in routing. A revoked user is never a recipient and gets nothing; there is no fallback from a revoked user to anyone.
3. For each recipient, keep the crossed thresholds that have no notice for that recipient. A recipient with at least one such threshold gets **one ping per run** however many findings or thresholds, using the existing `sendWebPush('normal', userId)` with that recipient's user id.
4. A notice is recorded for a recipient's pending thresholds **only when that recipient's ping reached at least one device** (the function's return value is greater than zero). Zero devices (no subscription, no VAPID keys, every attempt failed) records nothing for that recipient.
5. Expired notice rows are removed; nothing else is deleted.
**The push carries no content.** The ping is the existing empty-body push whose text is the constant in `apps/web/public/sw.js` (`Something needs you. Open to see.`, title `b8`, tag `b8-daily`); `sw.js`, `webPush.ts`, `pushPing.ts` and `vapid.ts` are byte-identical to HEAD, so no program name, kind, day count, member name or number can reach the push, and the P3-25 decision stands. Because both users are pinged about everything, the second user learns that the owner's and the non-user member's memberships have something due, and the owner learns the same of the second user's; this is the owner's decision. The digest's own ping and this step's ping can both arrive in one morning; the shared tag makes the second replace the first (Q11).

**D7 — The shared loader and its payload.** `loadLoyaltyExpiry()` (exported from `apps/web/lib/loyaltyAlertStore.ts`, no parameter, no viewer) reads the loyalty tables and the existing fee watch, and answers `{ findings, hasMore, rules }`. A finding is `{ kind, programId, membershipId, instrumentId, daysLeft, dueOn, lastActivityOn, description }`, where `instrumentId` and `description` (the instrument's typed text) are non-null exactly for `instrument_expiry`; `lastActivityOn` is non-null exactly for `inactivity`; `daysLeft` is null exactly for `certificate_missing`; `dueOn` is `YYYY-MM-DD` text. `rules` is one `{ programId, months }` per program with a typed rule (programs with none are absent). Dates are Postgres text; no `Date`. **No member number (full or masked), balance, amount, fee date, fee amount, reference or evidence key is in the payload.** An empty world is `{ findings: [], hasMore: false, rules: [] }`. The same loader feeds `/travel`, the dashboard card and the step; no consumer re-derives a finding (command 18 also scans for a second derivation). The loader reads **no ledger table itself**: the only ledger-derived input is the existing fee watch, which reads through `visibleTransactions(null)` and excludes gift-held rows for every viewer, so the list is identical for both users and for every token (gift rule). The `/travel` page stays `numeric-only` and the dashboard stays `text-bearing` in the registry; neither registry line changes.

**D8 — The `/travel` section and the dashboard card.** UI work starts from the `uiux-promax` skill.
- **Section** (new file `apps/web/components/LoyaltyExpirySection.tsx`; the board takes a new optional `expiry` prop; rendered directly after `LoyaltyScreenshotDue` and before `LoyaltyAddPanel`), titled exactly `Expiry watch`. It always renders when the prop is present (the rule form must be reachable with no findings). Fixed phrases, each exactly once in the component file: `Expiry watch`, `Nothing is close to expiring` (shown exactly when the list is empty), `Inactivity rules`, `Months without activity`, `No inactivity rule`, `Save rule`, `Clear rule`, `Last activity`, `Showing the soonest findings only.` (shown exactly when `hasMore`, no number). The words of a finding are written once, in a pure function in `apps/web/lib/domain/loyaltyAlerts.ts` (`findingPhrase`), used by the section and the card so both say the same thing. For `{when}`: `today` for a day count of 0, `in 1 day` for 1, `in {n} days` for 2 or more. The three phrases, exact: `instrument_expiry`: `a certificate or credit expires {when}`; `inactivity`: `membership lapses {when} without activity`; `certificate_missing`: `the annual certificate has not arrived`. The instrument's description is never part of a phrase; the section shows it beside the phrase for an instrument finding. Each finding shows the program name and member display name (looked up from the overview the board already has; an unknown id shows nothing guessed), the phrase, the due date, and for `inactivity` its `Last activity` date. It shows no balance, no total and no count. The rule form lists the programs from the overview, a whole-number months field per program, and `Save rule` / `Clear rule`. The component sends nothing itself: every request goes through `apps/web/lib/loyaltyAlertClient.ts`, which calls only the route of D11. The component file contains none of `member_number`, `process.env`, `innerHTML`, `.length}`, `fetch`, `Needs attention`, `Not mine`, `Ignore`, `balance`, `toFixed`, `toLocale`, `Intl`, or `total|count|miles|credits` followed by `:` or `=`. The heading occurs once in the component file and nowhere else under `apps/web/components`. No edit to `LoyaltyInboxReadPanel.tsx` or any existing section.
- **Card** (new file `apps/web/components/LoyaltyFindingsCard.tsx`, exported default `LoyaltyFindingsCard({ findings })`): returns null when the list is empty. Otherwise one amber card in the style of `ValuationStalenessCard`: the first finding as `{program name} ({member display name}) — {phrase}`, `And {n} more.` when there are others (the count is in-app only), and a link `Open` to `/travel`. It is rendered inside the existing `AlertBell` after `ValuationStalenessCard` and adds one to the bell's count when the list is non-empty. The card receives program and member names from the same payload the page already loads (the page loads the overview for names; the card file itself reads nothing). The dashboard's past-month view is unchanged. Both users see the same card. The card contains none of `member_number`, `process.env`, `innerHTML`, `fetch`, `Needs attention`.

**D9 — The digest is not touched.** No loyalty finding, count, name or phrase appears in the daily mail, and no file of the digest is edited: `apps/web/lib/domain/digest.ts`, `apps/web/lib/digestRead.ts`, `apps/web/lib/domain/digest.test.ts`, `apps/web/lib/dailyDigest.ts`, `digestWindow.ts`, `digestImage.ts` and `mailConfig.ts` are byte-identical to HEAD (command 12), no new source file mentions the digest (command 11), `plan/tasks/P0.5-33-delivery-channel/DECISION.md` is byte-identical (command 12), and the digest data read for a fixed instant is the same with or without findings (T42g-I5).

**D10 — What is never written, and no ledger.** The step, the route and the loader write only `loyalty_inactivity_rules` and `loyalty_alert_notices` (and `sendWebPush` writes its own subscription bookkeeping, unchanged). They never write observations, instruments, memberships, programs, stays, segments, redemptions, transfers, any read table, `household_members`, `users`, `accounts`, `transactions`, `account_valuations` or `alert_sends`, and name no ledger table, no `visibleTransactions`, no gift helper, and neither `landscape` nor `exclude_from_budget` in any added line. The step file does not name `is_owner` or `household_members` (routing does not use them; command 17).

**D11 — The rule route.** One new route, `POST /api/v1/loyalty/programs/[id]/inactivity`, resolves the caller first through the helper every loyalty route uses (401 with no credential, 403 for a read-scope token). Request, strict: `{ months }` where `months` is a whole number from 1 to 120, or `null` to clear. Answer 200 `{ rule: { programId, months } }` (months null after a clear); setting an existing rule replaces it; clearing an absent rule is 200. A bad id or a bad body is 400 `INVALID_INPUT` with a fixed sentence per class that echoes nothing (no id, months or name); an unknown program id is 404 `NOT_FOUND`. No new error code. Registered in `giftSurfaceRegistry.ts` as `no-transaction-data` (its answer is a program id and a number of months; it reads no ledger). Two simultaneous requests for one program end with one stored rule (the last write), never an error.

## Deviations from the ITEM (named so the reviewer does not read them as omissions)
1. **ITEM step 4 (the daily digest widget and its allowlist amendment) is dropped by owner decision (2026-12-02).** The digest stays loyalty-free and no amendment is drafted or recorded.
2. **ITEM step 5 routing is replaced by owner decision**: the ITEM said push to the member's own user and to the owner for a non-user member; the owner decided every finding goes to every active b8 user (D6).
3. **The findings are not rows of the existing Needs-attention panel** (ITEM step 2 allows "beside the panel"). That panel is unchanged (D4).
4. **Push is content-free and has no wording of its own**: the existing ping is reused, so the P3-25 decision is untouched and no amendment is needed (D6).
5. **Missing certificate is already detected** (the 42b fee watch, state `overdue`), so it is in scope for the list, the card and the push, without a new detector.
6. **A new route and a new table are needed** only because the program catalog has no inactivity rule and the ITEM asks the spec to decide where the rule comes from; it is typed (D3).

## Non-goals
The reviewer enforces each as a defect if present.
- **No change to the daily digest or its allowlist**: no widget, no line, no field on `DigestData`, no edit to any digest file, no amendment to `DECISION.md` (D9).
- **No change to the Needs-attention panel or the 42c2 queue**: not its phrases, counts, schemas, the `inboxRead` payload keys, `LoyaltyInboxReadPanel.tsx`, or the rule that the queue is not an alert. The queue does not reach the card or the push.
- **No use of the `@b8/contracts/findings` vocabulary** (`FindingKind`, `assembleFindings`, `findingsDigest`), no change to the `/digest` page, `AlertBell`'s behaviour beyond one more counted card, or any `findings*` file.
- **No push content.** No payload, no body, no new text in `sw.js`, no per-finding or per-program notification, no change to `webPush.ts`, `pushPing.ts`, `vapid.ts`, `overdraftWatch.ts`, quiet hours, preferences or a user setting for any of this. No routing by household member, no use of `household_members.user_id` or `users.is_owner` to route.
- **No balance, point, mile or night amount, and no member number, tier, confirmation code, fee amount or fee date** in a push, a log line, a notice row, the rule route's answer, or any new payload key. (Member display names appear only in the in-app section and card.)
- **No seeded inactivity rule, no default rule, no real program's rule written anywhere**, and no inference of a rule from mail.
- **No new activity source**: earn estimates, card charges, instrument issue or use dates and unchanged-balance readings are not activity (D2). No change to how observations, stays, segments, redemptions or transfers are read or written.
- **No snooze, acknowledge, dismiss or "I used it" action on a finding**; a finding ends when its data changes (the instrument is used or re-dated, activity is recorded, the certificate is seen).
- **No change to the 42b fee watch** beyond, at most, prefixing `export` to one existing declaration in `loyaltyStore.ts` (checked by exact diff); no second copy of its rules.
- **No change to** `LoyaltyOverviewSchema`, `LoyaltyProgramSchema`, `LoyaltyProgramPatchRequestSchema`, `LoyaltyInboxReadSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyRedemptionsSchema`, `LoyaltyTransfersSchema`, `LoyaltyMembershipSchema`, any existing route, any error code, or `giftSurfaceWiring.test.ts`; no new page (so no `PAGES` table entry).
- **No model call and no reader**; the agent tool (42h), flight charge matching, and the open nits of earlier tasks are out of scope; no repair of `apps/web/app/api/v1/budget/yearEndMoves.test.ts` (it fails on the 1st of a month only).
- **No `console.` call, no `new Date(`, `Date.now(`, `toISOString`, `getTime(`, `parseFloat`, `parseInt`, `toFixed`, `Math.round`, `toLocaleString` or `Intl.` in any added non-test line.**

## Scope cut — for the owner
The owner chose one task for 42f and 42g stays one task: the exit criterion ("nothing expires without a notice") needs inactivity expiry. With the digest dropped the task is smaller. If it still feels too large, the clean cut line is: **42g1** = `instrument_expiry` and `certificate_missing` findings, the section without the rule form, the card, the push step and its notice table (no new route and no rules table, so the route-count, `LOYALTY_ROUTE_FILES`, registry, response-schema, response-count and `H22` pins do not move), and **42g2** = typed inactivity rules, the activity derivation, the rule form and the one route (all those pins move there). The owner has already said to keep the one route in this task, so this is recorded only as an available cut, not a recommendation.

## Contracts touched
G1 runs (contract-guardian). The implementer edits none of `packages/contracts/**` other than as G1 hands it, `migrations/**`, `db/**`.

| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/<next>_loyalty_alerts.sql` (the suffix `_loyalty_alerts` is fixed so the scope command can name it) | Two new tables, nothing else. `loyalty_inactivity_rules`: one row per program with a typed rule (program reference with ON DELETE CASCADE, unique per program; months, whole number 1 to 120; updated date). `loyalty_alert_notices`: one row per announced threshold per recipient (kind of finding, subject id as a plain integer with no foreign key, due date, threshold as a whole number, recipient user id as a plain integer, notified date; unique over kind, subject id, due date, threshold and recipient; no column for a name, program, member, number, balance or text). No existing table, column, constraint or index is altered or dropped. A `down` drops the two tables only. | additive (new tables) |
| `db/schema.sql` | The two tables, constraints and indexes, in step with the migration. Added lines only. | additive |
| `packages/contracts/loyalty.ts` | New exports only: constants `LOYALTY_FINDING_KINDS` (`instrument_expiry`, `inactivity`, `certificate_missing`), `LOYALTY_FINDING_WINDOW_DAYS` (60), `LOYALTY_FINDING_LEAD_DAYS` (30 and 7), `LOYALTY_FINDINGS_MAX` (50), `LOYALTY_INACTIVITY_MONTHS_MAX` (120); strict `LoyaltyFindingSchema` (refined: `instrumentId` and `description` non-null exactly for `instrument_expiry`; `lastActivityOn` non-null exactly for `inactivity`; `daysLeft` null exactly for `certificate_missing` and otherwise 0 to 60; `dueOn` a calendar date), strict `LoyaltyInactivityRuleSchema` (`{ programId, months }`), strict `LoyaltyExpirySchema` (`{ findings, hasMore, rules }`, at most 50 findings, `hasMore` true only with a full list, one rule per program), the request `LoyaltyInactivityRuleRequestSchema` (`{ months }`, whole number 1 to 120 or null), the result `LoyaltyInactivityRuleResultSchema` (`{ rule }`), and **one** new envelope `LoyaltyInactivityRuleResponseSchema` (exact name). Inferred types follow. No schema has a key that can hold a member number, balance, amount, reference, evidence key or name. No existing schema, enum, constant or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One pinned line: `expect(responses.length).toBe(18)` becomes `toBe(19)`. No other line changes. | additive (pin follows the one new export) |

No digest type, no `DigestData` member and no `DECISION.md` text changes.

## Conventions this task must honor
- **Sign:** this task carries no money and no signed amount. `daysLeft` is a non-negative whole number (a due date before today is not a finding, never a negative count); `months` is a positive whole number. The only ledger-derived input, the fee watch, keeps its own convention (a card fee is a positive row on the card account; nothing is negated here and none of its rules are restated).
- **Rounding:** none. Day counts are integer date differences; the lapse date is `date + interval` in Postgres; nothing is summed, averaged or converted.
- **Landscape + exclusions:** not applicable to any added line; `hidden`, `exclude_from_budget` and `landscape` are not named by added code. Gift rule: the missing-certificate fact comes only from the 42b fee watch (`visibleTransactions(null)`, gift-held rows excluded for everyone), so the list is the same for both users and every token; a fee row held by an unrevealed gift is no fee and raises no `certificate_missing`.
- **Null semantics:** `daysLeft` null means "past due, not a countdown" and is shown as the phrase, never as a zero; a program with no rule shows `No inactivity rule`, never a zero or a default; an empty list renders no card; a membership with no balance reading or a zero balance is never an `inactivity` finding (this app shows "—"/nothing rather than a wrong zero).
- **Dates and clock:** "today", every window and every comparison are Postgres `CURRENT_DATE` arithmetic or integer arithmetic on date text; the notice retention and the lead thresholds likewise. The time zone is the database session's, as in every other loyalty date.
- **Ordering:** findings order by `daysLeft`, then kind, program name and subject id, never by arrival or `created_at`; observations are read in the existing newest-wins order (as-of, then recorded time, then id), never by arrival alone.
- **Determinism:** push and the network are faked in every test (a stubbed `fetch` for the push service with VAPID test keys); this task makes no model call and sends no mail; Postgres is the throwaway `b8_p42a_throwaway`; every row an assertion reads is seeded by the test.
- **Cross-cutting source scans (named so a failure is read correctly):** `loyaltyReadUi`, `loyaltyBookingUi`, `loyaltyFlightUi`, `loyaltyNits`, `loyaltyChargeUi`, `loyaltyRedemptionUi`, `loyaltyScreenshotUi`, `loyaltyTransferUi`, `giftSurfaceWiring` (W4: the registry lists exactly the route files on disk; the `sw.js` push-handler check), `findingsWiring` and `loyalty.test.ts` T42a-U8 / T42a-C10 read every component, lib or route file and the registry. A failure in one of them outside the pins of command 10 is a G2 amendment, never a silent test edit.

## Toolchain prerequisites
All commands run under `/bin/bash` 3.2 from the repo root. The orchestrator measures every row at G0; a mismatch is a G0 FAIL and the numbers in commands 3, 4 and 5 are corrected before freezing.

| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `psql` and local Postgres with CREATEDB | **yes** | local install | `psql -d postgres -tAc "select 1"` → `1` | filled at G0 |
| T2 | Throwaway DB `b8_p42a_throwaway` at the transfers migration (the newest at HEAD), no `ZQ42G` rows, neither new table yet | **yes** | reuse; else `createdb b8_p42a_throwaway` then `DATABASE_URL=postgresql://localhost/b8_p42a_throwaway npm run migrate:up` | `psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42G%')\|\|','\|\|(select count(*) from household_members where display_name like 'ZQ42G%')\|\|','\|\|(to_regclass('public.loyalty_inactivity_rules') is null)::text\|\|','\|\|(to_regclass('public.loyalty_alert_notices') is null)::text\|\|','\|\|(to_regclass('public.loyalty_transfers') is not null)::text"` → `0,0,true,true,true` | filled at G0 |
| T3 | Unit baseline | **yes** | existing | `npm test 2>&1 \| tail -8` → `Test Files  133 passed (133)`, `Tests  1501 passed (1501)` | filled at G0 |
| T4 | Lint baseline | **yes** | existing | `npm run lint; echo "exit=$?"` → 0 errors, 5 warnings, `exit=0` | filled at G0 |
| T5 | Integration baseline 463 on the unmodified tree, with `apps/web/app/api/v1/budget/yearEndMoves.test.ts` failing one test on the 1st of a month only | **yes** | existing | fenced block **#4** on the unmodified tree, expecting 463 and `0 463 0` on any day but the 1st, `0 463 1` on the 1st | filled at G0 |
| T6 | `tsc` with `--incremental false` | **yes** | existing | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` → `exit=0` | filled at G0 |
| T7 | HEAD is `ea4e9d8` or a descendant and only `plan/` is dirty | **yes** | adjudicated at G0 | `git status --short \| grep -v ' plan/' \| wc -l \| tr -d ' '` → `0` | filled at G0 |
| T8 | No iCloud-evicted (dataless) files in the checked trees | **yes** (hazard) | n/a | `find apps/web packages migrations db node_modules -flags +dataless -type f -not -path "*/.next/*" -not -path "node_modules/react-native*" -not -path "node_modules/@react-native*" -not -path "node_modules/@expo*" -not -path "node_modules/expo*" \| wc -l` → `0`, re-checked before each gate run | filled at G0 |
| T9 | `ANTHROPIC_*`, `LOYALTY_IMAP_*` and `VAPID_*` unset in the gate shell (a set `VAPID_*` would let a carried daily-job test reach a real push service) | **yes** | n/a | `env \| grep -cE '^(ANTHROPIC_\|LOYALTY_IMAP_\|VAPID_)'` → `0` | filled at G0 |
| T10 | The pin anchors exist at HEAD: both mount regexes end in `transfers=\{transfers\} \/>`; the page mount ends in `transfers={transfers} />`; five route counts of 27; `OK H1-H21` once in the test and twice in the script; `toBe(18)` in the contracts test; one `LoyaltyTransferResponseSchema` in the flight contract test; the last entry `'app/api/v1/loyalty/transfers/[id]/route.ts',` of `LOYALTY_ROUTE_FILES`; the two view lists | **yes** | existing | `grep -c 'transfers=\\{transfers\\} \\/>' apps/web/lib/loyaltyBookingUi.test.ts apps/web/lib/loyaltyFlightUi.test.ts; grep -cF 'transfers={transfers} />' apps/web/app/travel/page.tsx; grep -c "toHaveLength(27)" apps/web/app/api/v1/loyalty/loyalty.test.ts apps/web/app/api/v1/loyalty/loyaltyCard.test.ts apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/app/api/v1/loyalty/loyaltyRead.test.ts; grep -c "OK H1-H21" apps/web/lib/loyalty.test.ts apps/web/scripts/gifts-surface-check.mjs; grep -c "toBe(18)" packages/contracts/loyalty.test.ts; grep -c "LoyaltyTransferResponseSchema" apps/web/lib/loyaltyFlightContract.test.ts; grep -cF "'app/api/v1/loyalty/transfers/[id]/route.ts'," apps/web/lib/loyalty.test.ts` → `…:1` for both UI files, `1`, `:1` for each of the five, `…test.ts:1` then `…check.mjs:2`, `1`, `1`, `1` (re-grepped at HEAD while writing this revision: the counts matched) | filled at G0 |
| T11 | The scheduler anchors exist: one line `await runLoyaltyChargeMatchDaily();`, one containing `await runDailyDigest()`, one `await runLoyaltyTransfersDaily();` | **yes** | existing | `for s in 'await runLoyaltyTransfersDaily();' 'await runLoyaltyChargeMatchDaily();' 'await runDailyDigest()'; do grep -cF "$s" apps/web/lib/scheduler.ts; done` → `1`, `1`, `1` | filled at G0 |
| T12 | The carried tests that call `runDailyJob()` are the loyalty ones (`loyaltyBookingRead`, `loyaltyFlightRead`, `loyaltyInbox`, `loyaltyRead`, plus transfer and charge tests as they exist); none is edited by this task, because the new step makes no model call, writes a notice only after a delivered push, and so leaves no row and reaches no network with T9 true | **yes** | adjudicated at G0 | `grep -l 'runDailyJob()' apps/web/app/api/v1/loyalty/*.test.ts` lists them; the orchestrator reads that none sets `VAPID_*` | filled at G0 |
| T13 | The contracts test file has 9 tests at HEAD | **yes** | existing | `(cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 \| tail -6)` → `Tests  9 passed (9)` | filled at G0 |
| T14 | The push helper test pattern exists to copy (`targetsOf`, a generated VAPID key, a stubbed `fetch`) | **yes** | existing | `grep -c 'targetsOf' apps/web/app/api/v1/push/web/route.test.ts` → a number of 1 or more | filled at G0 |
| T15 | A live push service, mailbox, model, browser, Plaid, SMTP | **NO** | n/a. UI is proven by `renderToStaticMarkup`, a stubbed `fetch` and source scans; H22 is syntax-checked by command 16 and run by the orchestrator at G2 only if the environment supports it (pasted into EVIDENCE.md, not a gate) | n/a | n/a |
| T16 | Day of month is read only through `date +%d` in command 4 | **yes** | n/a | `date +%d` → two digits | filled at G0 |

### Prerequisites the implementer creates
- **New unit test files (2), 4 tests:** `apps/web/lib/domain/loyaltyAlerts.test.ts` (`T42g-U1` thresholds and phrases; `T42g-U2` pending notices per recipient), `apps/web/lib/loyaltyAlertsUi.test.ts` (`T42g-U3` contracts; `T42g-U4` UI, card, client and wiring). **New integration test files (2), 7 tests:** `apps/web/app/api/v1/loyalty/loyaltyAlerts.test.ts` (`T42g-I1` to `T42g-I5`) and `apps/web/app/api/v1/loyalty/loyaltyAlertRule.test.ts` (`T42g-I6`, `T42g-I7`). These are the only new test files; none imports from another `*.test.ts`. They copy the helpers they need (the push stub, the users and subscriptions seeding and the generated key from `apps/web/app/api/v1/push/web/route.test.ts`, the route and auth helpers and the held-gift fee seeding from `loyaltyCard.test.ts` T42b-I8). Every test removes every row, spy and environment change it makes, in the order foreign keys require. The unit files read every export through a namespace import and assert it is defined first.
- **Fabricated data convention (fixed so command 14 can count leftovers):** programs `ZQ42G Air` (`airline`), `ZQ42G Hotels` (`hotel`), `ZQ42G Bank Points` (`card_currency`); household members start `ZQ42G`; users seeded by the test (an owner, a second user, a revoked user) have display names starting `ZQ42G`; seeded push endpoints contain `zq42g`.
- New source files (names fixed so tests and pins can name them): `apps/web/lib/domain/loyaltyAlerts.ts` (`crossedLeadDays`, `findingPhrase`, `pendingThresholds`, all pure); `apps/web/lib/loyaltyAlertStore.ts` (`loadLoyaltyExpiry`, `saveInactivityRule`); `apps/web/lib/loyaltyAlerts.ts` (`runLoyaltyAlertsDaily`); `apps/web/lib/loyaltyAlertClient.ts`; `apps/web/components/LoyaltyExpirySection.tsx`; `apps/web/components/LoyaltyFindingsCard.tsx`; `apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts`. Additive edits: `TravelBoard.tsx` and `app/travel/page.tsx` (an `expiry` prop and its loader in the same `Promise.all`, props in exactly the order of the mount in pin 1), `app/dashboard/page.tsx` (the loader call and the card), `scheduler.ts` (one import, one call), `loyaltyStore.ts` (at most the `export` prefix on one declaration), the registry, the surface script and the contracts. Everything else is the implementer's within the decisions.

### Carried pins this task moves (each checked by exact diff in command 10, 12, 15 or 16; none is optional)
1. **Mount regex** — `apps/web/lib/loyaltyBookingUi.test.ts:117` (T42e1-U15) and `apps/web/lib/loyaltyFlightUi.test.ts:165` (T42e1b-U14): the regex gains ` expiry=\{expiry\}` between `transfers=\{transfers\}` and ` \/>`, one line each. `page.tsx` writes `transfers={transfers} expiry={expiry} />` exactly.
2. **Route-table counts** — `toHaveLength(27)` becomes `toHaveLength(28)` (one new route), one line each, in `app/api/v1/loyalty/loyalty.test.ts:506`, `loyaltyCard.test.ts:603`, `loyaltyEarn.test.ts:591`, `loyaltyInbox.test.ts:887`, `loyaltyRead.test.ts:997`. **Not** `loyaltyInbox.test.ts:719` (counts unknown senders), not `giftMask.test.ts:113` and not any other `toHaveLength`.
3. **`LOYALTY_ROUTE_FILES`** (`apps/web/lib/loyalty.test.ts:295` to `:322`, T42a-U8) gains the entry `'app/api/v1/loyalty/programs/[id]/inactivity/route.ts',` on its own line; **`OK H1-H21`** (`:413`) becomes **`OK H1-H22`**. Nothing else in that file changes; the **`membershipView`** line is unchanged because the new route is `no-transaction-data`.
4. **`MEMBERSHIP_VIEW_ROUTES`** (`app/api/v1/loyalty/loyalty.test.ts:510` and `:511`, T42a-C10) is **unchanged**; proved equal to HEAD by fixed-string comparison in command 10.
5. **The `ResponseSchema` name list** — `apps/web/lib/loyaltyFlightContract.test.ts` T42e1b-U12 (the sorted array around `:196` to `:202`): the array gains `LoyaltyInactivityRuleResponseSchema` at its sorted place; re-wrapping the array's lines is allowed; nothing else in the file changes.
6. **The response count** — `packages/contracts/loyalty.test.ts:125`: `toBe(18)` becomes `toBe(19)`.
7. **The registry** — `apps/web/lib/giftSurfaceRegistry.ts`: one new `ROUTES` entry `'app/api/v1/loyalty/programs/[id]/inactivity/route.ts'` with `classes: ['no-transaction-data']`; the `/travel` (`numeric-only`) and `/dashboard` (`text-bearing`) entries are unchanged; comment lines may be added.
8. **The surface script** — `apps/web/scripts/gifts-surface-check.mjs`: a new scenario `H22` (`current = 'H22';`), the header comment's "now `OK H1-H21`" line, and `console.log('OK H1-H22');`. Not run by the gate.
9. **The scheduler** — `apps/web/lib/scheduler.ts`: additive only (one import, one call, comments), the call after `await runLoyaltyChargeMatchDaily();` and before `await runDailyDigest()`. The carried daily-job order tests (`H.order` in `loyaltyInbox.test.ts` at `:388 and 398` expecting sync, sync, inbox, digest; the `loyaltyBookingRead` and `loyaltyFlightRead` order tests; the `loyaltyCharges.test.ts` scheduler index test with `runLoyaltyChargeMatchDaily(` once) are byte-identical and unaffected, because the new step is not mocked, pushes nothing into `H.order` and sits outside the span those tests measure.
10. **The page and board** — `apps/web/app/travel/page.tsx`: removed lines are only the three that name `transfers` (the destructuring, the loader list, the mount); `apps/web/components/TravelBoard.tsx`: at most one removed non-comment line, the props destructuring containing `charges, transfers }: {`; `apps/web/app/dashboard/page.tsx`: at most one removed non-comment line, the `AlertBell` count line containing `receiptAlerts.length > 0 ? 1 : 0)}>`.
11. **Untouched and named so nobody "fixes" them:** the Needs-attention panel and its tests (`LoyaltyInboxReadPanel.tsx`, `loyaltyReadUi.test.ts`, `loyaltyScreenshotUi.test.ts:85` to `:88`, `loyaltyRead.test.ts:828`, the nine-key `inboxRead` lists in `loyaltyBookings.test.ts:382`, `loyaltyFlights.test.ts:413`, `loyaltyRead.test.ts:821`), the `inboxRead` fixtures in the UI tests, every digest file and its tests, `giftSurfaceWiring.test.ts`, `public/sw.js` and the P0.5-33 `DECISION.md`.

### Scenarios (what each new test must make observable)
Each scenario seeds the rows it asserts on. A finding is read only through `loadLoyaltyExpiry()` or the route's answer; a test may insert or delete a notice row raw (to stand in for an earlier day's run) and may read a table by count; the day offsets are `CURRENT_DATE` offsets.

**T42g-U1 (pure rules).** `crossedLeadDays(daysLeft)`: 61 and 45 give none; 31 gives none; 30 gives the 30 threshold; 8 gives the 30 threshold; 7 and 0 give both; a null day count (certificate missing) gives its one threshold. `findingPhrase`: the three exact phrases of D8 with `today`, `in 1 day`, `in 2 days`, `in 30 days`; no phrase contains a digit run longer than the day count, a description, or a name. The functions are pure (no database, no clock).

**T42g-U2 (pending notices per recipient, pure).** `pendingThresholds(findings, notices, recipients)`: with two active recipients and no notices, every crossed threshold is pending for both; a notice recorded for recipient one leaves the same threshold pending for recipient two and none for recipient one; a revoked recipient is never given (the input list excludes it, and a notice for a revoked user changes nothing for the others); a finding with a different due date is a different key (a prior notice does not cover it); an empty findings list gives nothing; the household member never appears in the inputs, so no routing by member is possible.

**T42g-U3 (contracts).** The finding schema accepts one fixture of each kind and refuses: `instrument_expiry` with a null `instrumentId` or `description`; `inactivity` with a null `lastActivityOn`; a dated kind with a null `daysLeft`; `certificate_missing` with a number `daysLeft`; `daysLeft` negative or 61; a bad date; a kind outside the three; an extra key; any key named `memberNumber`, `balance`, `amount`, `reference`, `evidenceKey`, `name`, `displayName` (a recursive key scan over every new schema finds none). The expiry payload accepts `hasMore` true with exactly 50 and false, refuses 51, `hasMore` true with fewer than 50 and two rules for one program. The rule request accepts 1, 120 and null and refuses 0, 121, 1.5, a string, a missing key and an extra key. The new envelope accepts the error branch, refuses `{ success: true }` with no data and has no `memberNumber` key. The constants are 60, 30 and 7, 50, 120; `LOYALTY_FINDING_KINDS` is the three kinds; `LoyaltyErrorCodeSchema` still has exactly its twelve values; the overview, bookings, flights, redemptions, transfers and membership schemas still refuse an `expiry` or `findings` key.

**T42g-U4 (UI, card, client, wiring).** Rendering the board with fabricated payloads: the heading `Expiry watch` appears exactly once; with an empty list the markup shows `Nothing is close to expiring` and the rule form but none of the finding phrases; with findings each phrase of D8 appears for its kind and `Last activity` only for an inactivity finding; a canary description appears only for an instrument finding; `Showing the soonest findings only.` appears exactly once with `hasMore` true and never with false; `No inactivity rule` for a program with no rule and the saved months for one with a rule; `Save rule` and `Clear rule` per program; no `$` before anything; the words `Needs attention` do not appear in the new component's output or file. The card: returns null (empty markup) for an empty list; with findings shows the first finding with program and member names, `And 2 more.` for three findings, an `Open` link to `/travel`. Source scans: each fixed phrase occurs once in `LoyaltyExpirySection.tsx`; none of D8's forbidden strings occurs in it or in the card; `LoyaltyInboxReadPanel.tsx` still has `Needs attention: ` once. The client, called with a stubbed `fetch`, sends only to `/api/v1/loyalty/programs/<id>/inactivity` with a JSON body equal to the request schema, writes the id into the path with no other interpolation, and surfaces a refusal as a fixed result. Wiring scans: `app/dashboard/page.tsx` imports `loadLoyaltyExpiry` and `LoyaltyFindingsCard` and contains no import of `@b8/contracts/findings`; `app/travel/page.tsx` loads `loadLoyaltyExpiry()` in the same `Promise.all`.

**T42g-I1 (instrument expiry and the window).** Seeded instruments: expiring in 0, 1, 30, 60 days are findings with those `daysLeft`; 61 days, yesterday, null expiry, a used instrument (used date set, expiry in 10 days) are not; an instrument of a membership whose balance is zero **is** still a finding (the zero-balance rule applies to inactivity only). The instrument's `kind` makes no difference. Re-dating an expiry changes `dueOn` and `daysLeft`; marking it used removes it. Ordering and the cap: 51 findings give exactly 50 and `hasMore` true, 50 give false; the soonest are kept. The payload parses with its strict schema; `JSON.stringify` of it contains none of the canaries placed in the member number, in a member display name, in balances and in references; two calls return the same bytes. An empty world answers `{ findings: [], hasMore: false, rules: [] }`.

**T42g-I2 (inactivity).** With a rule of N months on a program (set raw or through the route): a membership whose last activity plus N months falls 0, 30 and 60 days ahead is a finding with `lastActivityOn` equal to the seeded activity date; 61 days ahead, already past, no rule, a zero balance, no observation at all and a membership with a null balance are not. **Each anchor rule, one membership per case:** a booked stay with a past `check_out` counts; a booked segment with a past `flight_date` counts; a non-dismissed transfer side of that membership dated in the past counts (typed and from mail alike, out side and in side); two consecutive readings with different balances count at the **earlier** reading's as-of date. **Each exclusion, one membership per case, must produce the earlier anchor or the earliest-reading fallback, never the excluded date:** a cancelled stay, a cancelled segment, a stay with a future `check_out`, a flight with a future date, a dismissed transfer, a repeat-balance reading, an instrument issue or use date, and a reading of another membership of the same program. With no activity the earliest observation's as-of date is the anchor. Two members of one program have independent findings. Changing the rule's months moves `dueOn`.

**T42g-I3 (missing certificate, gift rule).** A linked-card membership whose fee watch is `overdue` yields one `certificate_missing` with a null `daysLeft`; `awaiting`, `received` and `no_fee_seen` yield none; the finding leaves when the certificate is recorded and returns for the next fee. A fee row held by an unrevealed gift (seeded as in T42b-I8) yields none for anyone. The payload carries the expected-by date and no fee date, amount, name or account.

**T42g-I4 (the step: thresholds, routing, per-recipient dedupe, retry).** With a stubbed push service and live subscriptions seeded for three users: the owner O, a second user S and a revoked user R (R's endpoint is seeded live on purpose), and members A (held by O), B (held by S) and C (no user): findings for A, B and C all at 20 days left cause exactly **two** requests, one to O's endpoint and one to S's, none to R's, no request carries a body, and each endpoint is addressed once although three findings exist; **a finding of B reaches O and a finding of A and C reach S** (routing does not follow the member). A finding at 45 days sends nothing and records nothing. A finding at 20 days left records the 30 threshold for O and for S only; the same run repeated sends nothing. A raw notice row for threshold 30 for both users followed by a finding at 7 days left sends one ping to each and records 7 only. A finding first seen at 5 days left crosses both thresholds: one ping each, both recorded for each. Re-dating the instrument, changing the rule or recording new activity re-arms (a new ping). A `certificate_missing` pings once per expected-by date per recipient. **Per-recipient delivery gating:** with O reachable and S having no subscription, O is pinged and recorded, S gets nothing and **nothing is recorded for S**; adding a subscription for S and re-running pings S only, once, and does not ping O again. A refused push from the stub, and a missing VAPID key, send nothing and record **nothing** for the affected recipient. A revoked user gets no ping and no notice row even when it has a live subscription; revoking S after a notice leaves S's earlier rows and sends S nothing further. Two simultaneous `runLoyaltyAlertsDaily()` calls end with exactly one ping per recipient. Notice rows past their due date plus 30 days are removed and a younger one is kept. With no findings no request is made.

**T42g-I5 (no other writes, no ledger, the hook, privacy, the digest untouched).** On a world with `accounts`, `transactions`, observations, instruments, memberships, stays, segments, redemptions, transfers, read tables, `users`, `household_members`, `web_push_subscriptions` seeded as canaries, a step run, a rule save and a rule clear change no row of any table except `loyalty_inactivity_rules`, `loyalty_alert_notices` and the subscriptions' own send bookkeeping (whole-row comparison before and after). No log call during both integration files (spy on the project logger and on `console`) receives a program, member, number, date, description, key or id; a fixed message may carry a count or an error code only. `runLoyaltyAlertsDaily()` resolves with `undefined` when the database is made to fail, when the stubbed push service throws, and when the lock is held (then it sends and writes nothing). A source scan asserts `scheduler.ts` calls it once, after `await runLoyaltyChargeMatchDaily();` and before `await runDailyDigest()`. The real `runDailyJob()` with the digest mocked as in the carried tests resolves, the digest ran, and the order recorded is unchanged. **Digest untouched:** `loadDigest(now)` called with one fixed instant over a world that has findings deep-equals the same call over a world whose loyalty tables are empty, and the result has no key containing `loyalty`; no mail transport is created by the step.

**T42g-I6 (the rule route).** No credential 401; a read-scope token 403; the first statement of the handler resolves the caller (T42a-U8's source check). Setting 24 answers 200 with the rule and `loadLoyaltyExpiry().rules` agrees; setting again replaces; `{ months: null }` clears and the program leaves `rules`; clearing an absent rule is 200. Refusals, each 400 `INVALID_INPUT` with a fixed sentence and state unchanged, **each body byte-identical within its class and containing no id, months or name**: 0, 121, 1.5, a string, an extra key, a missing key, a body that is not JSON, a bad id. An unknown program id (`2 ** 30`) is 404. The answer parses with `LoyaltyInactivityRuleResponseSchema` and contains no canary. Two simultaneous sets for one program end with one stored rule and two 200s.

**T42g-I7 (rules move findings and notices).** Typing a rule makes an eligible membership a finding at once; clearing it removes the finding; a rule change that moves the due date re-arms the notices (a second ping to each active user) while re-saving the same months does not; deleting a program's rule leaves its notice rows to expire and sends nothing further; a program with a rule but one member under the window and one over has exactly one finding.

## Acceptance commands
All run from the repo root under `bash` (macOS `/bin/bash` 3.2). `U=postgresql://localhost/b8_p42a_throwaway`. No command uses a leading `!` as a guard and none uses `set -e`. Every command that runs tests first unsets `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL` and `ANTHROPIC_PROFILE`; T9 guarantees the other variables are unset. Run order: 1, 2, 7 to 12 and 15 to 18, then 3 and 4, then 5 and 6, then 14, then 13 (it moves the throwaway DB's migration state down and back up; 14 must run before it so no test rows are present), then 14 again.

| # | Command | Expected | Would break if |
|---|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` | a loader, route, client, section, card, scheduler call or contract type disagrees |
| 2 | `O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"` | `exit=0`, 0 errors and at most 5 warnings | a new lint error or warning |
| 3 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 \| tail -8` | `Test Files  135 passed (135)` and `Tests  1505 passed (1505)` | any carried unit test fails (the two mount regexes, `LOYALTY_ROUTE_FILES` and the registry in T42a-U8, W4, the response-name list and count, the digest tests, the sw.js push-handler check, once-counts) or a new unit test is missing |
| 4 | the fenced block **#4** below | `0 470 0` on any day but the 1st of a month; `0 470 1` on the 1st (the `dom=` line says which) | an integration test other than the known `yearEndMoves` one fails (including the route-count tests, T42a-C10, the daily-job tests and the gift digest scenarios, if the new step pushes into `H.order`, rejects, or reaches the network), or a new test is absent or extra |
| 5 | `U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyAlerts.test.ts 2>&1 \| tail -6); grep -cE "it\('T42g-I[1-5]:" apps/web/app/api/v1/loyalty/loyaltyAlerts.test.ts` | `Tests  5 passed (5)` then `5` | a stub or no-op: I1 to I5 seed boundary instruments, every anchor and exclusion, a gift-held fee, every routing, threshold and per-recipient case, the unchanged other tables and the unchanged digest read (mutations M1 to M14) |
| 6 | `U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyAlertRule.test.ts 2>&1 \| tail -6); grep -cE "it\('T42g-I[67]:" apps/web/app/api/v1/loyalty/loyaltyAlertRule.test.ts` | `Tests  2 passed (2)` then `2` | a stub or no-op: I6 and I7 call the real handler, assert byte-identical refusals, auth and re-arming (mutations M15 to M17) |
| 7 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/domain/loyaltyAlerts.test.ts 2>&1 \| tail -6); grep -cE "it\('T42g-U[12]:" apps/web/lib/domain/loyaltyAlerts.test.ts` | `Tests  2 passed (2)` then `2` | a threshold, phrase or pending-notice rule is wrong |
| 8 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyAlertsUi.test.ts 2>&1 \| tail -6); grep -cE "it\('T42g-U[34]:" apps/web/lib/loyaltyAlertsUi.test.ts` | `Tests  2 passed (2)` then `2` | the schemas, section, card, client, wiring or once-counts are wrong |
| 9 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 \| tail -6)` | `Tests  9 passed (9)` | the pinned response count was not moved with the one new response schema, or a new schema carries a forbidden key |
| 10 | the fenced block **#10** below | the lines printed there, exactly | a pinned test or page is edited beyond its allowlist, or a pin was left stale |
| 11 | the fenced block **#11** below | `OK scope`, `OK one migration`, `OK no figures`, `OK no clock calls`, `OK no ledger`, `OK no other writes`, `OK no model or fetch outside place`, `OK no data in logs`, `OK no digest in new code`, `OK section source`, `OK card source`, `OK client source` | a file outside the allowed list is touched, a second migration appears, a figure, clock, float call or `console.` is added, the ledger is named, a table outside the two is written, a model or `fetch` is reached outside its place, a log line names data, new code mentions the digest, or the section, card or client break their source rules |
| 12 | the fenced block **#12** below | `OK contracts additive`, `OK carried files byte-identical`, `exit=0`, `OK store export only`, `existing-migrations-exit=0` | an existing store, reader, section, route, panel, digest file, push file, service worker, the P0.5-33 decision or a migration was edited |
| 13 | the fenced block **#13** below | nine lines, in order: `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `OK other tables untouched` | the migration is absent, has no working `down`, alters or drops any existing table or column, or its `down` removes a table that is not its own |
| 14 | `psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42G%')\|\|','\|\|(select count(*) from household_members where display_name like 'ZQ42G%')\|\|','\|\|(select count(*) from users where display_name like 'ZQ42G%')\|\|','\|\|(select count(*) from loyalty_inactivity_rules)\|\|','\|\|(select count(*) from loyalty_alert_notices)\|\|','\|\|(select count(*) from web_push_subscriptions where endpoint like '%zq42g%')"` after commands 4 to 6 | `0,0,0,0,0,0` | a new or carried test leaves a row behind, or leaks into another test |
| 15 | the fenced block **#15** below | `OK scheduler order`, `OK scheduler additive` | the step is missing, runs before the charge pass or after the digest, or the scheduler was edited beyond one import and one call |
| 16 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"; grep -c "current = 'H22';" apps/web/scripts/gifts-surface-check.mjs; grep -c "current = 'H21';" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H22');" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H21');" apps/web/scripts/gifts-surface-check.mjs` | `exit=0`, then `1`, `1`, `1`, `0` | the script has a syntax error, H22 is missing, H21 was removed, or the final `OK` line was not moved |
| 17 | the fenced block **#17** below | `OK push unchanged` | the push path, its decision, the service worker text or its wiring test changed, the step reaches the network without `sendWebPush`, or it routes by owner or household member |
| 18 | the fenced block **#18** below | `OK one derivation`, `OK needs attention panel untouched` | a second copy of the fee-watch rules exists, or the Needs-attention panel, its phrase or its owner file changed |

**#4 (the whole integration suite, accounting for the known failing file by name).**
```
U=postgresql://localhost/b8_p42a_throwaway
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE
O="$(mktemp)"
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const all=r.testResults.flatMap(f=>f.assertionResults.map(a=>({f:f.name,s:a.status})));const inY=x=>x.f.endsWith("/budget/yearEndMoves.test.ts");console.log(all.filter(x=>x.s==="failed"&&!inY(x)).length+" "+all.length+" "+all.filter(x=>x.s==="failed"&&inY(x)).length)' "$O"
echo "dom=$(date +%d)"
```
The first number is failures outside `yearEndMoves.test.ts` and must be `0`; the second is the total and must be `470`; the third is failures inside it: `1` when `dom=01` and `0` otherwise. Any other triple is a failure of this command.

**#10 (the carried pin edits, by exact diff).**
```
f=apps/web/lib/loyalty.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_h21=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'OK H1-H21' || true) added_h22=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'OK H1-H22' || true) added_route=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF "'app/api/v1/loyalty/programs/[id]/inactivity/route.ts'," || true)"
f=packages/contracts/loyalty.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_18=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'toBe(18)' || true) added_19=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'toBe(19)' || true)"
f=apps/web/lib/giftSurfaceRegistry.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
NC="$(printf '%s\n' "$D" | grep -vE '^[-+][[:space:]]*//' || true)"
echo "$f changed_noncomment=$(printf '%s\n' "$NC" | grep -c . || true) removed=$(printf '%s\n' "$NC" | grep -cE '^-' || true) added_route=$(printf '%s\n' "$NC" | grep -E '^\+' | grep -cF "'app/api/v1/loyalty/programs/[id]/inactivity/route.ts'" || true) added_class=$(printf '%s\n' "$NC" | grep -E '^\+' | grep -cF 'no-transaction-data' || true) added_numeric=$(printf '%s\n' "$NC" | grep -E '^\+' | grep -cF 'numeric-only' || true)"
f=apps/web/lib/loyaltyFlightContract.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
echo "$f removed_outside=$(printf '%s\n' "$D" | grep -E '^-' | grep -vcE "^-[[:space:]]*('Loyalty[A-Za-z]+ResponseSchema',[[:space:]]*)+$" || true) added_names=$(printf '%s\n' "$D" | grep -E '^\+' | grep -oE "LoyaltyInactivityRuleResponseSchema" | sort -u | grep -c . || true) removed_names=$(printf '%s\n' "$D" | grep -E '^-' | grep -oE "Loyalty[A-Za-z]+ResponseSchema" | sort -u | grep -c . || true) readded_names=$(printf '%s\n' "$D" | grep -E '^\+' | grep -oE "Loyalty[A-Za-z]+ResponseSchema" | sort -u | grep -c . || true)"
for f in apps/web/lib/loyaltyBookingUi.test.ts apps/web/lib/loyaltyFlightUi.test.ts; do
  D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
  echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_board=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'transfers=\{transfers\} \/>' || true) added_board=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'transfers=\{transfers\} expiry=\{expiry\} \/>' || true)"
done
for f in apps/web/app/api/v1/loyalty/loyalty.test.ts apps/web/app/api/v1/loyalty/loyaltyCard.test.ts apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/app/api/v1/loyalty/loyaltyRead.test.ts; do
  D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
  echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_27=$(printf '%s\n' "$D" | grep -E '^-' | grep -cE '[.]toHaveLength[(]27[)]' || true) added_28=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cE '[.]toHaveLength[(]28[)]' || true)"
done
if [ "$(grep -cF 'transfers={transfers} expiry={expiry} />' apps/web/app/travel/page.tsx)" = 1 ]; then echo "OK page mount"; else echo "FAIL page mount"; fi
f=apps/web/app/travel/page.tsx
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*(//|[*]|/[*])' || true)"
RM="$(printf '%s\n' "$D" | grep -cE '^-' || true)"; RMT="$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'transfers' || true)"
if [ "$RM" = "$RMT" ] && [ "$RM" -le 3 ]; then echo "$f OK removed only transfers lines"; else echo "$f FAIL removed=$RM with_transfers=$RMT"; fi
f=apps/web/components/TravelBoard.tsx
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*(//|[*]|/[*]|[{]/[*])' || true)"
RM="$(printf '%s\n' "$D" | grep -cE '^-' || true)"; RMT="$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'charges, transfers }: {' || true)"
if [ "$RM" = "$RMT" ] && [ "$RM" -le 1 ]; then echo "$f OK props line only"; else echo "$f FAIL removed=$RM props=$RMT"; fi
f=apps/web/app/dashboard/page.tsx
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*(//|[*]|/[*]|[{]/[*])' || true)"
RM="$(printf '%s\n' "$D" | grep -cE '^-' || true)"; RMT="$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'receiptAlerts.length > 0 ? 1 : 0)}>' || true)"; AD="$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'LoyaltyFindingsCard' || true)"
if [ "$RM" = "$RMT" ] && [ "$RM" -le 1 ] && [ "$AD" -ge 1 ]; then echo "$f OK bell line only"; else echo "$f FAIL removed=$RM bell=$RMT card_added=$AD"; fi
for pair in "apps/web/lib/loyalty.test.ts:const membershipView = " "apps/web/app/api/v1/loyalty/loyalty.test.ts:const MEMBERSHIP_VIEW_ROUTES = " "apps/web/app/api/v1/loyalty/loyalty.test.ts:'app/api/v1/loyalty/memberships/[id]/screenshot/confirm/route.ts', 'app/api/v1/loyalty/stays/[id]/charge/route.ts'];"; do
  f="${pair%%:*}"; k="${pair#*:}"
  OLDL="$(git show "HEAD:$f" | grep -F "$k" || true)"
  NEWL="$(grep -F "$k" "$f" || true)"
  if [ -n "$OLDL" ] && [ "$NEWL" = "$OLDL" ]; then echo "$f OK view list unchanged"; else echo "$f FAIL view list"; fi
done
BAD=""
for f in apps/web/lib/loyaltyReadUi.test.ts apps/web/lib/loyaltyScreenshotUi.test.ts apps/web/lib/loyaltyTransferUi.test.ts apps/web/lib/loyaltyChargeUi.test.ts apps/web/lib/loyaltyRedemptionUi.test.ts apps/web/lib/loyaltyNits.test.ts apps/web/lib/loyaltyHoldGuardUi.test.ts apps/web/lib/giftSurfaceWiring.test.ts apps/web/lib/findingsWiring.test.ts apps/web/app/api/v1/loyalty/loyaltyBookingRead.test.ts apps/web/app/api/v1/loyalty/loyaltyFlightRead.test.ts apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts apps/web/app/api/v1/loyalty/loyaltyTransfers.test.ts apps/web/app/api/v1/loyalty/loyaltyTransferRoutes.test.ts apps/web/app/api/v1/loyalty/loyaltyBookings.test.ts apps/web/app/api/v1/loyalty/loyaltyFlights.test.ts apps/web/app/api/v1/loyalty/loyaltyScreenshot.test.ts; do
  if ! git diff --quiet HEAD -- "$f"; then BAD="$BAD $f"; fi
done
if [ -z "$BAD" ]; then echo "OK unchanged pins"; else echo "FAIL edited pins:$BAD"; fi
A=0
for f in apps/web/app/api/v1/loyalty/loyalty.test.ts apps/web/app/api/v1/loyalty/loyaltyCard.test.ts apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/app/api/v1/loyalty/loyaltyRead.test.ts; do
  if [ "$(grep -c 'toHaveLength(28)' "$f")" != 1 ]; then A=$((A+1)); fi
done
if [ "$(grep -c 'OK H1-H22' apps/web/lib/loyalty.test.ts)" != 1 ]; then A=$((A+1)); fi
if [ "$(grep -c 'toBe(19)' packages/contracts/loyalty.test.ts)" != 1 ]; then A=$((A+1)); fi
if [ "$(grep -c 'LoyaltyInactivityRuleResponseSchema' apps/web/lib/loyaltyFlightContract.test.ts)" != 1 ]; then A=$((A+1)); fi
if [ "$(grep -cF "'app/api/v1/loyalty/programs/[id]/inactivity/route.ts'," apps/web/lib/loyalty.test.ts)" != 1 ]; then A=$((A+1)); fi
if [ "$(grep -cF "'app/api/v1/loyalty/transfers/[id]/route.ts'," apps/web/lib/loyalty.test.ts)" != 1 ]; then A=$((A+1)); fi
if [ "$A" = 0 ]; then echo "OK anchors"; else echo "FAIL anchors: $A"; fi
```
Expected output, exactly (`<R>` is the number of distinct names on removed lines of the flight-contract file; `readded_names` must be `<R>` plus one, which proves no existing name was dropped):
```
apps/web/lib/loyalty.test.ts changed=3 removed_h21=1 added_h22=1 added_route=1
packages/contracts/loyalty.test.ts changed=2 removed_18=1 added_19=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 removed=0 added_route=1 added_class=1 added_numeric=0
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=<R> readded_names=<R+1>
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_27=1 added_28=1
OK page mount
apps/web/app/travel/page.tsx OK removed only transfers lines
apps/web/components/TravelBoard.tsx OK props line only
apps/web/app/dashboard/page.tsx OK bell line only
apps/web/lib/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
OK unchanged pins
OK anchors
```
(The three "view list" lines prove `membershipView` and both lines of `MEMBERSHIP_VIEW_ROUTES` equal HEAD's by fixed-string lookup with no regex and no `[id]` interpretation. The registry line proves one entry added, none removed, `no-transaction-data`, not `numeric-only`. `LOYALTY_ROUTE_FILES` is proved by the one added entry in `changed=3`. There is no digest pin: the digest files are in command 12's byte-identical list.)

**#11 (scope, one migration, figures, clock, ledger, writes, model and fetch, logs, digest, section, card and client source).**
```
T="$(mktemp)"
git status --short --untracked-files=all | grep -v ' plan/' | cut -c4- > "$T"
BAD=""
while read -r p; do
  case "$p" in
    apps/web/lib/loyaltyAlert*.ts|apps/web/lib/domain/loyaltyAlert*.ts) ;;
    apps/web/app/api/v1/loyalty/loyaltyAlert*.test.ts) ;;
    'apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts') ;;
    apps/web/components/LoyaltyExpirySection.tsx|apps/web/components/LoyaltyFindingsCard.tsx|apps/web/components/TravelBoard.tsx|apps/web/app/travel/page.tsx|apps/web/app/dashboard/page.tsx) ;;
    apps/web/lib/scheduler.ts|apps/web/lib/loyaltyStore.ts|apps/web/lib/giftSurfaceRegistry.ts|apps/web/scripts/gifts-surface-check.mjs) ;;
    apps/web/lib/loyalty.test.ts|apps/web/lib/loyaltyFlightContract.test.ts|apps/web/lib/loyaltyBookingUi.test.ts|apps/web/lib/loyaltyFlightUi.test.ts) ;;
    apps/web/app/api/v1/loyalty/loyalty.test.ts|apps/web/app/api/v1/loyalty/loyaltyCard.test.ts|apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts|apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts|apps/web/app/api/v1/loyalty/loyaltyRead.test.ts) ;;
    packages/contracts/loyalty.ts|packages/contracts/loyalty.test.ts|db/schema.sql|migrations/*_loyalty_alerts.sql) ;;
    *) BAD="$BAD $p" ;;
  esac
done < "$T"
if [ -z "$BAD" ]; then echo "OK scope"; else echo "FAIL scope:$BAD"; fi
M="$(git status --short --untracked-files=all -- migrations | wc -l | tr -d ' ')"
if [ "$M" = 1 ]; then echo "OK one migration"; else echo "FAIL migrations changed or added: $M"; fi
NEWSRC=""
for f in apps/web/lib/loyaltyAlert*.ts apps/web/lib/domain/loyaltyAlert*.ts apps/web/components/LoyaltyExpirySection.tsx apps/web/components/LoyaltyFindingsCard.tsx 'apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts'; do
  if [ -f "$f" ]; then case "$f" in *.test.ts) ;; *) NEWSRC="$NEWSRC $f" ;; esac; fi
done
FIG='[0-9]{1,3}(,[0-9]{3})+|[0-9]{6,}|[$][0-9]+[.][0-9]|[$][0-9]{4,}|[0-9]{3,}[.][0-9]{2}'
A="$(mktemp)"
{ git diff -U0 HEAD -- apps packages migrations db | grep -E '^[+][^+]'; for f in $NEWSRC apps/web/app/api/v1/loyalty/loyaltyAlerts.test.ts apps/web/app/api/v1/loyalty/loyaltyAlertRule.test.ts apps/web/lib/domain/loyaltyAlerts.test.ts apps/web/lib/loyaltyAlertsUi.test.ts; do cat "$f"; done; for f in migrations/*_loyalty_alerts.sql; do cat "$f"; done; } 2>/dev/null | sed -E 's/[0-9a-f]{64}//g' > "$A"
F="$(grep -cE "$FIG" "$A" || true)"
if [ "$F" = 0 ]; then echo "OK no figures"; else echo "FAIL figures: $F"; fi
SRC="$(mktemp)"
git diff -U0 HEAD -- apps/web/lib apps/web/components apps/web/app packages ':(exclude,glob)**/*.test.ts' | grep -E '^[+][^+]' > "$SRC"
for f in $NEWSRC; do cat "$f" >> "$SRC"; done
CLK='new Date[(]|Date[.]now[(]|toISOString|getTime[(]|parseFloat|parseInt|toFixed|Math[.]round|toLocaleString|Intl[.]|console[.]'
C="$(grep -cE "$CLK" "$SRC" || true)"
if [ "$C" = 0 ]; then echo "OK no clock calls"; else echo "FAIL clock calls: $C"; fi
NC="$(mktemp)"
for f in $NEWSRC; do cat "$f"; done | grep -vE '^[[:space:]]*(//|[*]|/[*])' > "$NC"
L="$(grep -cE '\b(transactions|accounts|account_valuations)\b|visibleTransactions|giftStore|giftReadPath|giftMaskedSql|giftHeldSql|giftLinkedSql|exclude_from_budget|landscape' "$NC" || true)"
if [ "$L" = 0 ]; then echo "OK no ledger"; else echo "FAIL ledger named: $L"; fi
W="$(grep -cE '(UPDATE|INSERT[[:space:]]+INTO|DELETE[[:space:]]+FROM)[[:space:]]+(loyalty_(observations|instruments|stays|segments|redemptions|memberships|programs|program_aliases|sender_domains|earn_rules|elite_targets|stay_charges|stay_charge_rejections|transfers|inbox_[a-z_]+)|household_members|users|accounts|transactions|account_valuations|alert_sends|web_push_subscriptions)' "$NC" || true)"
if [ "$W" = 0 ]; then echo "OK no other writes"; else echo "FAIL writes to other tables: $W"; fi
NF=""
for f in $NEWSRC; do case "$f" in *Client.ts) ;; *) NF="$NF $f" ;; esac; done
MD="$( { for f in $NF; do cat "$f"; done; } | grep -vE '^[[:space:]]*(//|[*]|/[*])' | grep -cE 'Anthropic|@anthropic-ai|fetch[(]' || true)"
if [ "$MD" = 0 ]; then echo "OK no model or fetch outside place"; else echo "FAIL model or fetch outside place: $MD"; fi
LG="$(grep -E 'log[.](info|warn|error|debug)' "$NC" | grep -cE '[$][{]|property|program|suffix|amount|date|reference|member|name|code:|key|id' || true)"
if [ "$LG" = 0 ]; then echo "OK no data in logs"; else echo "FAIL data in logs: $LG"; fi
DG="$(grep -ciE 'digest|nodemailer|createTransport' "$NC" || true)"
if [ "$DG" = 0 ]; then echo "OK no digest in new code"; else echo "FAIL digest named in new code: $DG"; fi
SEC=apps/web/components/LoyaltyExpirySection.tsx
if [ -f "$SEC" ]; then
  P="$(grep -cE 'member_number|process[.]env|innerHTML|[.]length[}]|Needs attention|Not mine|Ignore|fetch|balance|toFixed|toLocale|Intl|(total|count|miles|credits)[[:space:]]*[:=]' "$SEC" || true)"
  H="$(grep -cF 'Expiry watch' "$SEC" || true)"
  O="$(grep -rlF 'Expiry watch' apps/web/components | grep -vcF 'LoyaltyExpirySection.tsx' || true)"
  if [ "$P" = 0 ] && [ "$H" -ge 1 ] && [ "$O" = 0 ]; then echo "OK section source"; else echo "FAIL section: forbidden=$P heading_lines=$H elsewhere=$O"; fi
else echo "FAIL section source: file missing"; fi
CD=apps/web/components/LoyaltyFindingsCard.tsx
if [ -f "$CD" ]; then
  P="$(grep -cE 'member_number|process[.]env|innerHTML|fetch|Needs attention|balance' "$CD" || true)"
  if [ "$P" = 0 ]; then echo "OK card source"; else echo "FAIL card: forbidden=$P"; fi
else echo "FAIL card source: file missing"; fi
CL=apps/web/lib/loyaltyAlertClient.ts
if [ -f "$CL" ]; then
  Q="$(grep -c 'inactivity' "$CL" || true)"
  X="$(grep -E '/api/' "$CL" | grep -vcF 'api/v1/loyalty/programs/' || true)"
  Y="$(grep -cE 'member_number|process[.]env|innerHTML|console[.]' "$CL" || true)"
  if [ "$Q" -ge 1 ] && [ "$X" = 0 ] && [ "$Y" = 0 ]; then echo "OK client source"; else echo "FAIL client: routes=$Q other_paths=$X forbidden=$Y"; fi
else echo "FAIL client source: file missing"; fi
```
Notes: the log scan is deliberately loose; the orchestrator reads each flagged line and clears one that is a fixed message, and a log line with an interpolated variable is a defect. The ledger scan reads non-comment lines of the new files only. The figure scan strips 64-hex keys first. Non-test files are separated from test files **by path**. The one `case` pattern that contains `[id]` is single-quoted so the brackets are literal. `fetch(` is allowed in the client file only. The digest scan reads non-comment lines of the new non-test files; a comment may say the digest is untouched.

**#12 (contracts additive, byte-identical files including every digest file, the one allowed store edit).**
```
CR="$(git diff -U0 HEAD -- packages/contracts/loyalty.ts db/schema.sql | grep -cE '^-[^-]' || true)"
CA="$(git diff -U0 HEAD -- packages/contracts/loyalty.ts | grep -E '^[+][^+]' | grep -cF 'LoyaltyInactivityRuleResponseSchema' || true)"
if [ "$CR" = 0 ] && [ "$CA" -ge 1 ]; then echo "OK contracts additive"; else echo "FAIL contracts: removed=$CR added_schema=$CA"; fi
git diff --quiet HEAD -- apps/web/lib/domain/digest.ts apps/web/lib/domain/digest.test.ts apps/web/lib/digestRead.ts apps/web/lib/dailyDigest.ts apps/web/lib/domain/digestWindow.ts apps/web/lib/digestImage.ts apps/web/lib/mailConfig.ts plan/tasks/P0.5-33-delivery-channel/DECISION.md apps/web/lib/loyaltyReader.ts apps/web/lib/loyaltyBookingStore.ts apps/web/lib/loyaltyFlightStore.ts apps/web/lib/loyaltyRedemptionStore.ts apps/web/lib/loyaltyChargeStore.ts apps/web/lib/loyaltyChargeMatch.ts apps/web/lib/loyaltyTransferStore.ts apps/web/lib/loyaltyTransferRead.ts apps/web/lib/loyaltyTransferClient.ts apps/web/lib/loyaltyInboxRead.ts apps/web/lib/loyaltyBookingRead.ts apps/web/lib/loyaltyFlightRead.ts apps/web/lib/loyaltyInbox.ts apps/web/lib/loyaltyInboxSource.ts apps/web/lib/domain/loyaltyBooking.ts apps/web/lib/domain/loyaltyFlight.ts apps/web/lib/domain/loyaltyRead.ts apps/web/lib/domain/loyaltyInbox.ts apps/web/lib/domain/loyaltyTransfer.ts apps/web/lib/domain/loyaltyRedemptionPrice.ts apps/web/lib/domain/loyaltyChargeMatch.ts apps/web/lib/domain/valuationStaleness.ts apps/web/lib/domain/findings.ts apps/web/lib/domain/findingsDigest.ts apps/web/lib/webPush.ts apps/web/lib/overdraftWatch.ts apps/web/lib/domain/pushPing.ts apps/web/lib/domain/vapid.ts apps/web/public/sw.js apps/web/lib/giftReadPath.ts apps/web/lib/domain/giftMask.ts apps/web/lib/giftStore.ts apps/web/components/LoyaltyInboxReadPanel.tsx apps/web/components/LoyaltyReadQueueItem.tsx apps/web/components/LoyaltyStaysSection.tsx apps/web/components/LoyaltyFlightsSection.tsx apps/web/components/LoyaltyRedemptionsSection.tsx apps/web/components/LoyaltyEliteSection.tsx apps/web/components/LoyaltyChargesSection.tsx apps/web/components/LoyaltyTransfersSection.tsx apps/web/components/ValuationStalenessCard.tsx apps/web/components/AlertBell.tsx ':(glob)apps/web/app/api/v1/loyalty/**/route.ts' package.json apps/web/package.json package-lock.json eslint.config.mjs apps/web/vitest.config.mts apps/web/vitest.integration.config.mts
rc=$?
if [ "$rc" = 0 ]; then echo "OK carried files byte-identical"; else echo "FAIL carried files edited"; fi
echo "exit=$rc"
f=apps/web/lib/loyaltyStore.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
RM="$(printf '%s\n' "$D" | grep -cE '^-' || true)"; AD="$(printf '%s\n' "$D" | grep -cE '^\+' || true)"
if [ "$RM" = 0 ] && [ "$AD" = 0 ]; then echo "OK store export only"
elif [ "$RM" = 1 ] && [ "$AD" = 1 ]; then
  RL="$(printf '%s\n' "$D" | grep -E '^-' | head -1)"; AL="$(printf '%s\n' "$D" | grep -E '^\+' | head -1)"
  if [ "${AL#+}" = "export ${RL#-}" ]; then echo "OK store export only"; else echo "FAIL store edit beyond export"; fi
else echo "FAIL store edit beyond export"; fi
git diff --quiet HEAD -- migrations
echo "existing-migrations-exit=$?"
```
Expected, one per line: `OK contracts additive`, `OK carried files byte-identical`, `exit=0`, `OK store export only`, `existing-migrations-exit=0`. The two files listed under the digest (`digest.ts`, `digestRead.ts`, `digest.test.ts`, `dailyDigest.ts`, `digestWindow.ts`, `digestImage.ts`, `mailConfig.ts`) and `DECISION.md` are the proof of owner decision 1: any edit to them fails this command. The new route file is untracked and absent from the `:(glob)…/**/route.ts` diff, which covers every existing route. `git diff --quiet` on a path that does not exist at HEAD would error; every path listed exists at HEAD (the orchestrator confirms at G0).

**#13 (migration down, up, and every other table's columns untouched; run on the throwaway DB after the implementation's migration is applied).**
```
U=postgresql://localhost/b8_p42a_throwaway
has() { psql "$U" -Atc "select to_regclass('public.$1') is not null"; }
H() { psql "$U" -Atc "select md5(string_agg(table_name||'.'||column_name||':'||data_type||':'||is_nullable, ',' order by table_name, ordinal_position)) from information_schema.columns where table_schema='public' and table_name not in ('loyalty_inactivity_rules','loyalty_alert_notices')"; }
H1="$(H)"
has loyalty_inactivity_rules
has loyalty_alert_notices
(DATABASE_URL=$U npm run migrate:down > /dev/null 2>&1; echo "down=$?")
has loyalty_inactivity_rules
has loyalty_alert_notices
H2="$(H)"
(DATABASE_URL=$U npm run migrate:up > /dev/null 2>&1; echo "up=$?")
has loyalty_inactivity_rules
has loyalty_alert_notices
H3="$(H)"
if [ -n "$H1" ] && [ "$H1" = "$H2" ] && [ "$H2" = "$H3" ]; then echo "OK other tables untouched"; else echo "FAIL other tables changed: $H1 $H2 $H3"; fi
```
Expected, nine lines in order: `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `OK other tables untouched`.

**#15 (the scheduler hook: order, and additive only).**
```
S=apps/web/lib/scheduler.ts
A="$(grep -n 'await runLoyaltyTransfersDaily();' "$S" | head -1 | cut -d: -f1)"
B="$(grep -n 'await runLoyaltyChargeMatchDaily();' "$S" | head -1 | cut -d: -f1)"
C="$(grep -n 'await runLoyaltyAlertsDaily();' "$S" | head -1 | cut -d: -f1)"
D="$(grep -n 'await runDailyDigest()' "$S" | head -1 | cut -d: -f1)"
if [ -n "$A" ] && [ -n "$B" ] && [ -n "$C" ] && [ -n "$D" ] && [ "$A" -lt "$B" ] && [ "$B" -lt "$C" ] && [ "$C" -lt "$D" ] && [ "$(grep -c 'runLoyaltyAlertsDaily' "$S")" -ge 2 ] && [ "$(grep -c 'await runLoyaltyAlertsDaily();' "$S")" = 1 ]; then echo "OK scheduler order"; else echo "FAIL scheduler order: transfers=$A charges=$B alerts=$C digest=$D"; fi
DF="$(git diff -U0 HEAD -- "$S" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
R="$(printf '%s\n' "$DF" | grep -cE '^-' || true)"
AD="$(printf '%s\n' "$DF" | grep -cE '^\+' || true)"
AI="$(printf '%s\n' "$DF" | grep -E '^\+' | grep -cF 'runLoyaltyAlertsDaily' || true)"
if [ "$R" = 0 ] && [ "$AD" = 2 ] && [ "$AI" = 2 ]; then echo "OK scheduler additive"; else echo "FAIL scheduler diff: removed=$R added=$AD with_name=$AI"; fi
```
Expected: `OK scheduler order`, `OK scheduler additive`.

**#17 (the push path is unchanged, the step reaches the network only through it, and routing ignores owner and member).**
```
git diff --quiet HEAD -- apps/web/public/sw.js apps/web/lib/webPush.ts apps/web/lib/domain/pushPing.ts apps/web/lib/domain/vapid.ts plan/tasks/P3-25-push-ping
RC=$?
SW="$(grep -cF 'Something needs you. Open to see.' apps/web/public/sw.js || true)"
UP="$(grep -c "sendWebPush" apps/web/lib/loyaltyAlerts.ts || true)"
NE="$(grep -cE 'fetch[(]|web_push_subscriptions|createTransport|nodemailer' apps/web/lib/loyaltyAlerts.ts apps/web/lib/loyaltyAlertStore.ts apps/web/lib/domain/loyaltyAlerts.ts | grep -v ':0$' | wc -l | tr -d ' ')"
RT="$(grep -vE '^[[:space:]]*(//|[*]|/[*])' apps/web/lib/loyaltyAlerts.ts apps/web/lib/domain/loyaltyAlerts.ts | grep -cE 'is_owner|household_members' || true)"
RV="$(grep -vE '^[[:space:]]*(//|[*]|/[*])' apps/web/lib/loyaltyAlerts.ts apps/web/lib/loyaltyAlertStore.ts | grep -cE 'revoked_at' || true)"
if [ "$RC" = 0 ] && [ "$SW" = 1 ] && [ "$UP" -ge 1 ] && [ "$NE" = 0 ] && [ "$RT" = 0 ] && [ "$RV" -ge 1 ]; then echo "OK push unchanged"; else echo "FAIL push: diff=$RC text=$SW sendWebPush=$UP network_files=$NE owner_or_member_routing=$RT revoked_filter=$RV"; fi
```
Expected: `OK push unchanged`. (`RV` proves the recipient query filters on revocation in the step or its store; the behaviour is proved by I4.)

**#18 (one derivation of the fee watch, the Needs-attention panel untouched).**
```
P='annual \(membership \)\?fee'
OLDL="$(git grep -lE "$P" HEAD -- apps/web/lib apps/web/components apps/web/app ':(exclude,glob)**/*.test.ts' | sed 's/^HEAD://' | sort)"
NEWL="$(grep -rlE "$P" apps/web/lib apps/web/components apps/web/app --include='*.ts' --include='*.tsx' | grep -v '[.]test[.]ts$' | sort)"
if [ -n "$OLDL" ] && [ "$OLDL" = "$NEWL" ]; then echo "OK one derivation"; else echo "FAIL derivation files: old=[$OLDL] new=[$NEWL]"; fi
NA="$(grep -rlF 'Needs attention' apps/web/components | sort | tr '\n' ' ')"
if [ "$NA" = "apps/web/components/LoyaltyInboxReadPanel.tsx " ] && [ "$(grep -cF 'Needs attention: ' apps/web/components/LoyaltyInboxReadPanel.tsx)" = 1 ]; then echo "OK needs attention panel untouched"; else echo "FAIL needs attention: [$NA]"; fi
```
Expected: `OK one derivation`, `OK needs attention panel untouched`. (If the second line already differs at HEAD, for example another component names the phrase in a comment, the orchestrator records the HEAD value at G0 and the command is corrected before freezing.)

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Only a dated, unused instrument inside the window is an expiry finding | expiry in 61 days; expiry yesterday; null expiry; a used instrument | commands 5, 7 (I1, U1) |
| 2 | Inactivity needs a typed rule | a program with no rule; a rule removed by `{ months: null }` | commands 5, 6 (I2, I6, I7) |
| 3 | A membership with nothing to lapse is never an inactivity finding | a zero balance; no observation; a null balance | command 5 (I2) |
| 4 | Only real activity moves the anchor | a cancelled stay or segment; a future stay or flight; a dismissed transfer; a repeat-balance reading; an instrument issue or use date; another membership's reading | command 5 (I2) |
| 5 | A balance change is dated at the earlier reading | the later reading's date | command 5 (I2) |
| 6 | A due date in the past is not a finding | an expiry yesterday; a lapse date before today; a negative `daysLeft` | commands 5, 8 (I1, I2, U3) |
| 7 | Missing certificate reuses the fee watch and the gift rule | a fee row held by an unrevealed gift; state `awaiting`, `received`, `no_fee_seen`; a second copy of the fee phrases | commands 5, 18 (I3) |
| 8 | A notice is announced once per threshold per recipient | the same finding on a second run; a finding at 45 days; the 30 threshold again at 7 days; a notice for one user suppressing another's | commands 7, 5 (U2, I4) |
| 9 | A skipped day still notices | a finding first seen at 5 days must cross both thresholds | command 5 (I4) |
| 10 | Editing a date or rule re-arms the notice, re-saving does not | a re-dated instrument; a changed months value; the same months saved again | commands 5, 6 (I4, I7) |
| 11 | Every finding goes to every active user, whoever holds the membership | a finding withheld from a user because of the holder; a finding routed to the owner only | commands 5, 17 (I4) |
| 12 | A revoked user gets nothing | a ping or a notice row for a revoked user with a live subscription; a revoked user's findings redirected to anyone | commands 5, 7 (I4, U2) |
| 13 | One ping per recipient per run | three findings and two thresholds for one recipient; two simultaneous runs | commands 5, 7 (I4, U2) |
| 14 | A notice is recorded for a recipient only after that recipient's ping reached a device | no subscription; a refused push; no VAPID key; one recipient reachable and the other not | command 5 (I4) |
| 15 | The push carries no content | a request body; a payload; a changed `sw.js` | commands 5, 17 (I4) |
| 16 | The digest is untouched | any digest file edited; `DECISION.md` edited; a `loyalty` key in the digest read; the digest named in new code | commands 11, 12, 5 (I5) |
| 17 | Dashboard card and `/travel` section are silent when there is nothing | a card or heading rendered for an empty list; the words `Needs attention` in the new files | command 8 (U4), command 11 |
| 18 | The Needs-attention panel and the 42c2 queue are unchanged | an edit to the panel, its phrases, the `inboxRead` keys; a queue item reaching the card or push | commands 10, 12, 18 |
| 19 | The rule route validates, authenticates and discloses nothing | months 0, 121, 1.5, a string, an extra key; no credential; a read-scope token; an unknown program | command 6 (I6) |
| 20 | Refusals are byte-identical within a class | a body that echoes an id, months or name | command 6 (I6) |
| 21 | Only the two new tables are written | observations, instruments, memberships, stays, segments, redemptions, transfers, users, accounts and transactions before and after | commands 5, 11 (I5) |
| 22 | No ledger is named, no ledger read of its own | any ledger table or gift helper named in added code | command 11 |
| 23 | No member number, balance, fee figure or name in any payload, log, notice row or push | canaries run through the loader, the step and the route | commands 5, 6, 8 (I1, I4, I5, I6, U3) |
| 24 | The step never rejects and runs once, after the charge pass and before the digest | a failing database; a throwing push; a held lock; a call before the charge pass or after the digest | command 5 (I5), command 15 |
| 25 | The carried pins move only where named | any edit beyond the exact-diff lines; `membershipView` and `MEMBERSHIP_VIEW_ROUTES` | commands 10, 12 |
| 26 | No figure, no float, no clock | a money-looking figure, `new Date(`, `parseFloat`, `console.` in added code | command 11 |
| 27 | Migration alters nothing existing | an added column on `loyalty_programs` or any other table; a down that drops a foreign table | command 13 |

## Evidence required
- **Mutation proof, implementer-run, recorded in EVIDENCE.md.** For each row make the one break, run the named test, show it fails, restore the file byte for byte (compare `git diff --stat` before and after), and show it passes.
  - M1 widen the window to 61 days or let a past due date through → I1, I2 and U3 fail.
  - M2 let a used instrument or a null expiry through → I1 fails.
  - M3 count a zero balance or a missing observation as at risk → I2 fails.
  - M4 count a cancelled stay, a future flight, a dismissed transfer, a repeat-balance reading or an instrument date as activity (one mutation per exclusion) → I2 fails.
  - M5 date a balance change at the later reading → I2 fails.
  - M6 seed a default rule when none is typed → I2 fails.
  - M7 re-derive the fee watch (or drop the gift-held exclusion) → I3 and command 18 fail.
  - M8 notice only on the exact threshold day (miss a skipped day) → I4 fails.
  - M9 drop the notice record so a finding pings daily → I4 fails.
  - M10 key a notice without its due date so a re-dated finding never re-arms → I4 and I7 fail.
  - M11 key a notice without the recipient so one user's notice suppresses the other's, or record a notice for a recipient that no device accepted → U2 and I4 fail.
  - M12 route by household member or by owner (or fall back from a revoked user to the owner), or ping a revoked user → I4 and command 17 fail.
  - M13 send one ping per finding instead of per recipient, or drop the lock so two runs both ping → I4 fails.
  - M14 add a payload to the push (a request body) → I4 and command 17 fail.
  - M15 make a refusal body echo an id or months → I6 fails.
  - M16 let the route accept 0, 121 or a fraction, or skip the auth call → I6 and T42a-U8 fail.
  - M17 re-save of identical months re-arming notices, or a changed months value not re-arming → I7 fails.
  - M18 name a ledger table or write a table outside the two → command 11 and I5 fail.
  - M19 move the scheduler call before the charge pass or after the digest, or let the step reject → I5 and command 15 fail.
  - M20 edit the Needs-attention panel or put the phrase in the new section → commands 11, 12 and 18 fail.
  - M21 alter an existing table in the migration → command 13 fails.
  - M22 drop `expiry` from the `<TravelBoard …/>` mount or leave the old regex → commands 3 and 10 fail.
  - M23 touch a digest file or add a loyalty key to the digest read → commands 12 and 5 (I5) fail.
- A sample, pasted into EVIDENCE.md over fabricated data, of: the loader payload with one finding of each kind; the rule route answers; the rendered section and card; and the stubbed push service's recorded requests for the owner, the second user and the revoked-user case, showing no body.
- Command 13's output (migration down and up), the output of commands 3, 4, 5, 6 and 14, command 10's output as the before/after of every edited pinned line, and command 12's output as the proof that the digest files and `DECISION.md` are unchanged.
- A statement that no added line names a ledger table, and the output of command 11.
- If the surface script's environment is available, the `H22` run output (T15); otherwise a statement that it was syntax-checked only.

## Failure modes to test
- **Off-by-one at the window and the thresholds:** a finding at exactly 60 days dropped, at 61 shown; at exactly 30 or 7 not noticed; 0 shown as past due. I1, I2, I4, U1.
- **A due date in the past shown as a negative count or a zero** instead of dropping out. I1, I2, U3.
- **Month arithmetic in JavaScript:** a lapse date computed with a JS clock or a month length guess (end-of-month anchors). I2, command 11.
- **Time zone drift:** `CURRENT_DATE` against a JS date near midnight. Command 11.
- **`null` versus `0`:** `daysLeft` 0 mistaken for "no count"; a missing rule shown as a zero or a default; a zero balance treated as at risk; a null balance coerced. U1, U4, I2.
- **Double counting from a JOIN:** a membership repeated because it has two stays, two observations or two instruments; the activity anchor taken from a join instead of an aggregate; a user pinged twice because two findings or two subscriptions joined. I1, I2, I4.
- **Ordering on append-only data:** a balance change found by arrival order instead of the newest-wins order, or a repeat-balance reading counted as activity; the earlier-date rule inverted. I2.
- **Gift leak:** a fee row held by an unrevealed gift raising `certificate_missing` for one viewer; the loader taking a viewer. I3.
- **Notice gaps and repeats:** a skipped scheduler day losing a notice; the same finding pinging daily; a crash window repeating one ping; a re-save re-arming; a re-date not re-arming. I4, I7.
- **Per-recipient mistakes:** one user's notice suppressing the other's; a recipient with no device marking the finding as announced for everyone; a revoked user still pinged or still holding a pending notice; routing by the holder of the membership; a recipient pinged twice in one run. U2, I4.
- **Delivery counted as success:** a notice recorded when no device accepted the ping, so the finding is never announced to that user. I4.
- **Privacy:** a member number, member name, balance, description, tier or fee figure in a push request, a notice row, a payload, a log line or an error. U3, I1, I4, I5.
- **Digest regression:** any loyalty content or key reaching the digest, a digest file edited, an amendment text appended. Commands 11, 12; I5.
- **Concurrency:** the startup run and the timer both pinging; two rule saves racing. I4, I6.
- **Empty collections:** no programs, no memberships, a program with no rule, no instruments, no subscriptions, no active user other than one, a finding list of exactly 50. I1, I2, I4, U4.
- **Hook wiring:** the step before the charge pass or after the digest, running on a page load, throwing into the daily job, pushing into `H.order`, reaching a real push service from a carried daily-job test. I5, commands 4, 15.
- **Route class wrong:** the route registered `numeric-only` or listed in `membershipView`; the `/travel` or `/dashboard` registry class changed. Commands 3, 10.
- **Carried pins missed:** a mount regex, a route count of 27, the `LOYALTY_ROUTE_FILES` entry, the response list, the response count 18, the `OK H1-H21` line. Commands 3, 4, 10.
- **The panel widened:** the findings added to the Needs-attention panel or its payload, so its nine-key list and phrases move. Commands 10, 12, 18.

## Rollback
The migration adds two tables and alters nothing existing, so a revert is: revert the commit (`git revert <sha>`), or on an uncommitted tree restore the edited files named in command 11's scope list from `HEAD` by absolute path and delete the new files; then run `DATABASE_URL=… npm run migrate:down` for the one new migration. **The down is not lossless:** every typed inactivity rule and every notice made while this was live is discarded. The notices are re-derivable only as "not yet announced", so after a rollback and re-apply an unexpired finding past its thresholds would announce once more to each user (acceptable, stated); **typed rules are a person's decisions and cannot be rebuilt.** Back up first, to a path outside the repository, printing nothing: `\copy loyalty_inactivity_rules TO '<a path outside the repo>/loyalty_inactivity_rules.csv' CSV HEADER` and `\copy loyalty_alert_notices TO '<a path outside the repo>/loyalty_alert_notices.csv' CSV HEADER`. Revert the application code (including the scheduler hook, the route, the dashboard card and the `/travel` mount) before running the down, so nothing queries a missing table. No ledger row, observation, instrument, membership, stay, segment, redemption or transfer is changed by this task, so none needs restoring; no digest file and no decision file is touched, so nothing there needs reverting. A reverted server with a not-yet-reverted client degrades to an absent section; the client's request to the removed route is refused.

## Open questions for the owner
**Answered by the owner on 2026-12-02 (recorded; not open):** the digest widget is dropped and no allowlist amendment is made; lead times are 60 days to show, 30 and 7 to push, once for a missing certificate; inactivity rules are typed per program with none by default and the one route stays; push goes to every active b8 user about every finding, with dedupe per recipient; a revoked user gets nothing.

**Defaulted by the spec-writer and confirmed by the owner ("your other defaults stand", 2026-12-02), listed so the record is complete:**
1. **The 42c2 reading queue stays out of the card and the push** (it is a to-do list, not an expiry). The findings list is what "non-empty" means for 42g.
2. **The dashboard card sits inside the existing alert bell**, counted as one (the established place for amber reminders); the alternative, a visible card above the fold, is not taken.
3. **When a membership has no recorded activity the anchor is the earliest reading's date**, so the notice can be later than the truth; stated limitation. The cost of "no anchor, no finding" would be silence.
4. **A zero-balance membership never raises an inactivity finding.**
5. **A due date that has passed drops the finding silently** (no "expired" line anywhere); the lapse is not recoverable by a warning.
6. **Ping caveats:** the digest's own ping and this step's ping can both arrive in one morning, the shared tag making the second replace the first; and a crash between a send and its record can repeat one ping the next day.

**Still open:** none that blocks G0. One consequence of the owner's routing decision, recorded for awareness and not a question: each user learns, through the content-free ping and then the dashboard card, that something is due on memberships held by the other user and by the non-user member; the dashboard and `/travel` already show every membership to both users, so no new disclosure between them arises.
