# REVIEW-1 — RT3-retirement-any-investment
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer

## Falsification log
| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | Picker query drops a NULL-subtype or empty-subtype account (`subtype IS NOT NULL`, `subtype = ...`, or a leftover JS filter). | Read `apps/web/lib/retirementStore.ts:113-122`. The WHERE is `type = 'investment' AND NOT is_liability` only. The `rows.map` is a pure field copy with no filter. The `isRetirementSubtype` import is gone (lines 67-74). | REFUTED |
| 2 | `NOT is_liability` was lost from one of the two queries during the simplification. | Read the store at lines 116-118 (picker) and 206-208 (write check). Both carry `NOT is_liability`. EVIDENCE mutants M1 and M2 each fail separately (M1 fails RT1-I10/RT3-I4/RT3-I6; M2 fails RT1-I5/RT3-I5/RT3-I6). | REFUTED |
| 3 | `is_liability` can be NULL, so `NOT is_liability` yields NULL and the two queries treat such an account differently. | Read `db/schema.sql:23`: `is_liability BOOLEAN NOT NULL DEFAULT FALSE`. | REFUTED |
| 4 | Once the JS filter is gone, the write check accepts a missing id or a repeated id, because the count no longer matches the request. | Read the store at lines 204-212. `found.length !== body.accountIds.length` still refuses. A repeated id is refused earlier by `RetirementSettingsRequestSchema` superRefine (`packages/contracts/retirement.ts:112-116`), so each eligible id yields exactly one row. RT3-I5 includes `zqrt3_missing`; RT1-I5 includes `zqrt1_missing`. | REFUTED |
| 5 | The picker order was lost or changed. | Store line 118 has `ORDER BY name, id`. RT3-I1 seeds names A/B/C/C/E/F out of id order, with a shared name "ZQRT3 C" for `zqrt3_k` and `zqrt3_null`, and asserts the exact order with the id tie-break. Mutant M4 is caught. | REFUTED |
| 6 | A type comparison was case-folded or loosened beyond the spec. | Both queries compare `type = 'investment'` exactly, with no lower() or ILIKE. | REFUTED |
| 7 | Eligibility gained a read-time re-check, against the non-goal. | `readAll` reads links with `SELECT account_id FROM retirement_accounts`, with no join to accounts. `linkedReadings` filters only through `retirement_accounts`. RT3-I6 asserts the link and its reading survive an `UPDATE ... is_liability = true`. | REFUTED |
| 8 | The form sends an id it no longer offers, so a save that should drop the link is refused instead. | `components/RetirementSettingsForm.tsx:99` sends `values.accountIds.filter((id) => offered.has(id))`, unchanged. The comment at lines 12-14 now says a link drops if its account "is no longer an investment account, or has become a liability", as the spec requires. | REFUTED |
| 9 | An old S1–S5 string still renders somewhere: route, page, form, view, chart, headlines, empty states or the edit dialog. | Read `route.ts:24` (S1), `app/retirement/page.tsx:51` (S2), the form at 152/154 (S3/S4), `retirementView.ts:128` (S5). Searched the retirement files and `RetirementEditButton.tsx` for `401k`, `IRA`, `Roth` and `retirement account`. Only comments, fixtures and negative test assertions match; no rendered string does. | REFUTED |
| 10 | The S6/S7 withdrawal wording (A0-1) is left half-renamed: the union type, the push, the chart `find` and the ReferenceLine value, or the form label. | `retirementView.ts:69` union and `:189` push both say `'Withdrawals'`. Chart `:48` find and `:74` value both say `'Withdrawals'`. Form `:132` says `First withdrawal at age`. Page header comment `:6` says "Withdrawals". The chart, view and page comments were updated too. | REFUTED |
| 11 | A leftover user-visible "401k" sits in a surface this diff does not touch. | `retirementProjection.ts:60` has the comment "(the 401k marker)"; it is a comment, not rendered, and the file is frozen by acceptance #6. `giftSurfaceRegistry.ts:176` says "the retirement accounts the picker offers"; also a comment only. | REFUTED (not user-visible; see NIT N1, N2) |
| 12 | The RT2 A0-1 citations (zero spend) were edited by mistake while the RT1 A0-1 references were cleaned. | `retirement.ts:72,203`, the form at `:19`, `retirement.test.ts:14,317,397` and `retirementUi.test.ts:311,438` all still cite RT2/GATES A0-1 with zero-spend meaning. | REFUTED |
| 13 | The two exports survive as a dead re-export or a stray import. | Searched the repo (outside node_modules, .next and plan) for `RETIREMENT_SUBTYPES` and `isRetirementSubtype`. The only hits are `packages/contracts/retirement.test.ts:167-168`, which are the RT3-C1 `in contract` string assertions that A1 filters. The contract file holds no declaration. | REFUTED |
| 14 | Acceptance #2 (as amended by A1) passes vacuously by filtering out a real reference. | The A1 filter `grep -v "in contract).toBe(false)"` only removes lines holding that exact assertion text. An import or use line cannot hold it. tsc (#1) independently catches an import of a deleted name. | REFUTED |
| 15 | Acceptance #3 is dodged: the old sentences stay in tests in a form the grep misses. | `retirementUi.test.ts:475-476` writes the old S3/S4 sentences as `\s+` regexes, and the test comment says this is done to keep #3's grep empty. These are negative assertions, so they fail if a sentence returns. The production files hold none of the old sentences (row 9). The gate's intent, old copy gone from the product, holds. | REFUTED (deliberate, the intent is preserved) |
| 16 | Acceptance #4 is met by test files alone, without the production strings. | EVIDENCE lists 6 files, including `route.ts`, `page.tsx`, the form and `retirementView.ts`. Each production string was confirmed by reading (row 9). | REFUTED |
| 17 | RT1/RT2 integration assertions were weakened beyond the permitted edits. | Read the current RT1-I5 (dep, liab with default subtype '401k', missing; title updated), RT1-I10 (expected five ids; checking and liability absent; every listed `type === 'investment'`), RT2-I6 (depository, message exactly S1) and RT2-I10 (`['zqrt2_brok','zqrt2_k']`). All match the spec. HEAD text could not be compared for the remaining cases (no shell). | INCONCLUSIVE (see below) |
| 18 | `retirementUi.test.ts` RT1/RT2 assertions changed beyond the A0-1 marker text and the S5 notice. | The current RT1-U1 lines 68-77, RT1-U4 line 123, RT1-U6 line 159, RT2-U6 line 388 and RT2-U10 line 452 carry `Withdrawals` / S5 as permitted. A full comparison against HEAD needs git. | INCONCLUSIVE (see below) |
| 19 | The negative controls in the RT3 tests depend on fixture defaults. | `ineligibleFive` sets type, subtype and liability explicitly for all five accounts (test lines 429-435). | REFUTED |
| 20 | RT3-I5 checks for "nothing written" only once, at the end. | Test line 499 compares `stored()` with the snapshot inside the loop, after each bad id. | REFUTED |
| 21 | The newly eligible accounts are summed differently: a missing reading counted as 0, or a float conversion. | The `linkedReadings` path is unchanged and uses `numericToCents` plus the shared `latestValuationByAccount`. RT3-I3 asserts the spec's fabricated cents, the null pair and the exact start. | REFUTED |
| 22 | The empty-string subtype `''` renders an empty grey span in the picker. | Form line 161 is `a.subtype ? <span> : null`; `''` is falsy, so no span renders. RT3-U2 covers the null case. | REFUTED |
| 23 | The diff exceeds its scope: a schema, migration, maths, new response field or label/badge. | No file under `migrations/` or `db/`, and no `retirementProjection.ts`. `RetirementAccountChoiceSchema` is unchanged. The form adds no badge. The chart file is in scope under A0-1. | REFUTED |
| 24 | A real-looking money figure was added to a fixture or comment. | The new values are the spec's fabricated ones with `zqrt3_` ids. No new figure appears in the comments. | REFUTED |
| 25 | A server/client boundary leak: the form or chart imports the store or db. | The form imports `@b8/contracts/retirement` (zod only) and `@/lib/retirementView` (pure). The chart imports only the view type and `chartColors`. Neither import changed. | REFUTED |
| 26 | A stale comment still cites the old subtype rule inside the declared diff. | Each rewritten header cites "RT3 D1, supersedes RT1 A0-1". The only remaining "fifteen" is the store's history clause, which is correct. | REFUTED |

## Findings

### [NIT] N1 apps/web/lib/giftSurfaceRegistry.ts:176 — comment still says "the retirement accounts the picker offers"
Outside the declared surface; not user-visible. Follow-up: "the investment accounts the picker offers".

### [NIT] N2 apps/web/lib/domain/retirementProjection.ts:60 — comment "(the 401k marker)" is stale after A0-1
Acceptance #6 freezes this file. Follow-up: one-word comment fix in a later task allowed to touch it.

### [NIT] N3 apps/web/app/retirement/page.tsx:51 — S2 is pinned only by acceptance #4's file count, no test assertion
Follow-up: source-scan assertion for `Pick the investment accounts to project`.

## Scope violations
- None. `components/charts/RetirementProjectionChart.tsx` is covered by GATES A0-1 (S6).

## Inconclusive — requires execution
- `git diff HEAD -- apps/web/app/api/v1/retirement/retirement.test.ts`: only RT1-I5, RT1-I10, RT2-I6, RT2-I10, header, `clear` changed; no `expect` removed elsewhere.
- `git diff HEAD -- apps/web/lib/retirementUi.test.ts`: only the `Withdrawals` swaps and the RT1-U4 S5 regex outside RT3 blocks.
