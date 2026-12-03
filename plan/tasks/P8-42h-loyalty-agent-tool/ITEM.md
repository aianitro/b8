# P8-42h — Nights & miles: the agent tool

**Origin:** `plan/LOYALTY-ROADMAP.md` §3 (surfaces table: "Chat agent — one read-only tool: balances, instruments,
expiries, transfers — 42h"), §6 42h, §7 guardrails (member numbers never in the agent's context); ROADMAP.md §5
Phase 8 step 42h. The owner asked for it on 2026-12-03, after P8-42g (`d89e60f`). Five-agent pipeline.

**Scope (LOYALTY-ROADMAP §6):** one read-only tool, `get_loyalty_summary`, with member numbers masked in its output;
plus golden questions in `evals/golden/` with fabricated programs and figures.

## The request

1. **The tool.** Added to the chat route's tool list (`apps/web/app/api/v1/chat/route.ts`, alongside
   `get_budget_summary` and friends): balances per program and member, instruments (certificates and credits) with
   expiry, the 42g expiry findings, and transfers (open and complete). Read-only: no write, no proposal. It reuses the
   existing loaders (`loadLoyaltyOverview`, instruments, `loadLoyaltyExpiry`, `loadTransfers`), not new SQL, unless the
   spec finds a reason. The spec decides the input shape (none, or an optional program filter) and the output shape.
2. **What the model never sees.** No member number (not even masked digits beyond what §7 allows — the spec decides
   whether a masked suffix is useful or whether the number is omitted), no evidence key, reference, mail text,
   counterpart text, raw screenshot, or ledger row. If any field the tool returns is ledger-derived (the
   missing-certificate finding comes from the fee watch over `visibleTransactions(null)`), the spec states how it stays
   gift-safe for the asking viewer.
3. **Golden questions.** New entries in `evals/golden/` (the existing harness and its README rules): fabricated
   programs, members and figures (the directory documents that its figures are fabricated — AGENTS.md allows expected
   figures there and only there). The spec decides how many and what each checks (a balance question, an expiry
   question, a transfer question, a "what's my member number" refusal).
4. **System prompt.** Whatever line the chat's system prompt needs so the model uses the tool for loyalty questions —
   additive only.

## Constraints

- **Privacy and public repo (AGENTS.md, LOYALTY-ROADMAP §7).** No member number in the tool output, logs, or the
  model's context; fabricated `ZQ42H` data in tests; no money-looking figure outside `evals/golden/`.
- **Gift safety.** The chat route is an existing gift-checked surface; the spec states the tool's class and how the
  surface script and registry cover it (pin moves named with exact-diff checks).
- The model is faked in every test; no live Anthropic call in any gate. The eval harness is not run by the gates
  unless it can run offline.
- Existing chat tools, their schemas and their tests are unchanged except where the spec names a change with an
  exact-diff check (for example a tool-count or tool-name pin).
- Out of scope: any write tool; open nits of earlier tasks; flight charge matching.
