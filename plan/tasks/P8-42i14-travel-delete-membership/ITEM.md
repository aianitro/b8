# P8-42i14 — Nights & miles: delete a membership

**Origin:** owner, 2026-12-10, on the live /travel (`bc43762`): "add delete option for a particular membership".
Owner decisions (asked 2026-12-10):
- **What goes:** "Its own data; refuse if trips" — deleting a membership removes it with its balance readings
  (observations), its certificates and credits (instruments), its earn rates and its elite target. If any hotel stay,
  flight segment, point transfer, mail reading (inbox, booking or flight reads) or redemption points at it, the delete is
  refused with a message and nothing changes.
- **Placement:** "Trash icon in the row" — a muted trash icon at the end of each Balances row, after the camera; it opens
  a confirm dialog naming the membership and what goes with it, with Cancel and Delete; "This cannot be undone."

There is no DELETE for memberships today (`app/api/v1/loyalty/memberships/[id]/route.ts` has PATCH only). The
refusal codes are enumerated in `packages/contracts/loyalty.ts` (e.g. `MEMBERSHIP_EXISTS`), so a new code is a
contract change (BUILD.md: contract-guardian, G1).

## Required behaviour
1. **Contract (G1):** a new loyalty refusal code for "membership still referenced", 409 (name chosen by the guardian,
   e.g. `MEMBERSHIP_IN_USE`), documented beside the others with what references count. No migration: no schema change.
   If the guardian finds a schema change unavoidable (e.g. an FK that blocks deletion of a child row), stop and report.
2. **Route:** `DELETE /api/v1/loyalty/memberships/[id]` — write scope (a read-scope token is 403
   `INSUFFICIENT_SCOPE`), unknown id 404 `NOT_FOUND`, referenced 409 with the new code and no change, otherwise 200/204
   and, in ONE transaction: delete the membership's observations, instruments, earn rules, elite targets (the last two
   already cascade) and the membership row. Every reference that refuses: `loyalty_stays`, `loyalty_segments`,
   `loyalty_transfers` (either side), `loyalty_inbox_reads`, `loyalty_inbox_booking_reads`,
   `loyalty_inbox_flight_reads`, redemptions that reach it (via its stays/segments or a program/membership column —
   the spec/guardian confirms from `db/schema.sql`), and any other FK found in `db/schema.sql` pointing at
   `loyalty_memberships` or at its observations/instruments. A concurrent insert of a reference between the check and
   the delete must not leave a dangling row (the FK refuses; the route maps it to the 409, never a 500).
   The member (person) and the program are never deleted. A linked card is simply released (the row is gone).
3. **Logging:** one structured log line like the other loyalty writes (`loyalty membership deleted`, count only —
   no names, numbers or ids of people beyond what existing log lines carry).
4. **UI:** a trash icon button at the end of every Balances row (after the camera; desktop and phone; muted gray,
   red on hover; ≥ 32 px target; `aria-label="Delete <program> · <member>"`). It opens a native `<dialog>` (same pattern
   as the card/certificate popups) titled `Delete <program> · <member>?` with: the counts it will remove
   (`N balance readings`, `N certificates`), `This cannot be undone.`, Cancel (default focus) and a red Delete. Delete
   sends the DELETE; on success the dialog closes and the page refreshes (row gone); on the 409 the dialog stays open
   and shows the server's message; while sending, both buttons are disabled.
5. **Gift safety:** /travel stays `numeric-only`; the new route is a loyalty write like PATCH (registry/H-script
   coverage as the existing write routes have; if the gift-surface script enumerates loyalty write routes, add it).

## Acceptance (orchestrator runs; bash, repo root)
tsc · lint ≤5 warnings · `npm test` (state new counts) · integration suite `0 N 0` with N stated, including a new
integration test file for the route that proves, against real Postgres: delete with readings + certificates + earn
rule + elite target removes all of them and only them (other memberships' rows untouched, person and program kept);
each refusing reference (stay, segment, transfer out side, transfer in side, inbox read, booking read, flight read,
redemption) → 409 + nothing deleted; unknown id 404; read-scope 403; a second delete of the same id 404 ·
build · `node --check` the gift-surface script and a live run · P8-42i `#10` four OK lines.
Unit: the dialog markup (closed by default, counts, labels, Cancel default focus) and the client handler (sends
`DELETE` to the exact path, nothing on Cancel, keeps the dialog open with the message on 409).
Mutations (applied, failed, reverted, in EVIDENCE.md): delete without the transaction (partial delete on a forced
failure); one refusing reference skipped; observations left behind; read scope allowed; the dialog deleting on Cancel.
Browser (scratch DB): delete a membership with readings and a certificate (row gone, DB rows gone); attempt on one with
a stay (409 message in the dialog, nothing gone); Cancel sends nothing; screenshots at 1470x900 and 390x844 of the
dialog; no horizontal scroll; no hydration warning.
G3: adversarial review before G4 (it deletes data).

## Constraints
No migration. No member or program deletion. Fabricated data only; no figures in tracked files.
