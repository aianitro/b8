# REVIEW-1 — P8-42h-loyalty-agent-tool
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-03, read-only)

30 hypotheses. Refuted: any member-number path (whitelist projection, no spreads, fixed error and log lines, trace and
body checked); any gift leak (certificate_missing via the fee watch over `visibleTransactions(null)`, no date, no
viewer, byte-equal for owner and giver); any write or new SQL beyond `SELECT CURRENT_DATE`; a 500 on loader failure;
non-additive route edit; vacuous hostile fixture or refusal; unsafe fixture re-run; caps before ordering.

## Nits
- N1 `evals/golden/questions.json:408-413`, `evals/golden/loyalty.sql:81`, `:83` — a forbidden phrase matches the
  fixture's own balances; a correct answer would score as a regression. → A2.2
- N2 `evals/golden/questions.json:382` — the open-transfer question invites a filter that hides the answer. → A2.2
- N3 `apps/web/lib/domain/loyaltyAgent.ts:380` — the ceiling's truncated flag is unpinned. → A2.3
- N4 `apps/web/lib/domain/loyaltyAgent.ts:153-155` — fullwidth brackets and Unicode format characters survive
  sanitisation. → A2.4
- N5 `apps/web/app/api/v1/chat/loyaltyTool.test.ts:285`, `:328`, `:362`, `:565`, `:568` — money-shaped two-decimal
  literals in a tracked test (AGENTS.md); command 7's pattern missed them. → A2.1
- N6 `apps/web/lib/domain/loyaltyAgent.ts:320-321` — inactivity due date minus the typed rule can reveal a past stay
  or flight date (spec-mandated by D1). Open; noted to the owner.
- N7 `loyaltyAgent.ts:325`, `:342`, `route.ts:408` — a filtered section inherits the loader's `hasMore`. Open.
- N8 `apps/web/lib/loyaltyAgent.ts:53-58` — `today` read on its own connection; a midnight disagreement is possible
  for one call. Open, negligible.
