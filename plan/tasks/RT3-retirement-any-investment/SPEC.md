# RT3-retirement-any-investment — Link any investment account to the retirement projection
**Roadmap item:** none (outside ROADMAP.md §5; owner request 2026-12-30, decisions D1-D2 in ITEM.md, treated as fixed). Builds on RT1 (`730cd19`) and RT2 (`f8388fc`, committed locally).
**Status:** DRAFT
**Author:** spec-writer

## Goal
/retirement may project any account whose type is `investment` and that is not a liability (`is_liability` false). That includes a brokerage, a stock plan, a 401k, an IRA, an account with no subtype and any future subtype. This SUPERSEDES RT1 owner decision A0-1, which limited the set to fifteen retirement subtypes.
- The picker (the `accounts` list in `GET /api/v1/retirement`, the page's empty-state form and the Edit dialog) offers exactly those accounts.
- `PUT /api/v1/retirement` accepts exactly those accounts. It still refuses any other account with `400 INVALID_INPUT`, nothing written and nothing echoed.
- A linked brokerage is shown and summed exactly like a 401k: no taxable or tax-advantaged label, no separate line, no per-account marking (D2).
- The two subtype exports leave the contract, because the picker's two queries are the only consumers of the old rule.
- The copy that described the linkable set as "retirement accounts" or "401k, IRA, Roth" now says "investment account" (list below).
- Projection math, stored settings, the migrations, the wire shapes and the routes are unchanged.

## Non-goals
- No migration, no `db/schema.sql` change, no new column. The database never checked subtypes.
- No change to `lib/domain/retirementProjection.ts`, `numericToCents`, the starting-value sum, the growth, spend or inflation maths, `RETIREMENT_DEFAULTS` or any RT1/RT2 headline.
- No account label, badge or marking of any kind (D2). Not taxable/tax-advantaged, not a "brokerage" tag. The picker keeps its existing grey subtype text next to the name, byte-for-byte; that text is not new, and it is simply absent when the subtype is null. No grouping or sorting change beyond the existing `ORDER BY name, id`.
- No tax logic, contributions or per-account growth rate.
- No change to the chart marker label `401k withdrawals` or to the form label `First 401k withdrawal at age`. They describe the withdrawal event, not the linkable set. Whether to rename them is an open question for the owner, not an implementer's choice here.
- No change to the retirement rule that eligibility is checked at WRITE time only. A linked account that later stops being eligible (its type changes, or it becomes a liability) stays linked and still counts until the next save, which drops it because the form no longer offers it. Do not add a read-time re-check.
- No new route, page, component, dialog or response field. No change to `RetirementAccountChoiceSchema` or any other schema.
- No real figures anywhere in the repo (AGENTS.md). Tests use fabricated `zqrt3_` account ids and round cents.
- The RT2 `A0-1` citations (zero spend) in `retirement.ts`, `RetirementSettingsForm.tsx`, `retirementProjection.ts`, tests and the RT2 migration refer to a different decision. Do not touch them.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| packages/contracts/retirement.ts | Delete `RETIREMENT_SUBTYPES` and `isRetirementSubtype`. Rewrite the header paragraph "WHICH ACCOUNTS MAY BE LINKED" and the doc comment on `RetirementAccountChoiceSchema`. No schema or wire shape changes. | export removal, no wire change; zero consumers outside the store and the contract's own test (Grep-verified; contract-guardian classifies) |
| packages/contracts/retirement.test.ts | Remove the three `RT1-C10` cases and the two imports. | n/a (test) |
| migrations, db/schema.sql | none | none |

## Conventions this task must honor
- **Sign:** nothing is negated. A reading is the stored `account_valuations.value`, converted to integer cents per account by the existing `numericToCents`, and summed as integers. An account with `is_liability` true carries a debt value, so it must never be offered or accepted, whatever its type or subtype. That filter is the sign guard: letting one in would subtract from the starting value or add a debt as an asset. The `NOT is_liability` predicate stays in both queries.
- **Rounding:** unchanged. Per-account integer cents, one sum, one rounding per projection point (RT1/RT2). This task adds no arithmetic.
- **Landscape + exclusions:** not applicable. The page reads `accounts`, `account_valuations` and the two retirement tables only, never `transactions`. No `landscape`, `hidden` or `exclude_from_budget` filter applies, and none is added. An account's landscape is irrelevant to eligibility.
- **Null semantics:** a linked account with no valuation row reports `valueCents: null, valuedAt: null`, never 0, and renders "—". This holds equally for a null-subtype or brokerage account. `subtype: null` is a first-class eligible value, and an account with no subtype must not be dropped by a filter written as `subtype IS NOT NULL` or `subtype = ...`. The picker label for such an account is just its name.

## The rule, precisely
Eligible means `type = 'investment'` AND `NOT is_liability`, whatever `subtype` is (any text, any case, empty, NULL). Both the picker query and the write-time check apply this and nothing else. There is no JS-side subtype filter left. `type` is compared exactly as it is today (`'investment'`), with no case folding added.

## Copy strings changed (old → new)
| # | File | Old | New |
|---|---|---|---|
| S1 | apps/web/app/api/v1/retirement/route.ts, `REFUSAL.ACCOUNT_NOT_ELIGIBLE` | `Only a 401k, IRA, Roth or other retirement investment account can be linked.` | `Only an investment account that is not a liability can be linked.` |
| S2 | apps/web/app/retirement/page.tsx, empty-state paragraph | `Pick the retirement accounts to project and when you were born.` | `Pick the investment accounts to project and when you were born.` (rest of the sentence unchanged) |
| S3 | apps/web/components/RetirementSettingsForm.tsx, fieldset legend | `Retirement accounts to project` | `Investment accounts to project` |
| S4 | same file, empty picker text | `No 401k, IRA or Roth account is on the Accounts page yet.` | `No investment account is on the Accounts page yet.` |
| S5 | apps/web/lib/retirementView.ts, notice when `start.linked === 0` | `No retirement account is linked yet, so there is nothing to project. Edit the settings to link one.` | `No investment account is linked yet, so there is nothing to project. Edit the settings to link one.` |

The assertion in `lib/retirementUi.test.ts` line ~119 (`/No retirement account is linked yet/`) changes with S5. The assertion in `retirement.test.ts` RT2-I6 changes with S1.

NOT changed on purpose: `401k withdrawals` (chart marker, `retirementView.ts` lines ~69 and ~189), `First 401k withdrawal at age` (form label), and the unrelated "Retirement" page title and nav.

Code comments that describe the old rule must be rewritten, not left stale:
- `retirement.ts`: the header paragraph, the `RETIREMENT_SUBTYPES` block (deleted), line ~2-3 "retirement accounts", and the `RetirementAccountChoiceSchema` doc.
- `retirementStore.ts`: header section "WHICH ACCOUNTS" and the `eligibleAccounts` / `saveRetirement` comments.
- `route.ts`: line ~7 header.
- `RetirementSettingsForm.tsx`: header lines ~4 and ~9, and the paragraph "ONLY THE OFFERED ACCOUNTS ARE SENT". That paragraph must say a link drops only if its account is no longer an investment account or has become a liability.
- `page.tsx`: line ~3.
- `retirement.test.ts` header lines 2-3.
- Each rewritten comment cites "RT3 D1, supersedes RT1 A0-1".

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | Highest migration is the RT2 one (this task adds none) | **yes** | n/a | `ls migrations \| sort \| tail -1` prints `1795200000000_retirement_drawdown.sql` | filled at G0 |
| T3 | Throwaway DB `b8_rt3_throwaway` exists with all migrations applied | **yes** | orchestrator creates it as for RT2 (`createdb`, then migrate to HEAD) | `psql postgresql://localhost/b8_rt3_throwaway -Atc "select to_regclass('retirement_accounts')"` prints `retirement_accounts` | filled at G0 |
| T4 | Integration config accepts that database name | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt3_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts; echo "exit=$?")` prints `exit=0` BEFORE the change (baseline) | filled at G0 |
| T5 | The three existing test files and the RT1/RT2 ids exist; no RT3 ids yet | **yes** | n/a | `grep -c "RT3-" apps/web/lib/retirementUi.test.ts packages/contracts/retirement.test.ts apps/web/app/api/v1/retirement/retirement.test.ts` prints three `:0` lines | filled at G0 |
| T6 | `apps/web/tsconfig.json` exists and `tsc` runs with `--incremental false` | **yes** | n/a | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` prints `exit=0` before the change | filled at G0 |
| T7 | No dataless iCloud placeholders under the touched files | **yes** | n/a | `find apps/web/lib apps/web/components apps/web/app/retirement apps/web/app/api/v1/retirement packages/contracts -flags +dataless \| wc -l` prints `0` | filled at G0 |
| T8 | Network access, a live Plaid call, a wall clock, the dev database | **NO** | no command may need any | n/a | n/a |

## Acceptance commands
Let `U=postgresql://localhost/b8_rt3_throwaway`. Test titles begin with their case id.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` (a leftover import of a deleted export fails here) |
| 2 | `grep -rnE "RETIREMENT_SUBTYPES\|isRetirementSubtype" apps packages --include='*.ts' --include='*.tsx' --exclude-dir=node_modules --exclude-dir=.next --exclude='* 2.*'; echo "exit=$?"` | no match lines, then `exit=1`. A stub that keeps the exports "unused" fails. |
| 3 | `grep -rnE "Only a 401k, IRA, Roth\|No 401k, IRA or Roth\|Retirement accounts to project\|Pick the retirement accounts\|No retirement account is linked" apps/web/app apps/web/components apps/web/lib packages/contracts --include='*.ts' --include='*.tsx' --exclude='* 2.*'; echo "exit=$?"` | no match lines, then `exit=1` (all five old strings gone, tests included) |
| 4 | `grep -rnoE "Only an investment account that is not a liability can be linked\.\|Pick the investment accounts to project\|Investment accounts to project\|No investment account is on the Accounts page yet\.\|No investment account is linked yet" apps/web/app apps/web/components apps/web/lib --include='*.ts' --include='*.tsx' --exclude='* 2.*' \| awk -F: '{print $1}' \| sort -u \| wc -l` | at least `5` distinct files (route.ts, page.tsx, RetirementSettingsForm.tsx, retirementView.ts, plus a test file asserting them) |
| 5 | `grep -c "401k withdrawals" apps/web/lib/retirementView.ts; grep -c "First 401k withdrawal at age" apps/web/components/RetirementSettingsForm.tsx` | `2` then `1` (withdrawal wording untouched, non-goal) |
| 6 | `git diff --name-only HEAD -- migrations db/schema.sql apps/web/lib/domain/retirementProjection.ts \| wc -l` | `0` (no migration, no schema, no math change) |
| 7 | `(cd apps/web && npx vitest run ../../packages/contracts/retirement.test.ts lib/retirementUi.test.ts lib/domain/retirementProjection.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt3-unit.txt \| grep -E "^ +Tests "; grep -oE "RT3-[CU][0-9]+" /tmp/rt3-unit.txt \| sort -u \| wc -l; grep -c "RT1-C10" /tmp/rt3-unit.txt)` | `Tests` line shows `passed`, no `failed`; RT3 unit-id count at least `3`; then `0` (the old subtype cases are gone) |
| 8 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt3_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/retirement/retirement.test.ts --reporter=verbose 2>&1 \| tee /tmp/rt3-int.txt \| grep -E "^ +Tests "; grep -oE "RT3-I[0-9]+" /tmp/rt3-int.txt \| sort -u \| wc -l; grep -oE "RT[12]-I[0-9]+" /tmp/rt3-int.txt \| sort -u \| wc -l)` | `Tests` line shows `passed`, no `failed`; RT3-I count at least `6`; RT1/RT2 integration id count at least `24` (they still run) |
| 9 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt3_throwaway npx vitest run --config vitest.integration.config.mts; echo "exit=$?")` | `exit=0`. Record, and nothing else tolerated: the seven `travelYear.test.ts` failures (H-PL4-a) |
| 10 | `npm test; echo "exit=$?"` | `exit=0`. Known unrelated flakes only if they reproduce on clean HEAD: `yearEndMoves.test.ts` on the 1st of a month, source-scan timeouts under load |
| 11 | `npx eslint apps/web/lib/retirementStore.ts apps/web/lib/retirementView.ts apps/web/lib/retirementUi.test.ts apps/web/app/api/v1/retirement apps/web/app/retirement apps/web/components/RetirementSettingsForm.tsx packages/contracts/retirement.ts packages/contracts/retirement.test.ts; echo "exit=$?"` | `exit=0` (slow; run in the background) |
| 12 | `npm run build; echo "exit=$?"` | `exit=0` |

Behaviour gates (all in #8): each asserts behaviour through the real handler, store and Postgres, over fabricated rows the test seeds itself.
- RT3-I1: positive picker. Seed `zqrt3_brok` (subtype `brokerage`), `zqrt3_stock` (`stock plan`), `zqrt3_null` (subtype null), `zqrt3_k` (`401k`), `zqrt3_ira` (`IRA`), and one with an empty-string subtype `zqrt3_empty` (`''`), all `investment`, not liability. `GET` lists all six, in `name, id` order, each with its stored `subtype` (null stays null).
- RT3-I2: positive write. `PUT` with `[zqrt3_brok, zqrt3_stock, zqrt3_null]` answers 200. `settings.accountIds` equals the sorted three. A stored-links query returns the same three.
- RT3-I3: unchanged sum. Give `zqrt3_brok` readings `2000.00` at `2026-11-30T12:00:00Z` and `1000.00` at `2026-10-01T12:00:00Z` (the older inserted second), give `zqrt3_stock` `500.50`, and give `zqrt3_null` no reading. The answer's readings are `200000`, `50050` and `{valueCents: null, valuedAt: null}`. `startingValue(readings).startCents` is exactly `250050`. This proves latest-wins and null-not-zero for the newly eligible accounts.
- RT3-I4 is the negative control for the picker, with no seed field left to chance. Seed `zqrt3_dep` (type `depository`, subtype `401k`), `zqrt3_depnull` (`depository`, null), `zqrt3_lib_k` (investment, `is_liability` true, subtype `401k`), `zqrt3_lib_null` (investment, liability, null) and `zqrt3_lib_brok` (investment, liability, `brokerage`). `GET` lists none of the five. Every listed account has `type === 'investment'`. A liability with a retirement subtype is absent, so deleting `NOT is_liability` fails this.
- RT3-I5 is the negative control for the write. First save a valid link set (`zqrt3_brok`) and snapshot both tables. Then, for each of the five accounts above and a missing id, `PUT` `[zqrt3_brok, bad]` with a changed `growthBp`. Each answers 400 `INVALID_INPUT` with message exactly S1. The response text does not contain the bad id. The tables are byte-identical to the snapshot (atomic, nothing written). The Set of messages has size 1.
- RT3-I6: a stored link survives a later type change. Link `zqrt3_brok`, then `UPDATE accounts SET is_liability = true`. `GET` still lists it in `settings.accountIds` and its reading, and the picker no longer offers it. A `PUT` echoing the old id is refused; a `PUT` without it drops the link.

Unit gates (#7):
- RT3-C1 (contract test): the module exports neither name (`import * as c from './retirement'`, then `'RETIREMENT_SUBTYPES' in c` and `'isRetirementSubtype' in c` are both false). `RetirementAccountChoiceSchema` still parses `{id, name, type: 'investment', subtype: null}` and `{..., subtype: 'brokerage'}`.
- RT3-U1 (`retirementUi.test.ts`, source-scan style like RT1-U1): the form source contains S3 and S4 and none of their old strings. `retirementView` with zero linked accounts yields a notice matching `/No investment account is linked yet/` and not `/retirement account/`.
- RT3-U2: the form still renders a picker row for an account with `subtype: null` (`a.subtype ? <span> : null` behaviour unchanged).

Existing tests that encode the superseded rule must change, and no others may weaken:
- `RT1-C10` (three cases): removed with the exports.
- `RT1-I5`: `zqrt1_brok`, `zqrt1_stock` and `zqrt1_null` leave the refused list. `zqrt1_dep`, `zqrt1_liab` and `zqrt1_missing` stay. The title is updated. RT3-I5 carries the strengthened negative cases.
- `RT1-I10`: the expected list becomes `zqrt1_brok`, `zqrt1_i`, `zqrt1_k`, `zqrt1_null`, `zqrt1_stock`. Checking and liability stay absent. The title is updated.
- `RT2-I6`: the ineligible account becomes a depository account, and the message is S1.
- `RT2-I10`: `zqrt2_brok` is now offered, so the list assertion becomes `['zqrt2_brok', 'zqrt2_k']`, and the title no longer says "only eligible".
- Any other change to an RT1/RT2 assertion is a defect.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | A liability is never linkable, whatever its subtype | investment account with `is_liability` true and subtype `401k`, null, or `brokerage` | RT3-I4 (picker), RT3-I5 (write); acceptance #8 |
| 2 | Only type `investment` | depository account with subtype `401k`, and one with null | RT3-I4, RT3-I5; acceptance #8 |
| 3 | A refusal writes nothing and echoes nothing | mixed save of one valid and one bad id | RT3-I5 (tables unchanged, no id in text); acceptance #8 |
| 4 | The old rule's strings and exports are gone | `RETIREMENT_SUBTYPES`, `isRetirementSubtype`, the five old sentences | acceptance #2, #3 |
| 5 | The withdrawal wording is not renamed (non-goal) | `401k withdrawals` marker and `First 401k withdrawal at age` label removed or edited | acceptance #5 |
| 6 | No migration, schema or maths change | any diff in `migrations/`, `db/schema.sql`, `retirementProjection.ts` | acceptance #6 |
| 7 | No-reading account is "—", never 0 | linked `zqrt3_null` with no valuation | RT3-I3 |
| 8 | Eligibility is not read-time | a linked account later made a liability keeps its link until the next save | RT3-I6 |

## Evidence required
- The `/tmp/rt3-unit.txt` and `/tmp/rt3-int.txt` verbose outputs from acceptance #7 and #8, with the RT3 ids listed.
- The output of acceptance #2 and #3 pasted verbatim (empty plus `exit=1`).
- A one-paragraph before/after of the picker over the fabricated seed from RT3-I1: before the change it lists two accounts (`zqrt3_k`, `zqrt3_ira`), after it lists six.
- `git diff --stat HEAD` pasted, showing no file under `migrations/` or `db/schema.sql`.

## Failure modes to test
- A subtype filter rewritten to `subtype IS NOT NULL`, or compared with `=`, which silently drops the null-subtype account (RT3-I1, I2).
- `NOT is_liability` deleted from either query while simplifying the SQL. The picker and the write check are two separate queries (store lines ~108 and ~195), so one can be fixed and the other missed (RT3-I4 versus I5).
- The write check's row count compared to `accountIds.length` after the JS filter is removed. An account listed twice, or a missing id, must still give `found.length !== body.accountIds.length`, and the missing-id case must refuse (RT3-I5).
- The refusal sentence changed in `route.ts` but a test or the form still holds the old one; or the form shows a hard-coded sentence instead of the server's.
- A deleted export left behind as a dead re-export, a stale `* 2.ts` iCloud copy that still imports it, or a stray import in a test (acceptance #1, #2).
- A newly eligible account that has no valuation row summed as 0, or an account with only a ledger running balance read as a balance (RT3-I3).
- Float: a brokerage reading like `500.50` converted by multiply-by-100 instead of the exact text parse; the sum would be off by one cent.
- The `RT2 A0-1` comments edited by mistake while cleaning the `A0-1` references for RT1.
- The "ONLY THE OFFERED ACCOUNTS ARE SENT" behaviour changed: the form must still send only offered ids, so a link to a now-liability account is dropped on save, never sent and refused.
- Picker ordering changed (`ORDER BY name, id` lost when the JS filter is removed).
- Under load, source-scan tests time out at 5 s (known, not this task's fault); re-run before calling a failure real.

## Rollback
Revert the commit (`git revert <sha>`). There is no migration and no data written by the code change, so nothing needs restoring. Any brokerage or null-subtype accounts the owner linked in the meantime stay in `retirement_accounts`. After a revert they are still summed (the check is write-time only) but are not offered, and the next save from the form drops them. This is acceptable and needs no repair.
