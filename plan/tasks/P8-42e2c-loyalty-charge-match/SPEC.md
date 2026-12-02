# P8-42e2c-loyalty-charge-match — a booked hotel stay is linked to the one ledger charge that paid for it when the match is confident, is offered for one-tap confirmation when it is plausible, and is otherwise left alone; a person can confirm, reject and undo; /travel shows the match as a date, an amount and an account name and never as ledger text

**Roadmap item:** ROADMAP.md §5 Phase 8 step 42e ("a stay matched to its ledger charge"; LOYALTY-ROADMAP.md §4 B "Stays matched to charges", §5 `loyalty_stays` "optional matched transaction", §6 42e, §7 Gifts guardrail); origin `plan/tasks/P8-42e2c-loyalty-charge-match/ITEM.md` (binding except where "Deviations from the ITEM" says otherwise). "42e1" means P8-42e1-loyalty-stays, "42e1b" means P8-42e1b-loyalty-flights, "42e2" means P8-42e2-loyalty-redemptions, all as merged at HEAD `16e7353`. "42b" means the card link and annual-fee watch in `apps/web/lib/loyaltyStore.ts`.
**Status:** FROZEN at G0 (2026-12-01), amendments below
**Author:** spec-writer

**How figures are handled (AGENTS.md public-repo rule).** This task reads the ledger, so amounts exist. No money-looking figure, member number or real confirmation code goes into code, comments, fixtures, tests, logs or commit messages. Fabricated data only: programs, people, accounts, merchants and properties named `ZQ42E …`, sender domains on `.test`, confirmation codes generated in the test (for example `ZQ42EAB12`). A fabricated amount in a test has at most two integer digits and is a repeated digit (two decimals, for example the digit one four times around a point). A rendered amount in a UI test is built from parts (`'$' + value`), never written with a dollar sign directly before a digit. Dates are day offsets from Postgres `CURRENT_DATE`. An id that must not exist is built in the test (`2 ** 30`). Under `node -e` the first extra argument is `process.argv[1]`. `git show` takes repo-relative paths; a git pathspec containing `[id]` is written with `:(literal)`. `tsc` runs with `--incremental false`. Every command is written for `/bin/bash` 3.2 and uses no `set -e`.

## Goal
Today a booked hotel stay (42e1) knows its dates, property, nights and award flag, and nothing connects it to the money that paid for it. After this task:

1. **Match.** Each stay can be linked to at most one ledger charge, and each charge to at most one stay. A link is made in exactly two ways: the **daily pass** links a stay to a charge when the match is *confident* (D3); or the person taps **Confirm** on a charge the page *offered* (D4). A stay with no confident match and no plausible charge is left unmatched and shows nothing (never a guess, never a zero).
2. **Reject and undo.** The person can say "not this one" about an offered charge, and can unlink a matched one. Both are remembered, so neither pair is offered or auto-linked again (D6).
3. **Shown on /travel.** A new section titled exactly `Stay charges` lists matched stays and stays with offers. A matched stay shows the charge's posted date, its amount as stored decimal text, the account's name and whether the pass or the person linked it. It never shows a merchant, a description, a note or a category (D8, D9).
4. **Gift handling.** A charge that a gift holds before its reveal date (the same hold the gift read path masks) is a candidate for nobody, for any viewer; both users see identical text (D2, D9).

No ledger row is written or changed. No cash price, redemption, elite figure or balance changes. Flights are not matched (Deviation 3).

## Decisions
Each is binding; the short reason is for the reviewer.

**D1 — What is matched, and what is not.** The unit is a `loyalty_stays` row. A stay is **matchable** when its state is `booked`. A cancelled stay is never offered a charge and never auto-linked (a cancelled stay's existing link is handled by D5). A stay's `award` flag does not make it unmatchable, but an award stay is **never auto-linked** (D3 rule 3): an award stay may have no cash charge, or only a tax or fee charge, which the program does not state, so the person decides by tap. A stay whose award is `false`, `null` or absent is matched by the same rule. The match writes nothing to the stay, the redemption or the instrument (D10). Flight bookings are not matched in this task.

**D2 — A charge is eligible for no stay unless all of these hold ("the hard filters").** At read time, as read through `visibleTransactions(null)` (the viewer `null` masks every unrevealed gift, exactly as 42b's fee watch reads):
1. the row is **not gift-held**: `gift_masked` is false. A held row is a charge for no viewer. **A gift-held row is never a candidate, never offered, never auto-linked, never confirmable, and never shown**, whoever is signed in, including the giver;
2. **sign:** the amount is strictly greater than zero. In this ledger a charge is positive on a credit card and on a checking account (money out, the Plaid sign; 42b's fee watch reads the same way); a refund or credit is negative. **Nothing is negated.** A zero-amount row and a negative row are never candidates;
3. the row has no transfer group (`transfer_group_id IS NULL`) and is not `hidden`;
4. its account's `landscape` is `operational`. A charge on a `capital` account is never a candidate. The category-level `exclude_from_budget` flag is a budget classification and is **not consulted**: this task links a charge to a stay and feeds no budget, P&L or net-worth figure;
5. it is not already linked to a different stay (D4);
6. the pair (this stay, this charge) has not been rejected (D6).
*Why:* a gift's merchant must not reach a recipient, and a derived link that exists for the giver but not the recipient is a derived answer that differs by viewer, which the gift rules forbid. The hidden and transfer filters are what keep an internal transfer from reading as a hotel charge.

**D3 — Candidate, offer, confident.** For a matchable stay S and a charge C that passes D2:
- **Window.** C's posted `date` is on or after S's check-in and on or before S's check-out plus 7 days (a contract constant `LOYALTY_CHARGE_WINDOW_AFTER_DAYS`, 7). A charge before the check-in (a prepaid rate) is not a candidate; this is a stated limitation, not a defect. Dates are Postgres calendar dates; the authorized date is never used (it is null on a masked row).
- **Text signal** (`chargeTextSignal`, D3a). Holds when C's text matches S's property or S's program.
- **Candidate** = passes D2, in the window, and the text signal holds.
- **Offered** = a candidate for a matchable stay with no current link (and C unlinked). At most `LOYALTY_CHARGE_OFFERS_MAX` (3) charges are offered per stay, newest posted date first, then charge id descending. Each offer carries `onLinkedCard`: true when C's account is the stay's membership's `card_account_id` (42b), else false.
- **Confident** (the pass links it) when ALL hold, evaluated at pass time:
  1. S is booked and has no link, and its membership has a linked card (`card_account_id` not null);
  2. C is on that card account;
  3. S's `award` is not `true` (an award stay is offered only);
  4. C is the **only** candidate for S on the linked card, and S is the **only** matchable stay, of any membership, for which C is a candidate (so two stays competing for one charge, or one stay with two plausible charges, are never auto-linked: both are offered).
  An existing auto link is **kept while its own conditions 1 to 3 and the hard filters, window and text signal still hold**; the "only one" test of condition 4 is applied only when creating a link, so a second plausible charge arriving later does not dissolve a link.
- **No amount-size sanity.** A stay carries no price, so only the sign (D2.2) bounds the amount.

**D3a — The text signal, one rule, pure.** A pure function `chargeTextSignal` in `apps/web/lib/domain/loyaltyChargeMatch.ts` decides it from four strings: the stay's property (nullable), the program's name, the charge's `name` (nullable) and `merchant_name` (nullable). The rule: fold every string to lower case with every run of non-letter, non-digit characters turned into one space, trimmed. A **qualifying word** is a whole word of at least three characters that is not one of the fixed stop words `the`, `and`, `of`, `at`, `by`, `inn`, `spa`, `one`, `world`, `club`, `hotel`, `hotels`, `resort`, `resorts`, `suite`, `suites`, `rewards`. The signal holds when either (A) the property is stated, has at least one qualifying word, and the charge text (name and merchant folded and joined with a space) contains as whole words at least `min(2, number of the property's distinct qualifying words)` of the property's distinct qualifying words; or (B) the charge text contains, as a whole word, the **first** qualifying word of the program's folded name. A stay with no property and a program whose name has no qualifying word has no signal. The function reads nothing else, performs no database call and returns a boolean. A partial word never counts (a word contained inside a longer word is not a match). *Why:* the rule is stated once, in a pure function, so its wording is testable; the pass and the loader must both use it.

**D4 — The link.** A link is one row relating a stay and a ledger transaction, kept on the loyalty side. A stay has at most one link and a transaction at most one link, **under concurrency too** (two taps or a tap and the pass cannot both win; the loser is a refusal, never a second link). A link records its source: `auto` (the pass) or `confirmed` (a person's tap). The link table is a foreign-keyed reference: deleting the ledger row removes the link (the stay becomes unmatched, then offered or auto-linked again by the same rules); deleting the stay removes its link. **No ledger row, no stay, no segment, no redemption and no instrument is written or changed by creating, changing or removing a link (D10).**

**D5 — Cancelled, re-dated, award flipped, charge changed.** Evaluated by the pass and by the loader at read time:
- A **confirmed** link is the person's decision: it survives a change of the stay's dates, award flag and state (including cancellation, where the section shows the stay as cancelled), and it ends only by the person's unlink or by deletion of the charge or stay. It is shown only while the charge is not gift-held (D9).
- An **auto** link is dissolved by the next pass when any of D3's conditions 1 to 3, the hard filters (D2.1 to D2.4), the window or the text signal no longer hold. Dissolving an auto link records no rejection; the same pass may then link a different confident charge or leave the stay unmatched.
- The loader never writes. Between passes, an auto link whose conditions have stopped holding is still shown until the next pass dissolves it, except that a link whose charge is gift-held is never shown for any viewer (D9).

**D6 — Reject and undo.** Rejecting records the pair (stay, charge) as rejected; a rejected pair fails D2.6 for ever: it is never offered, never auto-linked, and a confirm for it is refused. **Unlinking** a matched stay (auto or confirmed) removes the link and records the same pair as rejected, so the pass does not re-link what the person just undid. A rejection is removed only when the stay or the charge is deleted. There is no un-reject in this task (stated limitation; open question 5). Rejecting a charge that is not currently offered for that stay is refused.

**D7 — The route.** `POST /api/v1/loyalty/stays/[id]/charge` (the id is a stay id). Request, strict, one of: `{ action: 'confirm', transactionId }`, `{ action: 'reject', transactionId }`, `{ action: 'unlink' }`, where `transactionId` is a positive integer; any other key is refused. Answer 200 with `{ charge }`, where `charge` is the stay's section entry (D8) after the change, or `null` when the stay then has neither a match nor an offer. Rules:
- `confirm` is accepted only for a charge that is **currently offered** for that stay (the offered set of D3, which already applies D2 and the cap). It creates a link with source `confirmed`. A charge offered but outside the top 3 is not offered and is refused. A confirm for a stay that already holds a link is refused (unlink first). A cancelled stay is refused.
- `reject` is accepted only for a currently offered charge.
- `unlink` is accepted for a stay that holds a link (a cancelled stay included) and refused (400) for a stay that holds none.
- Refusals are 400 `INVALID_INPUT` with a fixed sentence that **echoes nothing and cannot tell the caller why**: a held charge, a charge that does not exist, a charge on a capital account, a charge already linked elsewhere, a rejected pair and a charge outside the window all answer the same body, so a held row's existence is not disclosed. 404 `NOT_FOUND` for an unknown stay id; 401 with no credential; 403 for a read-scope token (the helper every loyalty route uses). No new error code.
- Two simultaneous confirms of one charge for two stays: exactly one 200 and one 400, and the charge ends linked to exactly one stay.
- Every request is all-or-nothing.

**D8 — The page.** `/travel` shows a new section in a new component file, titled exactly `Stay charges`, after the Redemptions section. UI work starts from the `uiux-promax` skill.
- It renders only when the list is non-empty (a stay is listed when it holds a shown link, or is booked with at least one offer). With none, the section is absent: not a heading over nothing, not a zero.
- Entries, newest check-in first then stay id descending, at most `LOYALTY_CHARGES_MAX` (50). A boolean `hasMore` is true exactly when more than 50 stays qualify; then the section shows exactly one fixed sentence, `Showing the newest stays only.`, containing no number.
- A **matched** entry shows the stay (property or `Property not stated`, dates, masked code), the charge's posted date, its amount as `$` followed by the stored decimal text, its account name, and `Matched automatically` or `Matched by you`, with a control to unlink.
- An **offered** entry shows the stay and, per offer (at most 3), the posted date, the amount, the account name, `On the linked card` when `onLinkedCard`, a Confirm control and a "Not this one" control.
- **No transaction text:** no merchant, description, note, category, plaid field or account number appears in any payload, entry, error body, log line or markup. The page formats no number (no `toFixed`, `parseFloat`, `Math.round`, `toLocaleString`, `Intl`): it prints the stored string after a dollar sign.
- It sends nothing but the route of D7. The full confirmation code and member number never reach the page; entries show the masked code only.
- The component file contains none of `member_number`, `process.env`, `innerHTML`, `.length}`, the strings `Not mine` or `Ignore`, or `total|count|miles|credits` followed by `:` or `=`. The heading occurs exactly once in the component file and nowhere else under `apps/web/components`. No edit to `LoyaltyStaysSection.tsx`, `LoyaltyFlightsSection.tsx`, `LoyaltyRedemptionsSection.tsx` or `LoyaltyEliteSection.tsx` (their pinned phrases and once-counts must not move).

**D9 — Gift class, decided.** `/travel` stays `numeric-only` in `giftSurfaceRegistry.ts` (unchanged entry). The new route is registered `numeric-only`. *Reason:* the answer carries a date, a money amount and an account name, which the masked projection keeps for every viewer anyway (`TRANSACTION_COLUMN_MASK` keeps `date`, `amount`, `account_id`), and no row text. The text columns are read only to decide a match and are never selected out of the database layer into any payload, log or response. Because held rows are excluded for everyone and the read is as viewer `null`, **both users and every token see byte-identical `Stay charges` text.** The ledger is read **only** through `visibleTransactions(null)` (never `FROM transactions` directly, never `giftMaskedSql`, `giftHeldSql`, `giftLinkedSql`), and only the columns `id`, `account_id`, `date`, `amount`, `name`, `merchant_name`, `hidden`, `transfer_group_id` and `gift_masked` are named. The loader and the pass take no viewer parameter. If the owner wants merchant text on the page, `/travel` becomes `text-bearing` (scenario H2) and needs the X1 sweep: not done here (open question 2).
**A link to a charge that is gift-held at read time is not shown** (the stay shows as unmatched, with no offers drawn from the held row) **for any viewer until the reveal date has passed, and shows again from then**; a held charge's link is not removed by the loader (the pass dissolves an auto link, D5; a confirmed link is kept).

**D10 — The ledger is read, never written; the loyalty rows are unchanged.** This task never writes `transactions`, `accounts` or `account_valuations`, never writes `loyalty_stays`, `loyalty_segments`, `loyalty_redemptions` (price, source or instrument), `loyalty_instruments`, `loyalty_memberships` or any read table, and sends nothing to a model. A matched award stay's redemption keeps `cash_price` null: **a charge amount is never copied into a cash price** and never compared with one.

**D11 — The daily pass.** `runLoyaltyChargeMatchDaily()` (exported from a new file under `apps/web/lib/`, named `loyaltyChargeMatch*.ts`) runs the pass once and resolves (never rejects, never throws into the daily job), logging only a fixed message and counts (never a property, merchant, amount, account name, code or id). It is called from `apps/web/lib/scheduler.ts` after `runLoyaltyFlightsDaily()` and before `runDailyDigest()`, and from nowhere else. The pass is idempotent: a second run on unchanged data changes no row (same row ids, same `created_at`, nothing created or dissolved). The core is also exported as `matchStayCharges()`, which resolves to counts `{ linked, dissolved }`, so the tests call it directly. Nothing runs the pass on a page load or after a stay write.

## Deviations from the ITEM (named so the reviewer does not read them as omissions)
1. **Award stays are offered but never auto-linked** (ITEM 2 left it to the spec). A charge that is only a tax or fee cannot be told from an unrelated charge without a price to compare, and a stay has none.
2. **No ledger text on `/travel`** (ITEM 3 left it to the spec): date, amount, account name and source only.
3. **Flights are not matched** (ITEM 4): a flight booking is a program plus a code over several legs with a fare and taxes posted at booking time, a different window and a different rule. Left to a later task, proposed name 42e2d.
4. **A charge before the check-in is not a candidate** (prepaid stays stay unmatched), and a stay with neither a stated property nor a program word never has a text signal.

## Non-goals
The reviewer enforces each as a defect if present.
- **No write to the ledger, and no ledger text in any payload.** No `UPDATE`, `INSERT` or `DELETE` on `transactions`, `accounts`, `account_valuations`; no merchant, name, description, note, category or plaid field in a payload, markup, error body or log line; no column added to an existing table.
- **No path around the gift read path:** no `FROM`/`JOIN transactions` in added code, no use of `giftMaskedSql`, `giftHeldSql` or `giftLinkedSql`, no `viewer` parameter on the loader or pass. No edit to `giftReadPath.ts`, `domain/giftMask.ts` or `giftSurfaceWiring.test.ts`.
- **No model call** and no use of `loyaltyReader.ts`; no change to any reader, read table or clean pass.
- **No flight matching, no fare or price comparison, no expense report, no total, sum, average or derived money figure.** The charge amount is displayed verbatim and used for nothing but its sign.
- **No cash price written from a charge**, no change to a redemption, instrument, `used_on`, award flag, nights figure or elite progress.
- **No run on page load, no run after a stay write**; the only callers are the scheduler hook and the tests.
- **No un-reject, no manual "pick any charge" search, no charge older than the window**, no merchant text shown, no edit of the window or stop words by the person.
- **No change to `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyStaySchema`, `LoyaltySegmentSchema`, `LoyaltyRedemptionsSchema`, `LoyaltyMembershipSchema` or any existing route, loader, section or error code.** The existing stays, flights, redemptions and elite sections are not edited.
- **No change to the open nits** of 42e1, 42e1b, 42e1c or 42e2 (42e2 N1 needs a pinning test in `loyaltyRedemptions.test.ts`, a file this task does not touch). No repair of `apps/web/app/api/v1/budget/yearEndMoves.test.ts` (it fails on the 1st of a month).
- **No backfill script.** Existing stays are linked by the first pass.
- **No money figure, member number, merchant, confirmation code, amount or account name in a log line, error body, comment or commit message; no `console.` call.**

## Contracts touched
G1 runs (contract-guardian). The implementer edits none of `packages/contracts/**`, `migrations/**`, `db/**`.

| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/<next>_loyalty_stay_charges.sql` (the suffix `_loyalty_stay_charges` is fixed so the scope command can name it) | Two new tables, nothing else. `loyalty_stay_charges`: a stay reference (unique, deleted with the stay), a ledger transaction reference (unique, deleted with the transaction), a source in {`auto`,`confirmed`}, timestamps. `loyalty_stay_charge_rejections`: a stay reference and a transaction reference, unique together, both deleted with their parent. References to `transactions(id)` and `loyalty_stays(id)` only; no existing table, column, constraint or index is altered or dropped; no column holding ledger text or an amount is stored. A `down` drops the two tables only. | additive (new tables) |
| `db/schema.sql` | The two tables, constraints and indexes, in step with the migration. | additive |
| `packages/contracts/loyalty.ts` | New exports only: constants `LOYALTY_CHARGES_MAX` (50), `LOYALTY_CHARGE_OFFERS_MAX` (3), `LOYALTY_CHARGE_WINDOW_AFTER_DAYS` (7); `LoyaltyChargeSourceSchema`; the strict charge reference (transaction id, posted date, amount as canonical positive two-decimal text, account name); the strict section entry (stay id, membership id, program id, property or null, masked code, check-in, check-out, stay state, match state `matched`/`offered`, the charge or null, source or null, offers each with `onLinkedCard`; refined: `matched` has a charge and no offers; `offered` has no charge and 1 to 3 offers; offers' transaction ids unique); the list payload `{ charges, hasMore }` (at most 50, ordered by check-in descending then stay id descending, refined; `hasMore` true only with a full list); the strict request (a discriminated union on `action`, D7); the answer `{ charge }` (entry or null); and one new envelope `LoyaltyStayChargeResponseSchema` (exact name). Inferred types follow. No schema in these exports has a key that can hold ledger text (`name`, `merchant`, `description`, `note`, `category`, a full code or a member number). No existing schema, enum or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One pinned line: `expect(responses.length).toBe(16)` becomes `toBe(17)`. No other line changes; the "exactly one response schema carries a full number" assertion must still pass. | additive (pin follows the one new export) |

## Conventions this task must honor
- **Sign:** a charge is a strictly positive amount (money out), on a credit card and on a checking account alike; a refund or credit is negative and is never a candidate. **Nothing is negated and no sign is inferred from the account type.** The amount is emitted as the database's decimal text with exactly two decimals, never through a JS number.
- **Rounding:** none. The amount is selected as text and printed after a dollar sign. Nothing is summed, averaged, compared with another amount or converted.
- **Landscape and exclusions:** the charge's account must be `operational`; `hidden` rows and rows with a transfer group are excluded; category-level `exclude_from_budget` is not consulted (this feeds no budget figure); gift-held rows are excluded for every viewer.
- **Null semantics:** a stay with no match and no offer shows nothing. No amount, date or account is ever shown as zero or a placeholder. A missing property gives no property text signal; it never matches by default.
- **Dates and clock:** "today" and every window are Postgres `CURRENT_DATE` and calendar dates. None of `new Date(`, `Date.now(`, `toISOString`, `getTime(`, `parseFloat`, `parseInt`, `toFixed`, `Math.round`, `toLocaleString`, `Intl.` and no `console.` appears in any added line of a non-test file. Tests seed dates as offsets from `CURRENT_DATE`.
- **Ordering:** a charge is ordered by posted date then id, never by arrival order or `created_at` (append-order is not meaningful for synced rows).
- **Determinism:** no live Plaid, mailbox or model; Postgres is the throwaway `b8_p42a_throwaway`; every row an assertion reads is seeded by the test.
- **Cross-cutting source scans (named so a failure is read correctly):** `loyaltyReadUi`, `loyaltyBookingUi`, `loyaltyFlightUi`, `loyaltyNits`, `giftSurfaceWiring` (W1, W4, W11, W12) and `findingsWiring` read every component or lib file or the route and page lists. The new files must add no second `Add to this membership`, `Not mine` or `Ignore`, `member_number`, `process.env` or `innerHTML`, and no raw protected-column read. A failure in one of them after the change is a G2 amendment, never a silent test edit; the only pinned test edits are those of command 9.

## Toolchain prerequisites
All commands run under `/bin/bash` 3.2 from the repo root. The orchestrator measures every row at G0; a mismatch is a G0 FAIL and the numbers in commands 3, 4 and 5 are corrected before freezing.

| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `psql` and local Postgres with CREATEDB | **yes** | local install | `psql -d postgres -tAc "select 1"` → `1` | filled at G0 |
| T2 | Throwaway DB `b8_p42a_throwaway` at migration `1793400000000_loyalty_redemptions`, no `ZQ42E` rows anywhere (programs, members, accounts, transactions, gifts), no stays or segments, and neither new table yet | **yes** | reuse; else `createdb b8_p42a_throwaway` then `DATABASE_URL=postgresql://localhost/b8_p42a_throwaway npm run migrate:up` | `psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42E%')\|\|','\|\|(select count(*) from household_members where display_name like 'ZQ42E%')\|\|','\|\|(select count(*) from accounts where id like 'ZQ42E%')\|\|','\|\|(select count(*) from transactions where account_id like 'ZQ42E%')\|\|','\|\|(select count(*) from gifts where merchant like 'ZQ42E%')\|\|','\|\|(select count(*) from loyalty_stays)\|\|','\|\|(select count(*) from loyalty_segments)\|\|','\|\|(to_regclass('public.loyalty_stay_charges') is null)::text\|\|','\|\|(to_regclass('public.loyalty_stay_charge_rejections') is null)::text"` → `0,0,0,0,0,0,0,true,true` | filled at G0 |
| T3 | Unit baseline | **yes** | existing | `npm test 2>&1 \| tail -8` → `Test Files  128 passed (128)`, `Tests  1492 passed (1492)` | filled at G0 |
| T4 | Lint baseline | **yes** | existing | `npm run lint; echo "exit=$?"` → 0 errors, 5 warnings, `exit=0` | filled at G0 |
| T5 | Integration baseline 445 on the unmodified tree, with `apps/web/app/api/v1/budget/yearEndMoves.test.ts` failing one test on the 1st of a month only | **yes** | existing | fenced block **#4** on the unmodified tree, expecting 445 and `0 445 0` on any day but the 1st, `0 445 1` on the 1st (the printed `dom=` line says which day it is) | filled at G0 |
| T6 | `tsc` with `--incremental false` | **yes** | existing | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` → `exit=0` | filled at G0 |
| T7 | HEAD is `16e7353` or a descendant and only `plan/` is dirty, so `git diff HEAD` is exactly this task | **yes** | adjudicated at G0 | `git status --short \| grep -v ' plan/' \| wc -l \| tr -d ' '` → `0` | filled at G0 |
| T8 | No iCloud-evicted (dataless) files in the checked trees | **yes** (hazard) | n/a | `find apps/web packages migrations db node_modules -flags +dataless -type f -not -path "*/.next/*" -not -path "node_modules/react-native*" -not -path "node_modules/@react-native*" -not -path "node_modules/@expo*" -not -path "node_modules/expo*" \| wc -l` → `0`, re-checked before each gate run | filled at G0 |
| T9 | `ANTHROPIC_*` and `LOYALTY_IMAP_*` unset in the gate shell (this task uses no model; the carried tests must see none) | **yes** | n/a | `env \| grep -cE '^(ANTHROPIC_\|LOYALTY_IMAP_)'` → `0` | filled at G0 |
| T10 | The pin anchors exist at HEAD: `expect(responses.length).toBe(16)` in `packages/contracts/loyalty.test.ts`; `OK H1-H19` in `apps/web/lib/loyalty.test.ts` and `apps/web/scripts/gifts-surface-check.mjs`; `loyalty/segments/route.ts` in `apps/web/lib/giftSurfaceRegistry.ts`; `redemptions=\{redemptions\} elite=\{elite\} \/>` in `loyaltyBookingUi.test.ts` and `loyaltyFlightUi.test.ts`; five `toHaveLength(24)` | **yes** | existing | `grep -c "expect(responses.length).toBe(16)" packages/contracts/loyalty.test.ts; grep -c "OK H1-H19" apps/web/lib/loyalty.test.ts; grep -c "console.log('OK H1-H19');" apps/web/scripts/gifts-surface-check.mjs; grep -c "loyalty/segments/route.ts" apps/web/lib/giftSurfaceRegistry.ts; grep -c 'redemptions=\\{redemptions\\} elite=\\{elite\\} \\/>' apps/web/lib/loyaltyBookingUi.test.ts apps/web/lib/loyaltyFlightUi.test.ts; grep -c "toHaveLength(24)" apps/web/app/api/v1/loyalty/loyalty.test.ts apps/web/app/api/v1/loyalty/loyaltyCard.test.ts apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/app/api/v1/loyalty/loyaltyRead.test.ts` → `1`, `1`, `1`, `1`, then `…:1` for both UI files, then `:1` for each of the five | filled at G0 |
| T11 | The surface script's port, a browser, a live model, Plaid, a mailbox | **NO** | n/a. UI is proven by `renderToStaticMarkup` and source scans; H20 is syntax-checked by command 12 and run by the orchestrator at G2 only if the environment supports it; its output, if run, is pasted into EVIDENCE.md and is not a gate | n/a | n/a |
| T12 | Day of month is read only through `date +%d` in command 4 | **yes** | n/a | `date +%d` → two digits | filled at G0 |
| T13 | The contracts test file has 9 tests at HEAD | **yes** | existing | `(cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 \| tail -6)` → `Tests  9 passed (9)` | filled at G0 |
| T14 | `awk`, `shasum` exist (macOS) | **yes** | system | `awk 'BEGIN{print "ok"}'; echo x \| shasum \| cut -c1-8` → `ok`, then eight hex characters | filled at G0 |
| T15 | The scheduler anchors exist at HEAD: one line `await runLoyaltyFlightsDaily();` and one line containing `await runDailyDigest()` in `apps/web/lib/scheduler.ts` | **yes** | existing | `grep -c "await runLoyaltyFlightsDaily();" apps/web/lib/scheduler.ts; grep -c "await runDailyDigest()" apps/web/lib/scheduler.ts` → `1`, `1` | filled at G0 |

### Prerequisites the implementer creates
- **New unit test files (2), 3 tests:** `apps/web/lib/loyaltyChargeUi.test.ts` (`T42e2c-U1` contract, `T42e2c-U2` UI) and `apps/web/lib/domain/loyaltyChargeMatch.test.ts` (`T42e2c-U3` the pure text signal). **New integration test file (1), 8 tests:** `apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts` (`T42e2c-I1` to `T42e2c-I8`). These are the only new test files. They copy the helpers they need from `loyaltyCard.test.ts` (it seeds `accounts`, `transactions` and, at :504, `gifts`/`gift_transactions` rows), `loyaltyRedemptions.test.ts` and the 42e1 stay tests; none imports from another `*.test.ts`. The unit files read every contract export and component through a namespace import and assert it is defined first, so an absent export is an assertion failure, not a load error. All remove every row, spy and environment change they make, in the order the foreign keys require (links and rejections, then gift links and gifts, then transactions, accounts, stays, memberships, programs, members).
- **Fabricated ledger data convention (fixed so command 14 can count leftovers):** every account id starts `ZQ42E`; every gift merchant starts `ZQ42E`; charge texts are fabricated `ZQ42E …` strings; a program is named `ZQ42E Hotels` style so its first qualifying word is `zq42e`.
- New source files: `apps/web/components/LoyaltyChargesSection.tsx`; one route file `apps/web/app/api/v1/loyalty/stays/[id]/charge/route.ts`; `apps/web/lib/loyaltyCharge*.ts` (store, loader, pass, a phone-side client); `apps/web/lib/domain/loyaltyChargeMatch.ts` exporting `chargeTextSignal` (D3a). `TravelBoard.tsx` and `app/travel/page.tsx` mount the section (`charges` prop, optional) and load its payload by its own loader in the same `Promise.all`. `scheduler.ts` gains the one import and one call of D11. The exported names `chargeTextSignal`, `matchStayCharges`, `runLoyaltyChargeMatchDaily`, `LoyaltyStayChargeResponseSchema` and the three constants are fixed here so tests and pins can name them; everything else is the implementer's within the decisions.

### Carried pins this task moves (each checked by exact diff in command 9; none is optional)
1. `apps/web/lib/loyalty.test.ts` (T42a-U8): `LOYALTY_ROUTE_FILES` (:295) gains `app/api/v1/loyalty/stays/[id]/charge/route.ts`; `console.log('OK H1-H19');` (:409) becomes `H1-H20`. Nothing else.
2. The five route-table counts, one line each: `app/api/v1/loyalty/loyalty.test.ts:506`, `loyaltyCard.test.ts:603`, `loyaltyEarn.test.ts:591`, `loyaltyInbox.test.ts:887`, `loyaltyRead.test.ts:996` (`toHaveLength(24)` becomes `toHaveLength(25)`). **Not** `loyaltyInbox.test.ts:719` (counts unknown senders) and not any other `toHaveLength(2x)`.
3. `packages/contracts/loyalty.test.ts:125`: `toBe(16)` becomes `toBe(17)`.
4. `apps/web/lib/loyaltyFlightContract.test.ts` T42e1b-U12 (:196-201): the sorted `*ResponseSchema` name list gains `LoyaltyStayChargeResponseSchema` in sorted position (before `LoyaltyStayResponseSchema`); re-wrapping the array's lines is allowed; nothing else.
5. The exact `<TravelBoard …/>` mount: `apps/web/lib/loyaltyBookingUi.test.ts:117` and `apps/web/lib/loyaltyFlightUi.test.ts:165` each match `<TravelBoard overview={overview} bookings={bookings} flights={flights} redemptions={redemptions} elite={elite} />`; each regex gains ` charges={charges}` before ` \/>`, one line each. `page.tsx` must write the props in exactly that order.
6. `apps/web/lib/giftSurfaceRegistry.ts`: one new `ROUTES` entry (`classes: ['numeric-only']`); the `/travel` page entry is unchanged; comment lines may be added or changed. (W4 requires the registry to list exactly the route files on disk.)
7. `apps/web/scripts/gifts-surface-check.mjs`: a new scenario `H20` (`current = 'H20';`), the header comment's "now `OK H1-H19`" line, and `console.log('OK H1-H20');`. Not run by the gate.
8. `apps/web/lib/scheduler.ts`: additive only (one import, one call, comment lines).
9. Carried and **unchanged** (must pass unedited): the 42e1/42e1b/42e1c/42e2 integration tests, `loyaltyBookings.test.ts`, `loyaltyFlights.test.ts` (they render `TravelBoard` with a subset of props; `charges` is optional), `loyaltyReadUi`, `loyaltyNits`, `giftSurfaceWiring`, `giftMask.test.ts`, the three daily-job tests that assert `H.order` (`loyaltyInbox.test.ts:388 and 398`, and the `toContain('digest')` lines in `loyaltyRead.test.ts` and `loyaltyFlightRead.test.ts`): the new pass pushes nothing into `H.order` and must never make the digest line unreachable.

### Scenarios (what each new test must make observable)
Each scenario seeds the rows it asserts on. Ledger rows, stays and memberships are written with raw SQL; a link or rejection row is read only through the loader or the route (its columns are the contract guardian's), except that a test may delete a ledger row or stay, and raw-`UPDATE` the charge's flags. A stay's membership is on a hotel program `ZQ42E Hotels …` with a linked card account `ZQ42E-CARD`.

**T42e2c-U1 (contract only; mutation M14 is run by the orchestrator under the contract lease).** The entry accepts a matched fixture (charge, source `auto` or `confirmed`, no offers) and an offered fixture (no charge, null source, one to three offers), and refuses: matched with offers; matched with no charge; offered with a charge; offered with no offers; four offers; duplicate offer transaction ids; an amount as a JSON number, a negative, zero, one decimal, three decimals, an exponent or a separator; an unknown extra key; any key named `name`, `merchant`, `description`, `note`, `category` or `memberNumber` (a recursive key scan over every new schema finds none). The list payload accepts `hasMore` true with exactly 50 entries and false, refuses 51, an unordered list, and `hasMore` true with fewer than 50. The three constants are 50, 3 and 7. The request accepts each of the three actions and refuses: an unknown action, `confirm` or `reject` with no `transactionId`, `0`, a negative, a fraction, a string id, `unlink` with a `transactionId`, any extra key. The answer accepts an entry and null. The new envelope accepts the error branch and refuses `{ success: true }` with no data and has no `memberNumber` key. `LoyaltyErrorCodeSchema` still has exactly its twelve values. `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyRedemptionsSchema` and `LoyaltyMembershipSchema` still refuse a `charges`, `charge` or `offers` key.

**T42e2c-U2 (UI).** Rendering the board with fabricated payloads: the heading `Stay charges` appears exactly once; with an empty list the markup has no such heading and none of the section's phrases; a matched entry shows the posted date, `'$' + amount` verbatim (built from parts), the account name, the masked code and `Matched automatically` for source `auto` and `Matched by you` for `confirmed`, an unlink control, and no confirm control; an offered entry shows one Confirm and one "Not this one" control per offer, `On the linked card` only for the offers flagged so, and no unlink control; an entry with no property shows `Property not stated`; the markup never contains the fixture's full confirmation code, which the fixture carries elsewhere to prove it is absent, nor a canary placed in unrelated fields; `Showing the newest stays only.` appears exactly once with `hasMore` true and never with false; the section never appears inside the stays, flights, redemptions or elite sections' markup. Source scans: the heading occurs once in the component file and in no other file under `apps/web/components`; the component file contains none of `member_number`, `process.env`, `innerHTML`, `.length}`, `Not mine`, `Ignore`, `toFixed`, `parseFloat`, `Math.round`, `toLocaleString`, `Intl.`; the pinned phrases of the four sibling sections still occur once in their own files.

**T42e2c-U3 (the text signal, pure).** A table over `chargeTextSignal`, each result checked as a boolean. True: a two-word property whose two qualifying words both appear in the charge name; the same words split between `name` and `merchant_name`; case and punctuation differences (`ZQ42E-GRAND` against `zq42e grand`); a one-qualifying-word property with that word present; the program's first qualifying word present as a whole word with no property. False: only one of two property words present; a property word present only inside a longer word; a property made only of stop words; a null property and a program with no qualifying word; null name and merchant; an empty string everywhere; a charge text containing a stop word only. The function does not mutate its input, does no database call and returns a boolean; the test also asserts it is a pure function by calling it twice with equal results.

**T42e2c-I1 (what is a candidate and what is offered; the hard filters, raw).** Seeded on a hotel membership with a linked card account, one booked stay (check-in two days ago, check-out today, property `ZQ42E Grand Springfield`) and a family of charges, each differing from the one good charge (on the linked card, positive, today, text `ZQ42E GRAND SPRINGFIELD`, operational) in exactly one respect. The loader offers exactly the good charge and **none** of: the same charge as a refund (negative); zero amount; hidden; with a transfer group (a `Transfer`-shaped row, like the internal-transfer shape that once read as income); on a `capital`-landscape account; text sharing only one of the two property words; text with a property word only inside a longer word; dated the day before check-in; dated eight days after check-out; a gift-held row (I4 owns that case in depth); and a charge that is already linked to another stay. Dated exactly check-in and exactly check-out plus 7 days are offered. A charge on a different account that passes everything else is offered with `onLinkedCard` false; the good charge has it true. With four candidates, only the three newest are offered, ordered by posted date descending then id descending (ties by id), and the fourth is absent; deleting the newest raw brings the fourth in. A cancelled stay lists no offer. A stay with no property and a program word in the charge text is offered through the program signal. A stay with neither is offered nothing and is absent from the list (no empty entry).

**T42e2c-I2 (the pass).** `matchStayCharges()` over the I1 setup: the one good charge on the linked card, stay not award, becomes an `auto` link; the loader then shows the stay matched with the charge's date, amount text and account name, source `auto`, no offers. Idempotence: a second call returns `{ linked: 0, dissolved: 0 }` and leaves every link row's id and `created_at` unchanged. **Not linked** (each a separate stay and charge, the stay left unmatched and offered): the same setup with the stay `award` true (offered only); a charge on a different account than the linked card; a stay whose membership has no card; two candidate charges on the card for one stay (neither linked, both offered); one charge that is a candidate for two stays of different memberships (neither linked, both offered); a stay with `award` null and one with `award` false are linked (control: award null or false is not award). Dissolving, by raw changes then a pass: stay cancelled; stay re-dated so the charge falls outside the window; award set true; charge `hidden` set; charge given a transfer group; charge amount set negative; the card link of the membership cleared; each dissolves the auto link, records **no** rejection (the charge becomes offered again when it still qualifies and is not linked if it no longer does). A second plausible charge arriving after a link exists does not dissolve the link. A **confirmed** link (made through the route in I3) survives, after a pass, each of: stay cancelled, stay re-dated far from the charge, award set true, charge `hidden` set; it ends only by unlink or by raw deletion of the charge or stay, which also removes the link row and leaves the stay unmatched. A rejected pair is never auto-linked again whatever changes. A 100-stay `generate_series` seed returns in the same run without a duplicate link (one stay, one link; one charge, one link).

**T42e2c-I3 (the route).** Confirm of an offered charge: 200, `{ charge }` with state `matched`, source `confirmed`; the loader agrees. Reject of an offered charge: 200, the charge no longer appears in `offers`, and the charge is not offered or confirmable again after raw changes that would otherwise qualify it. Unlink of an auto link and of a confirmed link: 200, the stay is unmatched, the same pair is now rejected (a pass does not re-link it; a confirm for it is 400). Refusals, each **400 `INVALID_INPUT` with a byte-identical body**, and the stored state unchanged: a charge that does not exist (`2 ** 30`); a held charge; a refund; a hidden charge; a capital-account charge; a charge already linked to another stay; a charge outside the window; a rejected pair; an offered charge beyond the top 3; confirm on a stay that already holds a link; confirm on a cancelled stay; unlink on a stay with no link; reject of a charge that is not offered. Malformed bodies (unknown action, missing id, extra key, string id, `unlink` with an id) are 400. An unknown stay id (`2 ** 30`) is 404 `NOT_FOUND`; a bad stay id is 400; no credential 401; read-scope token 403; each leaves the state unchanged. Error bodies contain no transaction id, amount, account name or code. **Concurrency:** two confirms started together for one charge on two stays: exactly one 200 and one 400; the charge ends linked to exactly one stay. A confirm racing the pass for one charge ends with exactly one link and no error from either.

**T42e2c-I4 (gift handling).** Two users, a giver and a recipient, and a gift whose `reveal_date` is in the future holding a charge that would otherwise be the one good charge (seeded as `loyaltyCard.test.ts:504` seeds a gift; merchant `ZQ42E …`). The loader (which takes no viewer), the pass, the route and the rendered `/travel` markup: the held charge is not offered, not auto-linked, and a confirm for it is the same 400 body as an unknown charge; the stay shows no entry. After the gift's reveal date passes (raw `UPDATE` of `reveal_date` to yesterday) the charge is offered and linkable. A stay linked (by the pass and, separately, by confirm) **before** a gift then holds the charge: the entry is not shown (the stay shows unmatched, no offer from the held row) and the link row still exists; after the reveal it shows again. The two users' rendered `Stay charges` text, and the two payloads, are byte-identical (the test loads as each person's session where the harness has one, and otherwise asserts the loader signature takes no argument). A canary string placed in the held charge's `name`, `merchant_name`, `note` and `plaid_raw` appears in no payload, route response, error body, rendered markup or log call anywhere in the file.

**T42e2c-I5 (payload shape and privacy).** The loader's payload parses with its strict schema; the route's answers parse with the envelope; every `maskedCode` is masked; amounts are canonical two-decimal text; `JSON.stringify` of every payload and response contains none of the fabricated full codes, a fabricated member number, `member_number`, `memberNumber`, and none of the seeded charge `name`, `merchant_name`, `note` canaries or the word `merchant`. No log call during the whole file (spy on the project logger and on `console`) receives a property, a merchant, an amount, an account name, a code, a stay or transaction id; a fixed message may carry a count or an error code only. The same code in two programs gives two distinct entries and a charge is never linked across programs' stays beyond D3's rules.

**T42e2c-I6 (no write, no reach).** On fabricated rows, running the pass, confirming, rejecting and unlinking changes no column of `transactions`, `accounts`, `loyalty_stays`, `loyalty_segments`, `loyalty_redemptions`, `loyalty_instruments`, `loyalty_memberships` or the read tables (whole-row comparison before and after, `updated_at` and `created_at` included). A matched **award** stay's redemption has `cash_price` and its source null afterwards (a charge amount is never copied). The carried 42e1, 42e1b, 42e1c and 42e2 integration tests stay green (command 4).

**T42e2c-I7 (the daily hook).** `runLoyaltyChargeMatchDaily()` resolves with `undefined` on success and links as `matchStayCharges()` does. With the database query made to throw (spy on `db.query`), it still resolves and logs one fixed message with no error text or data. A source scan asserts `scheduler.ts` calls it after `runLoyaltyFlightsDaily()` and before `runDailyDigest()` (command 15 repeats the ordering over the real file).

**T42e2c-I8 (the list: order, cap, empty).** With 51 stays each holding a shown link, raw `generate_series` (unique fabricated codes and unique fabricated charges), the payload holds exactly `LOYALTY_CHARGES_MAX` entries, the newest 50 by check-in then stay id descending, with `hasMore` true; deleting the oldest raw gives exactly 50 and `hasMore` false; 49 gives false. A stay with offers and a stay matched interleave in one order. No stay at all, or stays with neither a link nor an offer, gives an empty list and `hasMore` false (and U2 shows the section absent).

## Acceptance commands
All run from the repo root under `bash` (macOS `/bin/bash` 3.2). `U=postgresql://localhost/b8_p42a_throwaway`. No command uses a leading `!` as a guard and none uses `set -e`. Every command that runs tests first unsets `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL` and `ANTHROPIC_PROFILE`. Run order: 1, 2, 5 to 12 and 15, then 3 and 4, then 14, then 13 (it moves the throwaway DB's migration state down and back up; 14 must run before it so no test rows are present), then 14 again.

| # | Command | Expected | Would break if |
|---|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` | a loader, route, section, scheduler call or contract type disagrees |
| 2 | `O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"` | `exit=0`, 0 errors and at most 5 warnings | a new lint error or warning |
| 3 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 \| tail -8` | `Test Files  130 passed (130)` and `Tests  1495 passed (1495)` | any carried unit test fails (route-table counts, T42a-U8 wiring, the response-list and response-count pins, the two mount regexes, once-counts, W1/W4) or a new unit test is missing |
| 4 | the fenced block **#4** below | `0 453 0` on any day but the 1st of a month; `0 453 1` on the 1st (the `dom=` line says which) | an integration test other than the known `yearEndMoves` one fails (including the daily-job tests, if the new hook rejects or reorders), or a new test is absent or extra |
| 5 | `U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyCharges.test.ts 2>&1 \| tail -6); grep -cE "it\('T42e2c-I[1-8]:" apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts` | `Tests  8 passed (8)` then `8` | a stub or no-op: I1 to I8 seed refunds, transfers, hidden, capital, held, out-of-window, rejected and linked-elsewhere charges, award stays, two-candidate and two-stay ties, and read the links back, so a matcher that accepts a negative or held charge, ignores the window or the text, links an award stay or an ambiguous pair, drops a confirmed link on a change, shows a held charge, writes the ledger or exceeds the cap fails them (mutations M1 to M13) |
| 6 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyChargeUi.test.ts 2>&1 \| tail -6); grep -cE "it\('T42e2c-U[12]:" apps/web/lib/loyaltyChargeUi.test.ts` | `Tests  2 passed (2)` then `2` | the schemas, section, or once-counts are wrong |
| 7 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/domain/loyaltyChargeMatch.test.ts 2>&1 \| tail -6); grep -cE "it\('T42e2c-U3:" apps/web/lib/domain/loyaltyChargeMatch.test.ts` | `Tests  1 passed (1)` then `1` | the text signal matches a partial word, a stop word or one of two words |
| 8 | `unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 \| tail -6)` | `Tests  9 passed (9)` | the pinned response count was not moved with the one new response schema, or the new schema carries a `memberNumber` key |
| 9 | the fenced block **#9** below | the lines printed there, exactly | a pinned test is edited beyond its allowlist, or a pin was left stale |
| 10 | the fenced block **#10** below | `OK scope`, `OK one migration`, `OK no figures`, `OK no clock calls`, `OK read path only`, `OK no ledger writes`, `OK no ledger text columns`, `OK no model`, `OK no data in logs` | a file outside the allowed list is touched, a second migration appears, a money-looking figure or a clock or float call or `console.` is added, a raw ledger read, a viewer parameter or a gift helper is used, a ledger write or a text column is named, a model is reached, or a log line names data |
| 11 | the fenced block **#11** below | `OK carried files byte-identical`, `exit=0`, `existing-migrations-exit=0` | an existing store, section, reader, gift read-path file, route or migration was edited |
| 12 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"; grep -c "current = 'H20';" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H20');" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H19');" apps/web/scripts/gifts-surface-check.mjs` | `exit=0`, then `1`, then `1`, then `0` | the script has a syntax error, H20 is missing, or the final `OK` line was not moved |
| 13 | the fenced block **#13** below | nine lines, in order: `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `t` | the migration is absent, has no working `down`, or its `down` removes a table that is not its own |
| 14 | `psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42E%')\|\|','\|\|(select count(*) from loyalty_stays)\|\|','\|\|(select count(*) from loyalty_segments)\|\|','\|\|(select count(*) from household_members where display_name like 'ZQ42E%')\|\|','\|\|(select count(*) from accounts where id like 'ZQ42E%')\|\|','\|\|(select count(*) from transactions where account_id like 'ZQ42E%')\|\|','\|\|(select count(*) from gifts where merchant like 'ZQ42E%')\|\|','\|\|(select count(*) from loyalty_stay_charges)\|\|','\|\|(select count(*) from loyalty_stay_charge_rejections)"` after command 4 | `0,0,0,0,0,0,0,0,0` | a new or carried test leaves a row behind, or leaks into another test |
| 15 | the fenced block **#15** below | `OK scheduler order`, `OK scheduler additive` | the hook is missing, runs after the digest, runs before the flights read, or the scheduler was edited beyond one import and one call |

**#4 (the whole integration suite, accounting for the known failing file by name).**
```
U=postgresql://localhost/b8_p42a_throwaway
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE
O="$(mktemp)"
(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts --reporter=json --outputFile="$O") || true
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const all=r.testResults.flatMap(f=>f.assertionResults.map(a=>({f:f.name,s:a.status})));const inY=x=>x.f.endsWith("/budget/yearEndMoves.test.ts");console.log(all.filter(x=>x.s==="failed"&&!inY(x)).length+" "+all.length+" "+all.filter(x=>x.s==="failed"&&inY(x)).length)' "$O"
echo "dom=$(date +%d)"
```
The first number is failures outside `yearEndMoves.test.ts` and must be `0`; the second is the total and must be `453`; the third is failures inside it: `1` when `dom=01` and `0` otherwise. Any other triple is a failure of this command.

**#9 (the carried pin edits, by exact diff).**
```
f=apps/web/lib/loyalty.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
echo "$f changed=$(printf '%s\n' "$D" | grep -c .) removed_h19=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF "OK H1-H19") added_h20=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF "OK H1-H20") added_routes=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF "stays/[id]/charge/route.ts")"
f=packages/contracts/loyalty.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
echo "$f changed=$(printf '%s\n' "$D" | grep -c .) removed_16=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF "toBe(16)") added_17=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF "toBe(17)")"
f=apps/web/lib/giftSurfaceRegistry.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
NC="$(printf '%s\n' "$D" | grep -vE '^[-+][[:space:]]*//' || true)"
echo "$f changed_noncomment=$(printf '%s\n' "$NC" | grep -c .) added_routes=$(printf '%s\n' "$NC" | grep -E '^\+' | grep -cF "stays/[id]/charge/route.ts") added_class=$(printf '%s\n' "$NC" | grep -E '^\+' | grep -cF "numeric-only")"
f=apps/web/lib/loyaltyFlightContract.test.ts
D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
echo "$f removed_outside=$(printf '%s\n' "$D" | grep -E '^-' | grep -vcE "^-[[:space:]]*('Loyalty[A-Za-z]+ResponseSchema',[[:space:]]*)+$" || true) added_names=$(printf '%s\n' "$D" | grep -E '^\+' | grep -oE "LoyaltyStayChargeResponseSchema" | sort -u | grep -c . || true) removed_names=$(printf '%s\n' "$D" | grep -E '^-' | grep -oE "Loyalty[A-Za-z]+ResponseSchema" | sort -u | grep -c . || true) readded_names=$(printf '%s\n' "$D" | grep -E '^\+' | grep -oE "Loyalty[A-Za-z]+ResponseSchema" | sort -u | grep -c . || true)"
for f in apps/web/lib/loyaltyBookingUi.test.ts apps/web/lib/loyaltyFlightUi.test.ts; do
  D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' || true)"
  echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_board=$(printf '%s\n' "$D" | grep -E '^-' | grep -cF 'elite=\{elite\} \/>' || true) added_board=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'elite=\{elite\} charges=\{charges\} \/>' || true)"
done
for f in apps/web/app/api/v1/loyalty/loyalty.test.ts apps/web/app/api/v1/loyalty/loyaltyCard.test.ts apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/app/api/v1/loyalty/loyaltyRead.test.ts; do
  D="$(git diff -U0 HEAD -- "$f" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
  echo "$f changed=$(printf '%s\n' "$D" | grep -c . || true) removed_24=$(printf '%s\n' "$D" | grep -E '^-' | grep -cE '[.]toHaveLength[(]24[)]' || true) added_25=$(printf '%s\n' "$D" | grep -E '^\+' | grep -cE '[.]toHaveLength[(]25[)]' || true)"
done
R="'app/api/v1/loyalty/stays/[id]/charge/route.ts'"
for pair in "apps/web/lib/loyalty.test.ts:const membershipView = " "apps/web/app/api/v1/loyalty/loyalty.test.ts:'app/api/v1/loyalty/memberships/[id]/route.ts', 'app/api/v1/loyalty/memberships/[id]/observations/route.ts'"; do
  f="${pair%%:*}"; k="${pair#*:}"
  OLDL="$(git show "HEAD:$f" | grep -F "$k" || true)"
  NEWL="$(grep -F "$k" "$f" || true)"
  if [ -n "$OLDL" ] && [ "${NEWL/", $R]"/]}" = "$OLDL" ] && [ "$NEWL" != "$OLDL" ]; then echo "$f OK view list = HEAD + charge route"; else echo "$f FAIL view list"; fi
done
```
Expected output, exactly (`<R>` is the number of distinct names on removed lines of the flight-contract file; `readded_names` must be `<R>` plus one, which proves no existing name was dropped):
```
apps/web/lib/loyalty.test.ts changed=5 removed_h19=1 added_h20=1 added_routes=2
packages/contracts/loyalty.test.ts changed=2 removed_16=1 added_17=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 added_routes=1 added_class=1
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=<R> readded_names=<R+1>
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=4 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_24=1 added_25=1
apps/web/lib/loyalty.test.ts OK view list = HEAD + charge route
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list = HEAD + charge route
```

**#10 (scope, one migration, figures, clock, the gift read path, ledger writes and text, models, logs).**
```
T="$(mktemp)"
git status --short --untracked-files=all | grep -v ' plan/' | cut -c4- > "$T"
BAD=""
while read -r p; do
  case "$p" in
    'apps/web/app/api/v1/loyalty/stays/[id]/charge/route.ts') ;;
    apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts|apps/web/lib/loyaltyChargeUi.test.ts|apps/web/lib/domain/loyaltyChargeMatch.test.ts) ;;
    apps/web/components/LoyaltyChargesSection.tsx|apps/web/components/TravelBoard.tsx|apps/web/app/travel/page.tsx|apps/web/lib/scheduler.ts) ;;
    apps/web/lib/loyalty.test.ts|apps/web/lib/loyaltyFlightContract.test.ts|apps/web/lib/loyaltyBookingUi.test.ts|apps/web/lib/loyaltyFlightUi.test.ts) ;;
    apps/web/app/api/v1/loyalty/loyalty.test.ts|apps/web/app/api/v1/loyalty/loyaltyCard.test.ts|apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts|apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts|apps/web/app/api/v1/loyalty/loyaltyRead.test.ts) ;;
    apps/web/lib/giftSurfaceRegistry.ts|apps/web/scripts/gifts-surface-check.mjs) ;;
    packages/contracts/loyalty.ts|packages/contracts/loyalty.test.ts|db/schema.sql) ;;
    apps/web/lib/loyaltyCharge*.ts|apps/web/lib/domain/loyaltyCharge*.ts|migrations/*_loyalty_stay_charges.sql) ;;
    *) BAD="$BAD $p" ;;
  esac
done < "$T"
if [ -z "$BAD" ]; then echo "OK scope"; else echo "FAIL scope:$BAD"; fi
M="$(git status --short --untracked-files=all -- migrations | wc -l | tr -d ' ')"
if [ "$M" = 1 ]; then echo "OK one migration"; else echo "FAIL migrations changed or added: $M"; fi
FIG='[0-9]{1,3}(,[0-9]{3})+|[0-9]{6,}|[$][0-9]|[0-9]{3,}[.][0-9]{2}'
A="$(mktemp)"
{ git diff -U0 HEAD -- apps packages migrations db | grep -E '^[+][^+]'; cat apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts apps/web/lib/loyaltyChargeUi.test.ts apps/web/lib/domain/loyaltyChargeMatch.test.ts; for f in migrations/*_loyalty_stay_charges.sql; do cat "$f"; done; } | sed -E 's/[0-9a-f]{64}//g' > "$A"
F="$(grep -cE "$FIG" "$A" || true)"
if [ "$F" = 0 ]; then echo "OK no figures"; else echo "FAIL figures: $F"; fi
SRC="$(mktemp)"
git diff -U0 HEAD -- apps/web/lib apps/web/components apps/web/app packages ':(exclude,glob)**/*.test.ts' | grep -E '^[+][^+]' > "$SRC"
for f in apps/web/lib/loyaltyCharge*.ts apps/web/lib/domain/loyaltyCharge*.ts apps/web/components/LoyaltyChargesSection.tsx 'apps/web/app/api/v1/loyalty/stays/[id]/charge/route.ts'; do
  if [ -f "$f" ]; then case "$f" in *.test.ts) ;; *) cat "$f" >> "$SRC" ;; esac; fi
done
CLK='new Date[(]|Date[.]now[(]|toISOString|getTime[(]|parseFloat|parseInt|toFixed|Math[.]round|toLocaleString|Intl[.]|console[.]'
C="$(grep -cE "$CLK" "$SRC" || true)"
if [ "$C" = 0 ]; then echo "OK no clock calls"; else echo "FAIL clock calls: $C"; fi
N="$(mktemp)"
for f in apps/web/lib/loyaltyCharge*.ts apps/web/lib/domain/loyaltyCharge*.ts apps/web/components/LoyaltyChargesSection.tsx 'apps/web/app/api/v1/loyalty/stays/[id]/charge/route.ts'; do
  if [ -f "$f" ]; then case "$f" in *.test.ts) ;; *) cat "$f" >> "$N" ;; esac; fi
done
NC="$(mktemp)"; grep -vE '^[[:space:]]*(//|[*]|/[*])' "$N" > "$NC"
RAW="$(grep -cE '(FROM|JOIN|UPDATE|INTO)[[:space:]]+transactions|giftMaskedSql|giftHeldSql|giftLinkedSql|giftStore' "$NC" || true)"
VIS="$(grep -c 'visibleTransactions(null)' "$NC" || true)"
VWR="$(grep -E 'viewer|userId|session' "$NC" | grep -vc 'visibleTransactions(null)' || true)"
if [ "$RAW" = 0 ] && [ "$VWR" = 0 ] && [ "$VIS" -ge 1 ]; then echo "OK read path only"; else echo "FAIL read path: raw=$RAW viewer=$VWR visible=$VIS"; fi
W="$(grep -cE '(UPDATE|INSERT[[:space:]]+INTO|DELETE[[:space:]]+FROM)[[:space:]]+(transactions|accounts|account_valuations|loyalty_(stays|segments|redemptions|instruments|memberships|programs|inbox_[a-z_]+))' "$NC" || true)"
if [ "$W" = 0 ]; then echo "OK no ledger writes"; else echo "FAIL writes: $W"; fi
X="$(grep -cE 'plaid_raw|plaid_category|logo_url|website|location_|payment_channel|watched_at|merchant_entity|authorized_date|[.]note([^a-zA-Z_]|$)' "$NC" || true)"
if [ "$X" = 0 ]; then echo "OK no ledger text columns"; else echo "FAIL text columns: $X"; fi
MD="$(grep -cE 'Anthropic|loyaltyReader|fetch[(]' "$NC" || true)"
if [ "$MD" = 0 ]; then echo "OK no model"; else echo "FAIL model: $MD"; fi
LG="$(grep -E 'log[.](info|warn|error|debug)' "$NC" | grep -ciE 'property|merchant|amount|account|name|code|transaction|stay' || true)"
if [ "$LG" = 0 ]; then echo "OK no data in logs"; else echo "FAIL data in logs: $LG"; fi
```
Notes: the figure scan counts `$` followed by a digit, so a SQL placeholder such as `$1` in the new migration or tests is flagged; the orchestrator reads each flagged line and clears one that is a placeholder (not a defect). The `RAW` scan names the gift helpers and `giftStore` so the only ledger path is `visibleTransactions`; `visibleTransactions` itself does not match the pattern `(FROM|JOIN|UPDATE|INTO)[[:space:]]+transactions` because the keyword is followed by `${visibleTransactions(null)}`. The `LG` scan flags any log line that mentions data words in its text; a fixed message such as `matched stays` may use the word `stays` only in a message the orchestrator clears by reading it (flagged lines are reviewed, not auto-failed, but a log line with an interpolated variable is a defect). Non-test files are separated from test files **by path** (`':(exclude,glob)**/*.test.ts'` and the `*.test.ts` case on file names), never by line text.

**#11 (byte-identical files).**
```
git diff --quiet HEAD -- apps/web/lib/loyaltyStore.ts apps/web/lib/loyaltyBookingStore.ts apps/web/lib/loyaltyFlightStore.ts apps/web/lib/loyaltyRedemptionStore.ts apps/web/lib/loyaltyReader.ts apps/web/lib/loyaltyBookingRead.ts apps/web/lib/loyaltyFlightRead.ts apps/web/lib/loyaltyInboxRead.ts apps/web/lib/loyaltyInbox.ts apps/web/lib/giftReadPath.ts apps/web/lib/domain/giftMask.ts apps/web/lib/giftStore.ts apps/web/lib/giftSurfaceWiring.test.ts apps/web/lib/giftMask.test.ts apps/web/components/LoyaltyStaysSection.tsx apps/web/components/LoyaltyFlightsSection.tsx apps/web/components/LoyaltyRedemptionsSection.tsx apps/web/components/LoyaltyEliteSection.tsx apps/web/app/api/v1/loyalty/stays/route.ts apps/web/app/api/v1/loyalty/segments apps/web/app/api/v1/loyalty/redemptions apps/web/app/api/v1/loyalty/elite-targets apps/web/app/api/v1/loyalty/instruments apps/web/app/api/v1/loyalty/inbox apps/web/app/api/v1/loyalty/memberships apps/web/app/api/v1/loyalty/loyaltyRedemptions.test.ts apps/web/app/api/v1/loyalty/loyaltyBookings.test.ts apps/web/app/api/v1/loyalty/loyaltyFlights.test.ts apps/web/app/api/v1/loyalty/loyaltyHoldGuard.test.ts apps/web/lib/loyaltyReadUi.test.ts apps/web/lib/loyaltyNits.test.ts apps/web/lib/loyaltyRedemptionUi.test.ts package.json apps/web/package.json package-lock.json eslint.config.mjs apps/web/vitest.config.mts apps/web/vitest.integration.config.mts
rc=$?
if [ "$rc" = 0 ]; then echo "OK carried files byte-identical"; else echo "FAIL carried files edited"; fi
echo "exit=$rc"
git diff --quiet HEAD -- migrations
echo "existing-migrations-exit=$?"
```
Expected, one per line: `OK carried files byte-identical`, `exit=0`, `existing-migrations-exit=0`. A new migration is an untracked file and is not in `git diff HEAD`; an edit to an existing migration is. (The new `stays/[id]/charge` directory is untracked and therefore not seen by the `stays/route.ts` pathspec, which names the file only.)

**#13 (migration down, up, and the sibling tables untouched; run on the throwaway DB after the implementation's migration is applied).**
```
U=postgresql://localhost/b8_p42a_throwaway
has() { psql "$U" -Atc "select to_regclass('public.$1') is not null"; }
has loyalty_stay_charges
has loyalty_stay_charge_rejections
(DATABASE_URL=$U npm run migrate:down > /dev/null 2>&1; echo "down=$?")
has loyalty_stay_charges
has loyalty_stay_charge_rejections
(DATABASE_URL=$U npm run migrate:up > /dev/null 2>&1; echo "up=$?")
has loyalty_stay_charges
has loyalty_stay_charge_rejections
psql "$U" -Atc "select bool_and(to_regclass('public.'||t) is not null) from unnest(array['loyalty_stays','loyalty_segments','loyalty_redemptions','loyalty_elite_targets','loyalty_instruments','loyalty_memberships','transactions','accounts','gift_transactions']) t"
```
Expected, one per line (ten lines): `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `t` ... the first two `t` show both tables exist before; the two `f` show the down removed both; the next two `t` show the up restored both; the last `t` shows the nine sibling and ledger tables survived. In order that is: `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `t`. (Nine lines are printed; the table row above says "ten" and is corrected here at spec time: the expected list is exactly these nine lines.)

**#15 (the scheduler hook: order, and additive only).**
```
S=apps/web/lib/scheduler.ts
A="$(grep -n 'await runLoyaltyFlightsDaily();' "$S" | head -1 | cut -d: -f1)"
B="$(grep -n 'await runLoyaltyChargeMatchDaily();' "$S" | head -1 | cut -d: -f1)"
C="$(grep -n 'await runDailyDigest()' "$S" | head -1 | cut -d: -f1)"
if [ -n "$A" ] && [ -n "$B" ] && [ -n "$C" ] && [ "$A" -lt "$B" ] && [ "$B" -lt "$C" ] && [ "$(grep -c 'runLoyaltyChargeMatchDaily' "$S")" -ge 2 ]; then echo "OK scheduler order"; else echo "FAIL scheduler order: flights=$A pass=$B digest=$C"; fi
D="$(git diff -U0 HEAD -- "$S" | grep -E '^[-+][^-+]' | grep -vE '^[-+][[:space:]]*//' || true)"
R="$(printf '%s\n' "$D" | grep -cE '^-' || true)"
AD="$(printf '%s\n' "$D" | grep -cE '^\+' || true)"
AI="$(printf '%s\n' "$D" | grep -E '^\+' | grep -cF 'runLoyaltyChargeMatchDaily' || true)"
if [ "$R" = 0 ] && [ "$AD" = 2 ] && [ "$AI" = 2 ]; then echo "OK scheduler additive"; else echo "FAIL scheduler diff: removed=$R added=$AD with_name=$AI"; fi
```
Expected: `OK scheduler order`, `OK scheduler additive`. (Two non-comment lines are added, the import and the call, and both name the function.)

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Only a positive amount is a charge; nothing is negated | a refund (negative) and a zero-amount row in the window with the right text | command 5 (I1, I3) |
| 2 | A gift-held row is a candidate for nobody, for any viewer, and is never shown | a charge held by an unrevealed gift: not offered, not auto-linked, confirm refused with the same body as an unknown charge, absent from the markup; a canary in its name, merchant, note and plaid fields never appears | command 5 (I4) |
| 3 | A link to a charge that later becomes held is hidden, and returns after the reveal | a stay linked before a gift holds the charge | command 5 (I4) |
| 4 | An internal transfer is not a hotel charge | a charge with a transfer group, text and window matching | command 5 (I1) |
| 5 | Hidden and capital-landscape rows are excluded; category `exclude_from_budget` is not consulted | a hidden charge and a charge on a `capital` account | command 5 (I1) |
| 6 | The window is closed on both ends | a charge the day before check-in; a charge eight days after check-out | command 5 (I1) |
| 7 | The text signal needs whole words and enough of them | one of two property words; a word inside a longer word; a property of stop words only | commands 7 and 5 (U3, I1) |
| 8 | Only a confident match is auto-linked | two plausible charges for one stay; one charge plausible for two stays; a charge on a card that is not the membership's linked card; a stay with no linked card | command 5 (I2) |
| 9 | An award stay is offered, never auto-linked, and its redemption price is untouched | an award stay with a single confident charge; the redemption's `cash_price` after a link | command 5 (I2, I6) |
| 10 | A person's confirmed link survives changes; an auto link does not | confirmed link after cancel, re-date, award flip, hidden charge; auto link after the same | command 5 (I2) |
| 11 | A rejected or unlinked pair never returns | a rejected charge after a pass and after a raw change that would qualify it; an unlinked auto link after a pass | command 5 (I2, I3) |
| 12 | One stay, one charge, under concurrency | two simultaneous confirms of one charge; a confirm racing the pass | command 5 (I3) |
| 13 | Refusals disclose nothing | a held charge, a missing charge, a capital charge, a linked-elsewhere charge and a rejected pair: byte-identical 400 bodies containing no id, amount, name or code | command 5 (I3, I5) |
| 14 | Only an offered charge can be confirmed or rejected | a charge beyond the top 3, outside the window, or never offered | command 5 (I3) |
| 15 | No ledger text, code or member number leaves the database layer | canaries in name, merchant, note and plaid fields; full codes; member number | command 5 (I4, I5), command 6 (U1, U2), command 10 |
| 16 | The ledger and loyalty rows are never written | whole-row comparisons of transactions, accounts, stays, segments, redemptions, instruments, memberships | command 5 (I6), command 10 |
| 17 | The ledger is read only through `visibleTransactions(null)`, with no viewer | a raw `FROM transactions`, a gift helper, a `viewer` parameter | command 10 |
| 18 | The list is capped, ordered, and discloses the cap | the 51st stay; exactly 50 and 49 | command 5 (I8), command 6 (U1, U2) |
| 19 | A stay with no match and no offer shows nothing | an empty section; zero or a placeholder amount | command 5 (I8), command 6 (U2) |
| 20 | The pass never rejects into the daily job and runs once, in order | a throwing query; a hook after the digest | command 5 (I7), command 15 |
| 21 | Flights are not matched | no code path reads `loyalty_segments` for matching | command 10 (writes and scope), review |
| 22 | The balance, bookings, flights and redemptions payloads gain nothing | a `charges`, `charge` or `offers` key in those schemas | command 6 (U1) |
| 23 | The carried pins move only where named | any edit beyond the exact-diff lines | commands 9 and 11 |
| 24 | No model, no figure, no clock, no float | `Anthropic`, a money-looking figure, `new Date(`, `parseFloat`, `console.` | command 10 |

## Evidence required
- **Mutation proof, implementer-run, recorded in EVIDENCE.md.** For each row make the one break, run the named test, show it fails, restore the file byte for byte (compare `git diff --stat` before and after), and show it passes. M14 is run by the orchestrator under the contract lease.
  - M1 accept a negative or zero amount as a candidate → I1 fails.
  - M2 read the ledger without excluding gift-held rows (or read as a named viewer) → I4 fails.
  - M3 drop the transfer-group, hidden or capital-landscape filter, one mutation per filter → I1 fails.
  - M4 widen the window by a day at either end, or drop it → I1 fails.
  - M5 make the text signal match partial words, or one of two words → U3 and I1 fail.
  - M6 auto-link an award stay → I2 fails.
  - M7 auto-link when two candidates or two stays compete, or off the linked card → I2 fails.
  - M8 dissolve a confirmed link on a stay change, or keep an auto link when its conditions fail → I2 fails.
  - M9 forget a rejection (offer again, or re-link after unlink) → I2, I3 fail.
  - M10 drop the unique charge or unique stay guard (non-atomic confirm) → I3 fails.
  - M11 let confirm accept a charge that is not offered, or answer refusals with distinguishable bodies → I3 fails.
  - M12 show a held charge's link, or hide it forever after the reveal → I4 fails.
  - M13 write the ledger, a stay, a redemption price or an instrument → I6 fails.
  - M14 (orchestrator) make the entry's `amount` `z.number()`, drop the matched/offered refine, or add a `merchant` key → U1 fails; restore; close the lease.
  - M15 exceed the cap or drop `hasMore` → I8 fails.
  - M16 move the scheduler call after the digest, or let the pass reject → I7 and command 15 fail.
- A sample payload and sample route responses over fabricated data (repeated-digit amounts only), pasted into EVIDENCE.md.
- Command 13's output (migration down and up), the output of commands 3, 4 and 14, and command 9's output as the before/after of every edited pinned line.
- A statement of which candidate-and-link queries read the ledger and that every one goes through `visibleTransactions(null)`.
- If the surface script's environment is available, the `H20` run output (T11); otherwise a statement that it was syntax-checked only.

## Failure modes to test
- **Sign inversion:** a refund or credit (negative) read as a charge, or a charge negated "to be safe"; a checking-account outflow treated differently from a card charge. I1.
- **Double-counting from a JOIN:** a stay joined to its charges, or a charge to its stays, repeats an entry (two plausible charges or two stays). The candidate-count tests need an existence or count test, not a repeated row. I1, I2, I8.
- **A held row leaks:** the matcher or the loader reads `transactions` directly, or reads as the signed-in viewer, so a giver sees a link the recipient does not, or the recipient sees the merchant. I4, command 10.
- **Held-after-link:** a link made before a gift holds the charge shows the charge's date and amount to the recipient. I4.
- **Pending-to-posted churn:** a sync deletes a charge and re-inserts it with a new id; the link must vanish with the deleted row (no dangling reference) and the stay must be offered or linked again by the same rules, not keep a stale charge. I2.
- **Window off-by-one:** the day before check-in, check-in itself, check-out plus 7 and plus 8, a stay across a month or year boundary. I1, using `CURRENT_DATE` offsets only.
- **Text signal drift:** the pass and the loader use two copies of the rule; a stop word or partial word matches in one and not the other. U3, I1, I2.
- **Ambiguity resolved by order:** two equally plausible charges linked by whichever sorts first, or two stays racing for one charge. I2, I3.
- **Confirmed link treated like auto:** a person's decision dissolved because the stay was re-dated or cancelled. I2.
- **Rejection lost:** an unlinked auto link re-created by the next pass. I2, I3.
- **Non-atomic confirm:** two simultaneous taps both succeed, or one tap half-applies. I3.
- **Refusal oracle:** distinguishable error bodies reveal that a held or other-account charge exists. I3.
- **Float and null artefacts:** an amount parsed to a JS number and written back (a lost trailing zero), a missing amount shown as zero, an empty list shown as a heading. I5, U2.
- **Stale snapshot:** offers computed from one snapshot and links from another, so a stay shows both. I3, I8.
- **A cancelled stay offered, or a cancelled stay's confirmed link shown as booked.** I1, I2, U2.
- **Cap off by one or hidden truncation:** 50 shown with `hasMore` true, the oldest kept instead of the newest. I8.
- **Cash price written from a charge** (an award stay's redemption gains the amount). I6.
- **Hook wiring:** the pass runs before the flights read, after the digest, on page load, or throws into the daily job. I7, command 15.
- **Carried pins missed:** a route-table count, the response list, the response count, a mount regex or the `OK H1-H19` line left stale. Commands 3, 4, 9.
- **Scope bleed into the stays, flights, redemptions or elite sections.** Commands 6, 11.
- **Empty collections:** no stays, a stay with no property, a membership with no card, a program with no qualifying word, a charge with null name and merchant. I1, I8, U3.

## Rollback
The migration adds two tables and alters nothing existing, so a revert is: revert the commit (`git revert <sha>`), or on an uncommitted tree restore the edited files named in command 10's scope list from `HEAD` by absolute path and delete the new files; then run `DATABASE_URL=… npm run migrate:down` for the one new migration. **The down is not lossless:** every confirmed link, rejection and auto link made while this was live is discarded; auto links are re-derived by the next pass after a re-deploy, but confirmed links and rejections (a person's decisions) cannot be rebuilt. Back up first, to a path outside the repository, printing nothing: `\copy loyalty_stay_charges TO '<a path outside the repo>/loyalty_stay_charges.csv' CSV HEADER` and `\copy loyalty_stay_charge_rejections TO '<a path outside the repo>/loyalty_stay_charge_rejections.csv' CSV HEADER`. Revert the application code (including the scheduler hook) before running the down, so nothing queries a missing table. No ledger row, stay, segment, redemption, instrument, membership or read row is changed by this task, so none needs restoring. A reverted server with a not-yet-reverted client degrades to an absent section.

## Open questions for the owner
Defaulted by the spec-writer (the owner has not answered; each is easy to change at G0):
1. **Auto-link at all?** Default: yes, only for the confident case of D3 (linked card, one candidate, one stay, not award), exactly as the ITEM asks; everything else is a tap. *If you would rather every link be a tap, say so and the daily pass and scheduler hook are dropped (see "Scope cut").*
2. **Show merchant text on `/travel`?** Default: no. The page shows the posted date, the amount, the account name and who linked it. Showing merchant text would make `/travel` `text-bearing` (scenario H2, X1 sweep) and is a separate decision.
3. **Window: from check-in to seven days after check-out; no prepaid match.** Default as stated. A stay paid at booking, weeks before, stays unmatched.
4. **Award stays are offered but never auto-linked.** Default as stated.
5. **No un-reject.** A "Not this one" is permanent for that stay and charge in this task. Default: accept; a later task can add a restore control.
6. **The amount is shown.** Default: yes (it is in the masked projection for every viewer anyway). Say if you would rather show only the date and account.
7. **Flights are not matched.** Default: deferred to a later task (proposed 42e2d).
8. **The text rule** (two property words, or the program's first word, minus a fixed stop list) is a default; real merchants will tell us whether it needs tuning, and a miss only means a stay is offered or left unmatched, never mislinked silently.

## Scope cut — for the owner
**Recommendation: do not cut.** The task is one migration (two small tables), one route, one section, one pass and a one-line scheduler hook, with a pure text rule; it is smaller than 42e2. If the owner wants it smaller, the clean cut line is: **drop D11 (the daily pass, the `auto` source and the scheduler hook) and make D3's "confident" tier an ordinary offer flagged `onLinkedCard`.** Then every link is a person's tap, `scheduler.ts` and the three daily-job tests are untouched, the pin table loses row 8, the `source` is always `confirmed`, tests I2 and I7 shrink, and automatic linking becomes a follow-up (42e2d together with flights). The cost: stays are not linked until someone taps, which the ITEM's "linked when the match is confident" does not envisage. Flights are already outside this task.

## Amendments (orchestrator)
- **A0 (G1, 2026-12-01).** Command 13's Expected said ten lines; the block prints nine (measured:
  `t t down=0 f f up=0 t t t`). Corrected.
- **A1 (G2-pre, 2026-12-01, reported by the implementer before coding).** Missed pins: T42a-U8
  (`apps/web/lib/loyalty.test.ts:399-402`, `membershipView`) and T42a-C10 (`apps/web/app/api/v1/loyalty/loyalty.test.ts:509-511`,
  `MEMBERSHIP_VIEW_ROUTES`) require every loyalty route outside those lists to be `no-transaction-data`, which
  contradicts D9's `numeric-only` for `stays/[id]/charge/route.ts`. D9 stands (the route answers with ledger amounts).
  The implementer appends `'app/api/v1/loyalty/stays/[id]/charge/route.ts'` as the last element of each list, on the
  list's existing last line, changing nothing else on it. Comment lines in both files may be updated to say so; the
  C10 test title is left as is. #9 now counts non-comment lines only for these files, expects `changed=5`
  (`added_routes=2`) and `changed=4`, and checks each list line equals HEAD's with only the new route appended.
- **A2 (G3 BLOCK B1, 2026-12-02).** A link whose ledger row is visible (not gift-held) but no longer a positive amount
  (a sync rewrote it to zero or negative) left the stay with no entry, no offers and a refused unlink — stuck for
  good, against D7 ("`unlink` is accepted for a stay that holds a link") and D5. Amended:
  1. **The daily pass ends any link, `auto` or `confirmed`, whose row is visible and not gift-held but has
     `amount <= 0`.** It deletes the link and writes **no** rejection, so the stay is matched or offered afresh by the
     same pass's rules (a row that turns positive again may be offered again). D5's "a confirmed link ends only by
     the person's unlink or by deletion" gains this third case. A gift-held link is still kept and hidden (D9).
  2. **`unlink` is refused only when the stay holds no link or its link's row is gift-held** (the one case where
     refusing protects a secret), with the same refusal body. A non-gift link with a non-positive amount is
     unlinkable: 200, the link deleted, a rejection written as for any unlink.
  3. **Tests, inside the existing scenarios (no new `it`, so #5's `8` and the totals are unchanged):** I2 gains a
     confirmed link whose row is then rewritten to a negative amount: before the pass, `unlink` answers 200 (then
     restored by re-confirming via the seed path the test already uses, or a second stay); after the pass on an
     identical setup, the link is gone, no rejection row exists, and the stay is listed again (offered or unmatched
     per the rules). I4 gains: a confirmed link whose row is gift-held AND non-positive is kept by the pass and
     `unlink` is still refused with the shared body.
  4. **Mutations, implementer-run:** M17 the pass keeps a confirmed non-positive link → I2 fails; M18 unlink refused
     for a non-positive non-gift link → I2 fails; M19 the pass also ends a gift-held link → I4 fails.
  Also fixed under this amendment (G3 N1): H20's stay is seeded with property `Gift`, so the held row is excluded
  only by the gift filter (as I4 does); H20 is syntax-checked by #12 and not run by the gate.
- **Owner decisions (2026-12-01), recorded at G0:** auto-link the confident case daily (D3/D11 kept; no scope cut);
  /travel shows posted date, amount, account and link source, no merchant text (`numeric-only` kept); window from
  check-in to seven days after check-out, no prepaid match; "Not this one" permanent in this task. Defaulted
  (not asked): award stays offered but never auto-linked; flights deferred; the text rule as written. Lessons carried from 42e2 A0 to A5 are built in: the corrected output line count of command 13, every route-count, response-list, response-count, mount-regex and `OK H1-H` pin is named with an exact-diff check in command 9, and every scan separates test files by path.

Files read for this spec (absolute): /Users/andreianpilogov/Documents/b8/app/plan/tasks/P8-42e2c-loyalty-charge-match/ITEM.md, /Users/andreianpilogov/Documents/b8/app/plan/tasks/.templates/SPEC.md, /Users/andreianpilogov/Documents/b8/app/plan/tasks/P8-42e2-loyalty-redemptions/SPEC.md, NITS.md and CONTRACT.md, /Users/andreianpilogov/Documents/b8/app/plan/LOYALTY-ROADMAP.md (§4 B, §5 to §7), /Users/andreianpilogov/Documents/b8/app/apps/web/lib/giftReadPath.ts, domain/giftMask.ts, giftSurfaceRegistry.ts, giftSurfaceWiring.test.ts (W1, W4), loyaltyStore.ts (header, fee watch), loyaltyBookingStore.ts (stay rows, loader), loyaltyRedemptionStore.ts (anchors), scheduler.ts, components/TravelBoard.tsx, app/travel/page.tsx, scripts/gifts-surface-check.mjs (H18/H19 anchors), the five route-table tests, loyalty.test.ts, loyaltyFlightContract.test.ts, the two UI mount tests, packages/contracts/loyalty.test.ts, /Users/andreianpilogov/Documents/b8/app/db/schema.sql (accounts, transactions, loyalty_stays, loyalty_redemptions, loyalty_elite_targets).
