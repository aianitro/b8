# P8-42c5 — Loyalty inbox: re-check "unknown sender" mail after the routing changes

**Origin:** owner, 2026-12-15, during the first live setup of the loyalty inbox (42c). Follow-up to
P8-42c1. Outside ROADMAP §5 as a step; a defect in 42c1's design.

**Tier: Light** (BUILD.md A8). Changes the behaviour of two store functions behind existing routes
(`patchMember`, `patchProgram` in `apps/web/lib/loyaltyStore.ts`). No contract, schema, migration,
money or outbound surface. Not UI-only, so not the tweak lane.

## What happened (orchestrator, from the server log and live tables, 2026-12-15)
- The owner forwarded one program email by hand from their own address, then pressed
  "Check inbox now" BEFORE registering that address as a member forwarding address.
- The poll saw an envelope sender that was neither a member address nor an allowlisted domain, so it
  recorded the message in `loyalty_inbox_unknown_senders` (domain only, keyed by `dedupe_key`) and
  never downloaded it.
- The owner then added the address. `patchMember` runs `reattributeInbox`, which only revisits
  STORED messages (`loyalty_inbox_messages`). The unknown-senders row stayed, and every later poll
  skipped the message as a duplicate (`collect` treats any key in either table as known). It would
  have stayed "unknown" until the 30-day purge.
- Fixed by hand by deleting the row; the next poll stored, attributed and read the message correctly.

The same trap exists for sender domains: mail from a program's domain that arrived before that domain
was added to the program's allowlist is stuck as unknown.

## Required behaviour
1. When a member's forwarding-address list is replaced and gains an address that was not on it, every
   retained `loyalty_inbox_unknown_senders` row whose `domain` equals that address's domain is
   deleted, in the same transaction, so the next poll judges those messages again.
2. When a program's sender-domain list is replaced and gains a domain, every retained unknown-senders
   row whose `domain` equals that domain or is a subdomain of it is deleted, in the same transaction.
   (Same equal-or-subdomain rule the poller uses; the spec fixes it exactly.)
3. Removing an address or domain, or saving an unchanged list, deletes nothing.
4. The `(unreadable)` sentinel row is never deleted by either path.
5. Nothing is re-fetched at save time: the next poll (daily job or "Check inbox now") does it. A
   re-judged message that is still unknown is simply recorded as unknown again; the count does not
   double (the row was deleted first).
6. The info log line for the replace gains, at most, a count of rows released; no domain or address
   in the log.

## Accepted trade
Deleting by domain also releases unrelated strangers' mail from the same domain (for example other
`gmail.com` senders). The next poll re-judges them from the envelope alone, without downloading, and
records them as unknown again. Cost: one extra envelope check each, once. Accepted.

## Out of scope
UI changes; any change to `collect`, `reattributeInbox`, the purge, or the overview shape.
