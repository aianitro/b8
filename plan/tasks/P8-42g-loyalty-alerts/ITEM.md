# P8-42g — Nights & miles: speaking up (expiry rules, dashboard card, digest widget, push)

**Origin:** `plan/LOYALTY-ROADMAP.md` §3 (surfaces table: Dashboard, Daily digest, Push — all 42g), §6 42g, §7
guardrails (outbound allowlist amendment, member numbers never in mail or push); ROADMAP.md §5 Phase 8 step 42g.
The owner asked for it on 2026-12-02, after P8-42f (`ea4e9d8`). Five-agent pipeline.

**Exit criterion (LOYALTY-ROADMAP §6):** nothing expires without at least one notice a set number of days before.

## The request

1. **Expiry rules, evaluated daily.** Instrument expiry (certificates, credits with an expiry date) and inactivity
   expiry (from the program's rule and the last observed activity on the membership). The spec decides where the
   program's inactivity rule comes from (a typed per-program value, a fixed default, or none = no inactivity rule)
   and what counts as "activity" from what is already stored (observations, stays, segments, redemptions,
   transfers).
2. **Needs attention gains the expiry findings** on `/travel`. The existing panel's phrases, counts and schemas are
   pinned; the spec names every pin it moves with an exact-diff check, or adds the findings beside the panel.
3. **Dashboard card** that appears only when Needs attention is non-empty, and renders nothing otherwise.
4. **Daily digest widget**, same rule. **This needs a recorded amendment to the outbound allowlist**
   (`plan/tasks/P0.5-33-delivery-channel/DECISION.md`): the spec drafts the amendment text for the owner to approve
   at G0. It carries no balance, no point amount, no member number and no money figure — at most a program name, the
   kind of finding and a day count.
5. **Push** for expiry (and missing-certificate, if the spec finds it is already detected) to the member's own user;
   alerts about a non-user member's memberships go to the owner. At most one notice per finding per threshold, never
   repeated daily; a set lead time (spec proposes, owner confirms).

## Constraints

- **Privacy and public repo (LOYALTY-ROADMAP §7, AGENTS.md).** No member number in mail, push, logs or payloads;
  no balance or figure in the digest or push; fabricated `ZQ42G` data only; no money-looking figure anywhere.
- **Gift safety.** Any surface that touches the ledger reads it only through `visibleTransactions(null)`; any new
  route is registered in `giftSurfaceRegistry.ts` with its class and covered by the surface script. The dashboard and
  digest surfaces are existing, gift-checked surfaces — the spec states how the new card and widget stay within them.
- Existing push and digest infrastructure is reused, not rebuilt. Push and mail sends are faked in every test; no
  live Anthropic, mailbox, Plaid, push service or SMTP.
- 42c–42f behaviour unchanged except where the spec names the change with an exact-diff check on every pinned test
  it moves.
- Out of scope: the agent tool (42h); open nits of earlier tasks; flight charge matching.
