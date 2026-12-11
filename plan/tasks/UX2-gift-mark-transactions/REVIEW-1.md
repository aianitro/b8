# REVIEW-1 — UX2-gift-mark-transactions
**Verdict:** ACCEPT_WITH_NITS (adversarial-reviewer; 18 hypotheses, 17 refuted, 1 inconclusive → resolved by the orchestrator)

Refuted, with file:line evidence in the reviewer's log: the giver test is `g.giver_user_id = <viewer>::int` and a NULL
viewer yields no hold (`giftReadPath.ts:110-117`); `reveal_date > CURRENT_DATE` in the same statement as the mask, with
boundaries proven by H24; at most one link per transaction (`gift_transactions.transaction_id` PRIMARY KEY), so the scalar
subquery neither errors nor duplicates; non-giver rows carry no `gift_hold` key (`page.tsx:238`), tamper T1 fails H24
and the golden; no other client sink gets the row object; `giftHoldSql`/`GiftHoldMark`/`TransactionTable` are used only
by /transactions; search/filter WHERE unchanged; normalization hides nothing in this diff; the dump option is inert when
unset and never runs in the app; the page is `force-dynamic` and the service worker never caches authenticated pages;
no new log line; names escaped with a blank-name fallback; no added text node on the phone, no overflow; the wiring tests
fail without the implementation; H24 checks the recipient's and third viewer's HTML and RSC; `import type` only across
the server/client boundary; cancelled/choose gifts are marked exactly where the recipient sees a mask.

## Nits
- **N1** `lib/giftReadPath.ts:90` declares a `GiftHold` type that differs from `lib/domain/giftMask.ts:50`'s `GiftHold`; rename (e.g. `GiverHoldView`).
- **N2** `GiftHoldMark.tsx:13` trims the display name (spec wording says the exact name); harmless, untested.
- **N3** `normalize.mjs` R5 regex is broader than flight references; anchor it for future golden diffs.
- **N4** The mark sits inside the detail button, so it joins the button's accessible name for the giver; record as intended.

## Inconclusive → resolved
Served giver HTML from the orchestrator's G2 dump: 2 `<svg … aria-label="Hidden from …">` marks (= the giver's 2 held
rows), 0 carry `aria-hidden`.
