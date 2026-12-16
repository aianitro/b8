# TR1g-trip-badge — trip badge on /transactions rows
**Roadmap item:** none (outside ROADMAP §5). Origin: `plan/tasks/TR1g-trip-badge/ITEM.md` (binding). Predecessor: `plan/tasks/TR1a-trips/SPEC.md` (trip links, `trip_charges`, gift-masking rule for links).
**Status:** FROZEN (G0 2026-12-15)
**Author:** spec-writer

**How figures are handled (AGENTS.md public-repo rule).** No money is shown or computed. Fixtures are fabricated: trip names start `ZQTB`, accounts `zqtb_…`, merchant tokens `ZQTBPLAIN` / `ZQTBGIFT`. Fixture amounts are whole-number text (for example `'7'`) so no money-looking figure appears in a test file.

## Goal
On `/transactions`, every row that has a `trip_charges` link shows a small badge beside the merchant name. The badge is the first character of the trip's name, uppercased. It is a link to `/trips/[id]`. Its accessible name and `title` are the full trip name. Clicking it navigates to the trip and does not open the transaction detail sheet. It shows on every linked row whatever the filter, not only on the budget-grid drilldown. A row that is gift-masked for the viewer shows no badge, and the page payload carries no trip id or name for it. A row with no link renders exactly as it does today. The row set, ordering, counts and totals of the page do not change.

**Pinned decisions** (the implementer does not choose these):
- **Payload shape.** Each row the page sends gains the key `trip`, always present: `{ id: number; name: string }` when the row is linked and not masked for the viewer, otherwise `null`. The key is always present, unlike `gift_hold`. A masked row's `null` is identical to an unlinked row's `null`, so the key itself discloses nothing. `id` is `trips.id`, `name` is `trips.name` as stored. The table's own row type carries `trip?:` as optional, because other pages that reuse the table do not send it. An absent or `null` key renders no element.
- **Masking.** The enrichment is computed from the masked relation (`visibleTransactions(viewer)`'s `gift_masked`), in the same statement as the row, using the same `NOT t.gift_masked AND …` idiom as `has_receipt`. It is not a second request and not a client-side filter.
- **Which linked rows show.** Every linked, unmasked row shows its badge, including a hidden row, a transfer half, or a row on an untracked account. Reason: TR1a's `linkOf` and `readLink` show a link on an ineligible row ("a link is never invisible"), and the badge must agree with the sheet's picker.
- **Initial rule.** Trim leading and trailing whitespace. Take the first extended grapheme cluster (`Intl.Segmenter`, granularity `grapheme`). Uppercase it with `toUpperCase()`. If uppercasing expands it to more than one grapheme (`ß` becomes `SS`), keep the first grapheme of the result (`S`). A first character that is not a letter shows as itself (`2` for `2027 Japan`, an emoji for an emoji). A name that is empty after trimming gives `?`. The result is always exactly one grapheme.
- **Placement.** The badge is a sibling placed immediately after the `TransactionDetailButton` inside the merchant `<td>`, on the same line as the name block on desktop and at 390 px. It is vertically aligned with the name's first line. It is never a descendant of the button, because the button is the sheet's click target and nesting a link in it is invalid HTML and would open the sheet. No `<a>` and no `<button>` may be nested inside the sheet `<button>` (today there is none).
- **Look.** Same family as `ReceiptMark` and `GiftHoldMark`: muted, not a warning. A fixed box of about 16 px, rounded, with a 10 to 11 px semibold letter. Tokens from `uiux-promax` in both light and dark mode, so no hard-coded colour that vanishes in dark. A hit area of at least 24 by 24 CSS px, grown with padding or a pseudo-element without growing the row's layout. A visible keyboard focus ring. No text-size below 16 px applies because it is not a typed field.

## Non-goals
The reviewer enforces each as a defect if present.
- **No other page.** `/accounts/[id]`, `AccountStatementList`, the dashboard rows, `/categories/[name]` and the trip page's own charge list are untouched. This task does not add `trip` to any of their queries.
- **No change to the transaction detail sheet** or to `GET /api/v1/transactions/[id]`. No new route, no new API field, no new contract code.
- **No link, unlink or move from the badge.** It only navigates.
- **No colour, icon or per-trip customisation.** The badge is the same style for every trip.
- **No change to which rows `/transactions` lists, to their order, to the counts query, or to any total or chip count.** The `has_receipt`, `gift_hold`, `group_peers` and `effective_property` columns are not edited.
- **No row-multiplying join.** No `JOIN` or `LEFT JOIN` of `trips`, `trip_charges` or `trip_lines` into the row query. The enrichment is a scalar subquery.
- **No second request per row, and no client fetch** to resolve the trip.
- **No use of `trip_lines`.** The badge needs only the trip's id and name.
- **No change to `db/schema.sql`, `packages/contracts/`, or any migration.** No change to `tripsStore.ts` logic.
- **No filter, chip, sort or search by trip** on `/transactions`.
- **No edit to existing tests.** `giftMarkWiring.test.ts`, `giftSurfaceWiring.test.ts`, `enrichedDisplayWiring.test.ts`, `tripsUi.test.ts` and `app/api/v1/trips/trips.test.ts` must pass unchanged.

## Contracts touched
None. No `db/schema.sql` change, no migration, nothing under `packages/contracts/`, no gift-surface registry change (the page is already registered, and no route is added). The `trip` key is a page-internal prop on the server component's row type and on the table's `TxRow`, not a shared contract.

## Conventions this task must honor
- **Sign / Rounding:** not applicable. No amount is read, shown or computed by the new code.
- **Landscape + exclusions:** not applicable to the enrichment. It reads `trips` and `trip_charges` only and filters no ledger row. The enrichment must not add a WHERE term to the row query.
- **Gift masking:** a row with `gift_masked = TRUE` for this viewer gets `trip: null`. Viewers are the owner-as-recipient, a third user, the giver, and `null`. The giver and a recipient after the reveal date see the badge. Masking is Postgres's `CURRENT_DATE`, never a JS clock.
- **Null semantics:** `trip: null` means "no badge": never an empty-string name and never `{id, name: null}`.
- **Dates:** no JS clock in any line this task adds (none of `new Date(`, `Date.now(`, `toISOString`, `getTime(`, `setDate(`). The test places the reveal date with Postgres `CURRENT_DATE ± n`.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | A throwaway Postgres with the repo's migrations applied, URL in `$U`, database name passing `apps/web/lib/testDbGuard.setup.ts` | **yes** | orchestrator's scratch DB | `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts` exits 0 on HEAD | ✅ 2026-12-15: `postgresql://localhost/b8_tr1g_throwaway`, migrations up, 16 passed |
| T2 | Live Plaid, Anthropic, IMAP, wall clock, the dev database | **NO** | n/a | n/a | n/a |
| T3 | `npx tsc --noEmit --incremental false -p apps/web` exits 0 on HEAD | **yes** | n/a | command #1 on a clean tree | ✅ 2026-12-15 exit 0 |
| T4 | `apps/web/.next/dev` holds no iCloud dataless copies when `next build` runs | **yes** for #10 | delete `apps/web/.next/dev` if present | `ls apps/web/.next/dev 2>/dev/null; echo done` | implementer checks before #10 |
| T5 | Module `apps/web/lib/transactionTripBadge.ts`: the single home of the SQL expression that yields the `trip` value for a row (given the row alias; reads the masked relation's `gift_masked`). Page and test both import it. `giftMarkWiring` M4 requires `giftHoldSql` to stay selected by the page, so the query itself stays in `page.tsx`. | **yes** | implementer creates | `test -f apps/web/lib/transactionTripBadge.ts && grep -c "@/lib/transactionTripBadge" apps/web/app/transactions/page.tsx` prints `1` or more | implementer creates |
| T6 | Pure module `apps/web/lib/domain/tripBadge.ts` exporting `tripInitial(name: string): string`, used by `TransactionTable.tsx` | **yes** | implementer creates | `test -f apps/web/lib/domain/tripBadge.ts && grep -c "tripInitial" apps/web/components/TransactionTable.tsx` prints `1` or more | implementer creates |
| T7 | Three new test files: `apps/web/lib/domain/tripBadge.test.ts`, `apps/web/lib/tripBadgeWiring.test.ts` (unit config, static render, mocks `next/navigation` as `giftMarkWiring.test.ts` does) and `apps/web/app/api/v1/trips/tripBadge.test.ts` (integration; own harness copied from `trips.test.ts`: `bootstrapOwner`, `enrolSecondUser`, an enrolled third user, `seedGift`, a `clearWorld` removing only `zqtb` rows and trips named `ZQTB…`) | **yes** | implementer creates | `test -f` on each | implementer creates |

## Acceptance commands
Run from the repo root. `$U` is the scratch DB URL of T1.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web` | exit 0, no output |
| 2 | `npx eslint apps/web/app/transactions/page.tsx apps/web/components/TransactionTable.tsx apps/web/lib/transactionTripBadge.ts apps/web/lib/domain/tripBadge.ts apps/web/lib/domain/tripBadge.test.ts apps/web/lib/tripBadgeWiring.test.ts apps/web/app/api/v1/trips/tripBadge.test.ts` (plus any other file the diff touches) | exit 0, 0 errors; warnings no higher than on HEAD for files that exist on HEAD |
| 3 | `cd apps/web && npx vitest run lib/domain/tripBadge.test.ts` | exit 0; `Tests  9 passed (9)`, `TB-U1`–`TB-U9` |
| 4 | `cd apps/web && npx vitest run lib/tripBadgeWiring.test.ts` | exit 0; `Tests  6 passed (6)`, `TB-W1`–`TB-W6` |
| 5 | `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/tripBadge.test.ts` | exit 0; `Tests  5 passed (5)`, `TB-I1`–`TB-I5` |
| 6 | `cd apps/web && npx vitest run lib/giftMarkWiring.test.ts lib/giftSurfaceWiring.test.ts lib/enrichedDisplayWiring.test.ts lib/tripsUi.test.ts lib/domain/trips.test.ts` and `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts` | both exit 0; none of those files in `git diff --stat HEAD` |
| 7a | `grep -niE "join" apps/web/lib/transactionTripBadge.ts` | no output |
| 7b | `git diff HEAD -- apps/web/app/transactions/page.tsx \| grep -E '^\+.*(JOIN[^`]*(trip_charges\|trips\|trip_lines)\|trip_charges)'` | no output |
| 7c | `git diff HEAD -- apps/web/app/transactions/page.tsx \| grep -nE '^\+.*(WHERE\|AND )[^/]*trip'` | no output |
| 8 | `git diff --stat HEAD -- packages/contracts db migrations apps/web/lib/tripsStore.ts apps/web/components/TransactionDetailSheet.tsx apps/web/components/AccountStatementList.tsx 'apps/web/app/accounts/[id]/page.tsx' apps/web/app/api` | empty output, run before `git add` (the new integration test is untracked, so it does not appear) |
| 9a | `git diff HEAD -- apps/web/app/transactions/page.tsx apps/web/components/TransactionTable.tsx apps/web/lib/transactionTripBadge.ts apps/web/lib/domain/tripBadge.ts \| grep -E '^\+.*(new Date\(\|Date\.now\(\|toISOString\|getTime\(\|setDate\()'` | no output |
| 9b | `grep -nE "new Date\(\|Date\.now\(\|toISOString\|getTime\(\|setDate\(\|[0-9]+\.[0-9]{2}\b\|\\$[0-9]" apps/web/lib/domain/tripBadge.test.ts apps/web/lib/tripBadgeWiring.test.ts apps/web/app/api/v1/trips/tripBadge.test.ts` | no output |
| 10 | `cd apps/web && npx next build` | exit 0 |

### The tests
All fixtures fabricated.

**`tripBadge.test.ts` (pure, `tripInitial`)**

| Test id | Input then expected |
|---|---|
| TB-U1 | `'Paris'` → `'P'`; `'paris'` → `'P'` |
| TB-U2 | `'été'` → `'É'` |
| TB-U3 | `'2027 Japan'` → `'2'`; `'"Quoted"'` → `'"'` |
| TB-U4 | `'🌴 Bali'` → `'🌴'` |
| TB-U5 | family emoji ZWJ sequence + `' Trip'` → the whole joined sequence |
| TB-U6 | `'e'` + U+0301 → one grapheme beginning with `'E'` |
| TB-U7 | `'ß'` → `'S'` |
| TB-U8 | `'  rome'` → `'R'` |
| TB-U9 | `''` → `'?'`; `'   '` → `'?'` |

**`tripBadgeWiring.test.ts` (static render of the real `TransactionTable` with fabricated rows, as `giftMarkWiring.test.ts` does)**

| Test id | What it asserts |
|---|---|
| TB-W1 | A row with `trip: { id: 7, name: 'ZQTB Lisbon' }` renders exactly one anchor with `href="/trips/7"`, `aria-label` and `title` both `ZQTB Lisbon`, visible text `Z`. |
| TB-W2 | After removing every `<button …>…</button>` span, that anchor is still in the remainder, and no `<a ` and no `<button` appears inside any removed span. |
| TB-W3 | `trip: null` and an absent key render byte-identical markup, neither containing `/trips/`. |
| TB-W4 | A row with receipt, gift hold and trip renders all three marks, the trip anchor outside the button. Two rows on the same trip give two anchors. |
| TB-W5 | A trip named `<b>"&ZQTB` yields no raw `<b>`; `aria-label`, `title` and text escaped. |
| TB-W6 | AST source scan: `TransactionTable.tsx` imports `tripInitial` from the domain module and does not compute the initial inline with `[0]`, `charAt(0)` or `.slice(0, 1)` on the trip name. `page.tsx` imports from `@/lib/transactionTripBadge` and contains no `new Date`. |

**`app/api/v1/trips/tripBadge.test.ts` (route-handler tier, real Postgres)**

Each case runs the page's row shape: `SELECT t.id, <shared trip expression> AS trip FROM ${visibleTransactions(viewer)} t JOIN accounts a ON a.id = t.account_id WHERE a.track_transactions = TRUE ORDER BY t.date DESC, t.id DESC`, restricted to the suite's `zqtb` accounts. A control run with the expression omitted gives the baseline row list.

| Test id | What it does and asserts |
|---|---|
| TB-I1 | Trip `ZQTB Lisbon`, one linked row, one unlinked. Linked row `trip` = `{id, name: 'ZQTB Lisbon'}`, exactly two keys. Unlinked = `null`. Non-ASCII first character round-trips. Rename → new name. Delete trip → `null`. |
| TB-I2 | One trip, two lines; three rows on line 1, one on line 2, one unplaced, two unlinked. Id list in order equals control before and after links; count 7; `SUM(amount)` equals control; every id once. |
| TB-I3 | Gift by user two for the owner, unrevealed (2099), two rows; one masked row linked to `ZQTBSECRETTRIP`; a third ungifted row linked to another trip. Recipient: masked `null`, ungifted non-null, serialised result contains neither `ZQTBSECRETTRIP` nor that trip id as `trip.id`. Same for a third user and `null`. Giver: non-null. `reveal_date = CURRENT_DATE - 1` → recipient sees it; back to `DATE '2099-12-31'` → `null`. Row count equal for every viewer. |
| TB-I4 | Hidden linked row and transfer-half linked row present with non-null `trip`; a linked row on a `track_transactions = FALSE` account absent. |
| TB-I5 | Two trips with the same name, each one row: each row its own id. A trip linked to ten rows: same id, no extra rows. |

## Negative controls
| # | Rule | Input | Asserted by |
|---|---|---|---|
| 1 | Masked link never leaks | recipient, third user, nobody on a held row linked to `ZQTBSECRETTRIP` | #5 TB-I3 |
| 2 | No row multiplication | trip with two lines and several linked rows | #5 TB-I2, #7a |
| 3 | Row set and totals unchanged | control run | #5 TB-I2 |
| 4 | Badge not inside the sheet button | anchor nested in `<button>` | #4 TB-W2 |
| 5 | Unlinked/null row renders as before | `trip: null`, absent key | #4 TB-W3 |
| 6 | Initial is one grapheme, uppercased once | emoji, combining, `ß` | #3 TB-U4–U7 |
| 7 | Name never rendered as markup | `<b>"&` | #4 TB-W5 |
| 8 | No other surface changes | sheet, other lists, store, contracts, schema | #8 |
| 9 | No clock, no money figure | grep | #9a, #9b |
| 10 | Shared expression is the one the page uses | test-only SQL copy | T5, #7b |

## Evidence required
- Output of #3, #4, #5, #6 (names and pass counts).
- Before/after for #5: run #5 with the expression ignoring `gift_masked` (temporary local edit, restored). TB-I3 must fail; record in `EVIDENCE.md`.
- One phone screenshot (390 px) and one desktop (~1470 px) of `/transactions?category=Travel&month=<n>` against a scratch demo DB with fabricated data, shrunk with `sips -Z 900` before reading: badge on a linked row, no sideways scroll, a row with a receipt and a note beside it. One dark-mode capture. Phone-UI harness per memory; allowedDevOrigins set; delete `apps/web/.next/dev` first. G2 evidence, not a gate command.

## Failure modes to test
- `name[0]` / `charAt(0)` on emoji, surrogate pair, combining or ZWJ sequence — TB-U4–U6, TB-W6.
- `ß` → two letters — TB-U7. Leading-space or empty name — TB-U8, TB-U9.
- Badge nested in the sheet button — TB-W2.
- Row-multiplying join — TB-I2, #7a.
- Masking only in the UI while id and name ship in flight data — TB-I3.
- Expression reading `transactions` directly instead of the masked relation — TB-I3.
- Giver / post-reveal recipient wrongly masked — TB-I3.
- `null` vs `undefined` vs `{id, name: null}` — TB-I1, TB-W3.
- Renamed or deleted trip leaving a stale name — TB-I1.
- Hidden or transfer row losing its badge — TB-I4.
- Name rendered as HTML — TB-W5.
- WHERE or counts changed — #7c, TB-I2.
- Badge wraps or pushes the row past 390 px; unreadable in dark mode; tap target under 24 px — screenshots, reviewer.
- `giftMarkWiring` M4 broken — #6.
- `trip` typed required on the table, breaking other callers — #1, #10.

## Rollback
Revert the commit. No migration, no schema change, no stored data.

## Open questions — settled at G0 (orchestrator, defaults taken)
1. Badge on hidden, transfer-half linked rows: shown (matches the sheet's picker).
2. `trip` key always present, `null` when none.
3. Testability seam: shared SQL expression in `lib/transactionTripBadge.ts`; "page uses it" by grep and diff read. No HTTP-level G2 check.
4. Empty-name fallback `?` (defensive; `trips.name` CHECK forbids empty).
5. Exact colours/size left to the implementer under `uiux-promax`.
