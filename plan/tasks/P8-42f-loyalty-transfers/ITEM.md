# P8-42f — Nights & miles: transfers between programs

**Origin:** `plan/LOYALTY-ROADMAP.md` §5 (`loyalty_transfers`), §6 42f, §7 guardrails, and the principle "a transfer is
one event with two evidenced sides, open until both are seen"; ROADMAP.md §5 Phase 8 step 42f. The owner asked for it
on 2026-12-02, after P8-42e2c (`86a1bc3`). Five-agent pipeline.

**Exit criterion (LOYALTY-ROADMAP §6):** a transfer shows both sides without anyone recording it, and one that goes
missing is flagged.

## The request

1. **Read both sides from the inbox.** A card-currency transfer-out confirmation (points leaving a card program) and
   an airline/hotel credit-in confirmation (points arriving) are each read from stored mail through the 42c pipeline
   (collect, store raw for a fixed time, read with Claude to a strict schema, clean pass), extracting only what is
   needed: programs, member-number suffix, amount out or in, the date, and any reference the mail prints. The spec
   decides whether this is a new read kind on an existing read or a read of its own, and how already-stored mail is
   handled.
2. **Pair them into one transfer.** A `loyalty_transfers` record (contract change and migration, through
   contract-guardian): from-membership, to-membership, amount out, amount in (they differ by ratio and any bonus),
   initiated on, completed on, and the evidence of each side. Pairing is by program pair, member, date window and a
   plausible ratio; an ambiguous pair is never guessed (the existing Needs-attention / hold patterns apply).
3. **Open and missing.** A side seen without its partner stays *open*; one open past the program pair's usual delay
   is a finding shown on `/travel` (Needs attention). The spec decides where the usual delay comes from (a fixed
   default per pair, typed, or both).
4. **Typed fallback.** A transfer can be typed by hand (path D); its emails supersede the typed fields when they
   arrive, as observations do.
5. **Balances.** The spec decides whether a completed transfer writes balance observations on either side or only
   records the event (observations remain the balance truth; no double counting with 42c's statement reads).

## Constraints

- **Privacy and public repo (LOYALTY-ROADMAP §7, AGENTS.md).** Member numbers masked as before; the read prompt asks
  for program fields only; no point amount, ratio or balance that reads as a real figure in code, comments,
  fixtures, tests, logs or commit messages; fabricated `ZQ42E` data only. Points are not money, but the same rule
  is applied.
- **No ledger read** unless the spec finds one essential (it should not be: transfers are loyalty-side events).
  Any new route is registered in `giftSurfaceRegistry.ts` with its class and covered by the surface script.
- 42c's reads, 42d's screenshot path and all 42e behaviour are unchanged except where the spec names the change with
  an exact-diff check on every pinned test it moves (route counts, response-name lists, response counts, the
  `<TravelBoard …/>` mount, `membershipView` / `MEMBERSHIP_VIEW_ROUTES`, `OK H1-H<n>`).
- Model faked in every test; no live Anthropic, mailbox or Plaid.
- Out of scope: alerts, digest and push (42g) beyond the on-page finding; the agent tool (42h); flight charge
  matching; the open nits of earlier tasks.
