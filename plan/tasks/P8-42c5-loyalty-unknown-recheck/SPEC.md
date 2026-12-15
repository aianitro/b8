# P8-42c5-loyalty-unknown-recheck — release "unknown sender" mail for a fresh look when a forwarding address or a sender domain is added
**Roadmap item:** none (outside ROADMAP §5; a defect in P8-42c1's design). Origin: `plan/tasks/P8-42c5-loyalty-unknown-recheck/ITEM.md` (binding). Predecessor: `plan/tasks/P8-42c1-loyalty-inbox/SPEC.md` (its "Which header counts as the sender" and "Domain and address input" sections are the rules this task reuses).
**Status:** FROZEN at G0 2026-12-15
**Author:** spec-writer (persisted by the orchestrator; acceptance #7 and #8 regex alternations corrected to plain ERE on persist)

**How figures are handled (AGENTS.md public-repo rule).** This task has no money. Every fixture is fabricated: member addresses are `example.com`, `example.net` or `example.org`, program senders are `.test` domains, and every fixture carries the canary prefix `zq42c5`. No real mailbox, address or domain appears anywhere.

## Goal
Today a message that the poller judged "unknown" is recorded in `loyalty_inbox_unknown_senders` and never downloaded again, because `collect` treats a key present in either table as known. Adding the missing member forwarding address, or the missing program sender domain, afterwards does not help: `reattributeInbox` only revisits stored messages. The row sits until the 30-day purge. After this task, the two replace operations release the rows the new entry could now explain, so the next poll judges them again.

Exact behaviour:

1. **`patchMember` with `forwardingAddresses`.** An address is *newly added* when it is in the submitted list and was not among the member's stored addresses immediately before this replace (read inside the same transaction, before the replace changes anything). For each newly added address, every `loyalty_inbox_unknown_senders` row whose `domain` **equals** the address's domain is deleted. The address's domain is the text after the last `@` of the stored (trimmed, lower-cased) address. Comparison is exact equality on lower-cased text: a row for `mail.example.com` is NOT released by an address at `example.com`, and a row for `example.com` is NOT released by an address at `mail.example.com`.
2. **`patchProgram` with `senderDomains`.** A domain is *newly added* when it is in the submitted list and was not among that program's stored domains immediately before this replace. For each newly added domain `S`, every unknown-senders row whose `domain` equals `S` or ends with a dot followed by `S` is deleted. This is the poller's own rule (`matchSenderDomain`): equal, or a subdomain; never a substring, a prefix, or a suffix without the dot. A row that is a PARENT of `S` is not released.
3. **Only newly added entries release rows.** Removing an address or domain, saving the same list again, reordering it, or saving a list in which every entry was already stored deletes nothing. An entry removed in an earlier save and submitted again counts as newly added (it was not stored just before).
4. **The `(unreadable)` sentinel row (`LOYALTY_INBOX_UNREADABLE`) is never deleted** by either path.
5. **Same transaction.** The deletes run inside the transaction that replaces the list. If it rolls back (409 `ADDRESS_TAKEN`, 409 `DOMAIN_TAKEN`, or any error), no unknown-senders row is deleted.
6. **Nothing is re-fetched at save time.** The save makes no mailbox call. The next poll (daily job, or `POST /api/v1/loyalty/inbox/poll`) judges the released messages from their envelopes: one that now matches is downloaded, stored and attributed by the existing rules; one that still does not match is recorded as unknown again, exactly once (the row was deleted first, so the count does not double).
7. **Log.** The existing info lines (`loyalty forwarding addresses replaced`, `loyalty sender domains replaced`) may gain one more field: a whole-number count of rows released, named `released` (0 when none). No address, domain or Message-ID reaches any log call of either function.

## Non-goals
The reviewer enforces each as a defect if present.
- **No change to `collect`, `recordUnknown`, `reattributeInbox`, the purge, `loadInboxOverview`, `matchSenderDomain` or the overview shape.** The fix is in `patchMember` and `patchProgram` only (plus a helper they call, if wanted).
- **No UI change**, no new route, no new response field (`released` is a log field only, never returned), no new contract code, no migration, no change to `db/schema.sql` or `packages/contracts/`.
- **No re-fetch, re-poll or poll trigger at save time.** The save must not call `createMailSource` or `pollLoyaltyInbox`.
- **No other release rule.** No row is deleted because it is old, because it shares a registrable domain, or (address path) because the new address is a parent or child of its domain.
- **No deletion on removal, no deletion on an unchanged list**, and no restore of a deleted unknown row when an entry is later removed.
- **No edit to the 42c1 tests.** `apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts` and `apps/web/lib/domain/loyaltyInbox.test.ts` stay as they are and must pass.
- **Only `loyalty_inbox_unknown_senders` rows may be deleted.** No `DELETE` against `loyalty_inbox_messages` or any other table is added.
- **No public-suffix logic, no plus-address or dot normalisation** (42c1 non-goals stand).

## Contracts touched
None. No migration, no `db/schema.sql` change, no change under `packages/contracts/`, no gift-surface registry change (no route is added or re-classed; `patchMember` and `patchProgram` sit behind existing registered routes).

## Conventions this task must honor
- **Sign:** not applicable. No ledger amount, balance or currency figure is read, written or shown.
- **Rounding:** not applicable. The only number is the released-row count, a non-negative whole number.
- **Landscape + exclusions:** not applicable. No ledger row is read or written; the only tables touched are `loyalty_inbox_unknown_senders` (delete) and reads of `household_member_addresses` and `loyalty_sender_domains`. No file this task changes contains `FROM transactions` or `JOIN transactions`.
- **Null semantics:** no response field changes. An absent list (`forwardingAddresses` or `senderDomains` not sent) means the list is not replaced and nothing is released; it is never read as an empty list. An empty list replaces with nothing: removals only, so nothing is released. A save that releases zero rows logs `released` as the number 0, never null or absent.
- **Matching:** case-folded. Stored values are already lower-case; the submitted entry is lower-cased before it is stored. The sentinel `(unreadable)` is not a hostname, so the subdomain rule cannot match it, and the spec still requires it to be excluded explicitly so a future change to the matching code cannot expose it.
- **Dates:** no JS clock or date arithmetic in any line this task adds (none of `new Date(`, `Date.now(`, `toISOString`, `getTime(`, `setDate(`). Tests place dates with Postgres `CURRENT_DATE ± n`, as the 42c1 test does.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | A throwaway Postgres with the repo's migrations applied, URL in `$U`, whose database name passes `apps/web/lib/testDbGuard.setup.ts` | **yes** (the new test is a route-handler test, run under `vitest.integration.config.mts`, whose `include` has `app/api/v1/**/*.test.ts`) | the orchestrator's usual scratch DB for gates | `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyInbox.test.ts` exits 0 with `12 passed` on HEAD | ✅ 2026-12-15: `postgresql://localhost/b8_p42c5_throwaway`, migrations up, 12 passed |
| T2 | Live IMAP, Plaid, Anthropic, wall clock | **NO** | tests install the strict fake mail source as `loyaltyInbox.test.ts` does (`vi.mock('@/lib/loyaltyInboxSource')`; the fake exposes only `list`, `fetch`, `close`) | n/a | n/a |
| T3 | The dev database or the owner's ledger | **NO** | every row is seeded by the test and removed by it | n/a | n/a |
| T4 | `npx tsc --noEmit --incremental false -p apps/web` exits 0 on HEAD (this repo needs `--incremental false`) | **yes** | n/a | the command in #1, on a clean tree | ✅ exit 0 |
| T5 | Pure matcher suite passes on HEAD | **yes** | n/a | `cd apps/web && npx vitest run lib/domain/loyaltyInbox.test.ts` exits 0 | ✅ 4 passed |
| T6 | **Prerequisite the implementer must create:** `apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` (does not exist yet) | **yes** | `loyaltyInbox.test.ts` does not export its harness, and must not be edited. The new file carries its own copy of what it needs: the `vi.mock` of `@/lib/loyaltyInboxSource`, the strict fake, request helpers, `bootstrapOwner` / `resetAuth` from `../auth/secondUserTestKit`, and a `clearWorld` that removes only rows named with the prefix `ZQ42C5` plus the unknown-senders rows it created. Raw messages are built inline from fabricated headers; no new fixture directory | `test -f apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` | implementer creates |

## Acceptance commands
Run from the repo root. `$U` is the scratch DB URL of T1.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web` | exit 0, no output |
| 2 | `npx eslint apps/web/lib/loyaltyStore.ts apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` (plus any other file the diff touches) | exit 0, 0 errors; warnings no higher than on HEAD for these files |
| 3 | `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` | exit 0; `Tests  9 passed (9)`, naming `T42c5-R1` through `T42c5-R9` |
| 4 | `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyInbox.test.ts` | exit 0; `Tests  12 passed (12)` (42c1 regression guard, file unchanged) |
| 5 | `cd apps/web && npx vitest run lib/domain/loyaltyInbox.test.ts` | exit 0, all passed (matcher untouched) |
| 6 | `git diff --stat HEAD -- apps/web/lib/loyaltyInbox.ts apps/web/lib/domain/loyaltyInbox.ts apps/web/lib/loyaltyInboxSource.ts packages/contracts db migrations apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/lib/domain/loyaltyInbox.test.ts` | empty output (non-goals: collect, matcher, source, contracts, schema and 42c1 tests are not edited) |
| 7 | `grep -cE "log\.info\('loyalty (forwarding addresses|sender domains) replaced', \{ count: [A-Za-z.]+(, released: [A-Za-z.]+)? \}\)" apps/web/lib/loyaltyStore.ts` | `2`. Both log calls carry only whole-number fields; an address, domain or template interpolation in either call gives `1` or `0`. (If the implementer's formatting of the call differs but is count-only, the G2 checker adjusts the pattern, not the rule.) |
| 8a | `git diff HEAD -- apps/web/lib/loyaltyStore.ts \| grep -E '^\+.*(new Date\(|Date\.now\(|toISOString|getTime\(|setDate\()'` | no output |
| 8b | `grep -nE "new Date\(|Date\.now\(|toISOString|getTime\(|setDate\(" apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` | no output |
| 9 | `grep -nE "[0-9]+\.[0-9]{2}\b|\\$[0-9]" apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` | no output (no money-looking figure; AGENTS.md) |

Non-vacuity: a no-op or unmodified `patchMember`/`patchProgram` fails R1 and R2 (poll 2 stores nothing because the unknown row still makes the key known). A version that deletes every unknown row on every save fails R3, R4, R5, R6 and R9. Substring or parent matching fails R2, R3, R4. A missing `released` field fails R8. A version that polls or fetches at save time fails R7.

### The tests (all in `loyaltyUnknownRecheck.test.ts`; fabricated data; strict fake; rows named with prefix `ZQ42C5`)
A "poll" is the owner posting to `/api/v1/loyalty/inbox/poll` after installing a fake that lists the given messages (the fake lists them every time, as in the 42c1 test). The envelope `fromAddress` is what the poller judges first.

| Test id | What it does and asserts |
|---|---|
| **T42c5-R1** (address, end to end) | Program with sender domain `zq42c5-brand.test`; a member with NO forwarding address. The fake lists one manual forward with a `Message-ID`: a `multipart/mixed` message whose outer `From` is `zq42c5-anna@example.com`, carrying a `message/rfc822` attachment whose `From` is at `zq42c5-brand.test`. Poll 1: `unknown` 1, `stored` 0, the fake's `fetch` never called, one unknown-senders row with `domain = 'example.com'`. `PATCH /members/:id` with `forwardingAddresses: ['zq42c5-anna@example.com']`: 200, the row is gone. Poll 2: `stored` 1, `unknown` 0, `fetch` called once; one `loyalty_inbox_messages` row with `origin = 'attachment'`, `attribution = 'matched'`, `member_id` = the member; no unknown row for the key. Poll 3: `duplicates` 1, `stored` 0. |
| **T42c5-R2** (domain, end to end, equal and subdomain) | A member with an address; a program with no domain for the target. Fake lists two direct messages with distinct Message-IDs, from `zq42c5-a@zq42c5-newbrand.test` and `zq42c5-b@mail.zq42c5-newbrand.test`. Poll 1: `unknown` 2, nothing downloaded, two unknown rows. `PATCH /programs/:id` with `senderDomains: ['zq42c5-newbrand.test']`: 200, both rows gone. Poll 2: `stored` 2, `unknown` 0, both in `loyalty_inbox_messages` for that program with `sender_domain` as sent; zero unknown rows for them. |
| **T42c5-R3** (address negatives and exactness) | Seed unknown rows by a poll with envelope sender domains `example.com`, `mail.example.com`, `example.net`. Member M holds `zq42c5-anna@example.com` (seeded directly, so the rows exist while the address is already stored). (a) PATCH with the identical list: all three remain. (b) PATCH `[]`: all three remain. (c) PATCH `['zq42c5-anna@example.com']` again (re-add): exactly the `example.com` row is gone; `mail.example.com` and `example.net` remain. (d) Mirror: a fresh `example.com` row exists; a PATCH adding `zq42c5-x@mail.example.com` releases only the `mail.example.com` row, not `example.com`. (e) A second member PATCHes a list that includes an address another member holds, plus a new address at `example.net`: 409 `ADDRESS_TAKEN`, the `example.net` row remains. (f) PATCH with `displayName` only: nothing deleted. (g) After removal, PATCH `['ZQ42C5-Anna@Example.com']`: stored form is lower-case, the `example.com` row is released. |
| **T42c5-R4** (domain negatives and exactness) | Seed unknown rows by a poll with domains `zq42c5-d.test`, `a.zq42c5-d.test`, `notzq42c5-d.test`, `zq42c5-d.test.attacker.test`, `zq42c5-parent.test`, `zq42c5-other.test`. The program holds `zq42c5-d.test`. (a) PATCH the identical list: all six remain. (b) PATCH `[]`: all six remain. (c) PATCH `['zq42c5-d.test']` again: exactly `zq42c5-d.test` and `a.zq42c5-d.test` are gone; the other four remain. (d) PATCH adding `a.zq42c5-parent.test`: the `zq42c5-parent.test` row remains. (e) PATCH with a domain another program holds plus a fresh domain whose rows exist: 409 `DOMAIN_TAKEN`, the fresh domain's rows remain, the old list is unchanged. (f) PATCH with `name` only: nothing deleted. |
| **T42c5-R5** (sentinel) | One unknown row inserted directly with `domain = '(unreadable)'` and a fabricated 64-hex key; a second produced by a poll (envelope `fromAddress` null). Then one address save and one domain save, each releasing at least one normal row (asserted, so the test cannot pass by deleting nothing). After each save both sentinel rows remain (count 2). |
| **T42c5-R6** (unrelated rows untouched; no double count) | After a release as in R2, the remaining unknown rows have the same `md5` over `(dedupe_key, received_on, domain)` as before the save. Address path with `example.org`: a member address at `example.org` is added while two messages from `example.org` are unknown (one from `zq42c5-friend@example.org`, which is the new address, one from an unrelated `zq42c5-stranger@example.org`). Both rows are released (equal domain). Poll 2: the forward from the member is stored; the stranger's message is recorded unknown again, exactly one row for its key, poll `unknown` 1, and the overview `unknownSenderTotal` equals the number of distinct still-unknown keys. |
| **T42c5-R7** (no re-fetch at save time) | Clear the fake's call log immediately before a save that releases rows; it is still empty immediately after (no `list`, `fetch`, `close`), and `createMailSource` was not called by the save. |
| **T42c5-R8** (log carries at most a count) | Capture console lines as `loyaltyInbox.test.ts` does. Run one address save and one domain save that each release at least one row. Lines containing `replaced` exist; each carries `released` with the exact number released; no captured line of the whole test contains `zq42c5`, `example.com`, `example.net` or `example.org`. A save releasing zero rows logs `released` 0. |
| **T42c5-R9** (failed or refused save releases nothing) | PATCH `/members/999999999` and `/programs/999999999` with lists that would release rows: 404, no row deleted. A list the schema refuses (a repeated entry in one list, `INVALID_INPUT`) deletes nothing. |

## Negative controls
| # | Rule | Input that must be rejected or left alone | Asserted by |
|---|---|---|---|
| 1 | Address path is exact equality | row `mail.example.com` when an address at `example.com` is added; row `example.com` when an address at `mail.example.com` is added | #3 (R3c, R3d) |
| 2 | Domain path is equal-or-subdomain only | rows `notzq42c5-d.test`, `zq42c5-d.test.attacker.test`; parent row `zq42c5-parent.test` when `a.zq42c5-parent.test` is added | #3 (R4c, R4d) |
| 3 | Only newly added entries release | unchanged list, removal, empty list, a save without the list field | #3 (R3a, R3b, R3f; R4a, R4b, R4f) |
| 4 | Sentinel never deleted | a directly inserted and a poll-recorded `(unreadable)` row, on both paths | #3 (R5) |
| 5 | Same transaction | `ADDRESS_TAKEN`, `DOMAIN_TAKEN`, 404, `INVALID_INPUT` saves | #3 (R3e, R4e, R9) |
| 6 | Nothing re-fetched at save time | any `list`/`fetch`/`close` during a save | #3 (R7) |
| 7 | No address or domain in a log line | canary strings in any captured console line | #3 (R8), #7 |
| 8 | 42c1 behaviour unchanged | the 42c1 integration suite and matcher suite; untouched source files | #4, #5, #6 |

## Evidence required
- Output of acceptance #3 and #4 (test names, pass counts).
- Before/after: acceptance #3 run against HEAD's unmodified `loyaltyStore.ts` (source change stashed, new test file kept) fails at least R1, R2 (second-poll assertions) and R8 (missing `released`). Record the failing test ids in `EVIDENCE.md`.

## Failure modes to test
- Substring or parent matching on the address path (`mail.example.com` released by an address at `example.com`) — R3c, R3d.
- Substring matching on the domain path (`LIKE '%S'` releasing `notzq42c5-d.test`; `LIKE 'S%'` releasing `zq42c5-d.test.attacker.test`) — R4c.
- Unescaped `LIKE` wildcards. Hostnames contain neither `_` nor `%`, but the control rows in R4 carry hyphens and digits so a loose pattern shows.
- Sentinel released by a loose rule (for example one that deletes everything when the new entry's domain is empty) — R5.
- "Newly added" computed against the submitted list, so a no-op re-save releases everything — R3a, R4a. Or computed after the replace already inserted, so nothing is ever new — R1, R2.
- Delete outside the transaction, or before the unique-constraint failure, leaving rows deleted although the save was refused — R3e, R4e.
- Release on removal — R3b, R4b.
- Case: an upper-case submitted address releasing nothing because the compare ran before lower-casing — R3g.
- An absent list read as an empty list, or `null` read as `[]` — R3f, R4f.
- A released but still-unknown message counted twice, or its key left behind so it is never judged — R6.
- A save that triggers a poll or mail call — R7.
- A log line interpolating the address or the released domains — R8, #7.
- A `DELETE` against `loyalty_inbox_messages` or anything but unknown-senders — reviewer reads the diff; R1 asserts the stored row survives poll 3.
- Empty collections: zero released rows must succeed and log `released` 0 — R8.
- Day-boundary flake: all dates from Postgres `CURRENT_DATE ± n`, message times at noon UTC (the 42c1 `isoDay` pattern); no wall clock.

## Rollback
Revert the commit. No migration, no schema change, nothing the revert strands. Unknown-senders rows released while the change was live are not restored: each is a count-only record, and the next poll re-creates it if the message is still in the mailbox window and still unknown.
