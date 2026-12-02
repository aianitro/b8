# P8-42e2 — Nights & miles: stays matched to charges, award bookings as redemptions, elite progress

**Origin:** `plan/LOYALTY-ROADMAP.md` §6 42e, §7 guardrails; ROADMAP.md §5 Phase 8 step 42e; the 42e2 half of the
split recorded in `plan/tasks/P8-42e1-loyalty-stays/ITEM.md`. The owner asked for it on 2026-12-01, after P8-42e1c
(`b539a15`). Five-agent pipeline.

**42e's exit criterion, which 42e2 finishes:** this year's nights per program are right without anyone counting
them, and every award booking appears as a redemption.

## The request

1. **A stay matched to its ledger charge.** A hotel stay (42e1) is linked to the ledger transaction that paid for
   it, when one can be found with confidence; a match that cannot be made with confidence is left unmatched or
   offered for one-tap confirmation, never guessed. The spec decides the matching rule (merchant, dates window,
   membership's linked card from 42b, ...), whether flight segments are matched too, and how a match is undone.
   This is the first loyalty step that reads the ledger, so it is gift-sensitive: the spec decides what `/travel`
   may show from the ledger and whether its gift class changes, and any new route is registered and covered by
   the surface script.
2. **Award bookings become redemptions.** A stay or flight whose booking was paid with points or a certificate
   (the 42e1/42e1b `award` flag) becomes a **redemption** record: which membership, which booking, and, when a
   certificate or companion fare from 42b paid for it, that instrument is marked used. The displaced cash price is
   taken from the confirmation where printed; otherwise offered as a one-tap screenshot of the cash rate (42d's
   path); otherwise left empty. A cancelled booking's redemption follows its booking.
3. **Elite progress where the program reports a target.** Per hotel membership, this year's counted nights (42e1)
   against a target, only where the program states one (from mail, a screenshot or a typed value — the spec
   decides); no target, no progress shown. No program-specific qualifying rules beyond what 42e1 counts.

## Constraints

- **Privacy and public repo (LOYALTY-ROADMAP §7, AGENTS.md).** Confirmation codes and member numbers stay masked
  as in 42e1. A cash price is a money figure: stored and shown for the owner, never in logs, push, mail, the
  agent's context, commit messages, comments, fixtures or tests as a real-looking figure. Fabricated `ZQ42E` data
  only; `.test`/`example.*` domains.
- **Ledger reads** go through the existing visibility rules (`visibleTransactions` / gift handling); no new path
  around them. No ledger row is written or changed.
- 42c's reads, 42d's screenshot path and 42e1/42e1b/42e1c behaviour are unchanged except where the spec names the
  change with an exact-diff check on any pinned test.
- **Sizing.** 42e2 holds three separable pieces. If the spec judges it larger than one task, it proposes a split
  (as 42e1 did) and the owner decides.
- Out of scope: transfers (42f); alerts and digest (42g); the agent tool (42h); the open nits of 42e1, 42e1b and
  42e1c unless the spec finds one blocks this work.
