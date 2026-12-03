# NITS — P8-42h-loyalty-agent-tool

From REVIEW-1 (ACCEPT_WITH_NITS) and REVIEW-2 (cycle 1, ACCEPT_WITH_NITS), 2026-12-03.

- **N1–N5 — FIXED (A2, cycle 1).** Golden phrase collision; open-transfer filter trap; ceiling flag unpinned;
  sanitiser lookalikes and format characters; money-shaped literals in a tracked test.
- **N6** `apps/web/lib/domain/loyaltyAgent.ts:320-321` — an inactivity finding's due date minus the typed rule can
  reveal the date of the last stay or flight (the anchor), which partly undercuts D2's reason for excluding stays and
  flights. Spec-mandated by D1; owner decision whether to drop `dueOn` for inactivity.
- **N7** `apps/web/lib/domain/loyaltyAgent.ts:325`, `:342`, `apps/web/app/api/v1/chat/route.ts:408` — a filtered
  section inherits the loader's `hasMore`, so the model may say there is more for a program that has nothing more.
- **N8** `apps/web/lib/loyaltyAgent.ts:53-58` — `today` is read on its own pooled connection; at midnight `expired`
  can disagree with `daysLeft` for one call.
- Carried, not this task: `docs/agent-authorization.md:40` holds a two-decimal zero from an earlier task.

Process notes: two first-attempt mutation runs in cycle 1 did not count (a hook timeout, a mangled shell escape) and
were re-run; recorded in EVIDENCE. The eval harness's live run is not gated.
