# P8-42i14 — CONTRACT.md (contract-guardian, G1)

**STATUS: APPLIED (2026-12-10).** The first attempt was blocked by `scope-guard` because no contract
lease was open. The orchestrator then opened the lease, and the three edits below were applied
verbatim to `packages/contracts/loyalty.ts`. The orchestrator accepted the three judgement calls:
`loyalty_redemptions.instrument_id` refuses the delete; the `observation_id` check is part of the
refusal; alert notices are left alone. The orchestrator's `grep -rln` over `migrations/` found no FK
to these tables beyond `db/schema.sql` (the newest migration is `1793700000000_loyalty_alerts`).

Test pins updated in `packages/contracts/loyalty.test.ts`: the three exact-list assertions now include
`MEMBERSHIP_IN_USE`. They are T42b2-U3 (around line 408), the P8-42c1 response test (around line 529)
and T42c2-U1 (around line 644). G1 found the third one: its first run failed with "expected [
'ADDRESS_TAKEN', …(12) ] to deeply equal [ 'ADDRESS_TAKEN', …(11) ]". The file ends at line 655, and
these are the only exact pins in it. The six pins under `apps/web/lib/*.test.ts` and
`apps/web/app/api/v1/loyalty/loyaltyResponses.ts` are implementation and belong to the implementer.
The T42b-U3 loop at line 233 is left as written. It only checks that each listed code parses, which
stays true, and it pins no complete list. tsc and the contract tests are the orchestrator's to run at G1.

## Change class

**Additive** (BUILD.md §9.2, "New enum-ish value"): one value, `MEMBERSHIP_IN_USE`, appended to
`LoyaltyErrorCodeSchema`, plus comments. No request or response schema is added. Consumers that switch
on `LoyaltyErrorCode` must keep a default branch, as for every enum in this package.

## No migration

None is needed. Every foreign key involved either refuses the delete, which is what the owner wants for
trip and mail data, or can be satisfied by deleting rows in order inside one transaction. Observations
and instruments have no ON DELETE action, so the route deletes them explicitly before the membership.
No FK blocks deleting a child the owner wants gone, except through a reference the owner already listed
as refusing (see the table). `db/schema.sql` and `migrations/` are untouched.

## The diff (to apply verbatim once the lease is open)

1. `LoyaltyErrorCodeSchema`: append `'MEMBERSHIP_IN_USE',` after `'ITEM_RESOLVED',`.
2. The error-code comment block above it: append after the `ITEM_RESOLVED` entry:

```
 *   `MEMBERSHIP_IN_USE`        409 — (P8-42i14) a membership DELETE refused because something the
 *                                    delete must not take with it still points at the membership.
 *                                    Nothing changed. Exactly these references refuse, whatever
 *                                    their state (a cancelled stay or leg, a dismissed transfer and
 *                                    a settled or ignored read all count):
 *                                      - a `loyalty_stays` row on the membership;
 *                                      - a `loyalty_segments` row on the membership;
 *                                      - a `loyalty_transfers` row with the membership on EITHER
 *                                        side (`out_membership_id` or `in_membership_id`);
 *                                      - a `loyalty_inbox_reads` row whose `membership_id` is the
 *                                        membership OR whose `observation_id` is one of its
 *                                        observations;
 *                                      - a `loyalty_inbox_booking_reads` or
 *                                        `loyalty_inbox_flight_reads` row whose `membership_id` is
 *                                        the membership;
 *                                      - a `loyalty_redemptions` row whose `instrument_id` is one of
 *                                        its instruments. (A redemption of one of its stays or
 *                                        flight bookings already refuses through that stay or leg.)
 *                                    What the delete DOES take, in one transaction, is the
 *                                    membership's own data: its observations, its instruments, its
 *                                    earn rules and its elite target. The member and the program
 *                                    are never deleted; a linked card is released with the row. A
 *                                    reference that lands between the check and the delete is
 *                                    refused by its foreign key and answered with this code, never
 *                                    a 500. The message names the kind of reference only, never a
 *                                    code, number, name or id.
```

3. The file-header lines 43–44 ("There is no route that updates or deletes an observation, and none
   that deletes a member, a program, a membership or an instrument. ...") become false. Replace them with:

```
// (P8-42i14) deleting a membership adds one more route, so there are twenty-nine endpoints in all;
// it answers 204 with no body, so it has no response schema, and it takes no request body:
//
//   DELETE /api/v1/loyalty/memberships/[id]               —                                → 204 (no body); 409 `MEMBERSHIP_IN_USE`
//
// There is no route that updates or deletes an observation by itself, and none that deletes a
// member, a program or an instrument by itself. An edited balance is a POST of a new observation.
// The one way an observation or an instrument goes is with its membership, through the DELETE above.
```

## Response shape: 204, no schema

The success answer is **204 No Content with no body**. No request schema (DELETE carries no body) and
no response schema. Why: the page only closes the dialog and refreshes, so a body would carry nothing
the client uses. A `{ deleted: true }` body would add a schema whose only value is a constant. Refusals
use the existing error envelope: 400 `INVALID_INPUT` for a malformed id (`LoyaltyIdParamSchema`), 403
`INSUFFICIENT_SCOPE`, 404 `NOT_FOUND`, and 409 `MEMBERSHIP_IN_USE`.

## Every reference to the membership, its observations and its instruments

Read from `db/schema.sql` (loyalty section, through the 42g alerts tables), 2026-12-10.

### → `loyalty_memberships(id)`

| Table.column | FK ON DELETE | Class |
|---|---|---|
| `loyalty_observations.membership_id` | none (NO ACTION) | **deleted with the membership**: the route deletes these rows explicitly, before the membership |
| `loyalty_instruments.membership_id` | none (NO ACTION) | **deleted with the membership**: explicit delete, before the membership (after the redemption check below) |
| `loyalty_earn_rules.membership_id` | CASCADE | **deleted with the membership** (cascade) |
| `loyalty_elite_targets.membership_id` | CASCADE | **deleted with the membership** (cascade) |
| `loyalty_stays (membership_id, program_id)` → `loyalty_memberships (id, program_id)` | none | **refuses** |
| `loyalty_segments (membership_id, program_id)` → same | none | **refuses** |
| `loyalty_transfers (out_membership_id, out_program_id)` → same | none | **refuses** |
| `loyalty_transfers (in_membership_id, in_program_id)` → same | none | **refuses** |
| `loyalty_inbox_reads.membership_id` | none | **refuses** |
| `loyalty_inbox_booking_reads.membership_id` | none | **refuses** |
| `loyalty_inbox_flight_reads.membership_id` | none | **refuses** |

Not references, and therefore not checked: `loyalty_inbox_transfer_reads` has no membership column.
`loyalty_inbox_not_mine` and `loyalty_inbox_messages` reference programs and members only.
`loyalty_redemptions` has no membership column (its membership is its stay's or its legs').
`loyalty_memberships.card_account_id` points *from* the membership to `accounts`, so the card is
released when the row goes and nothing else happens to it.

### → `loyalty_observations(id)`

| Table.column | FK ON DELETE | Class |
|---|---|---|
| `loyalty_inbox_reads.observation_id` | none (NO ACTION) | **refuses**. This is the one FK that would block deleting a child the owner wants gone. It is covered because the owner listed inbox reads as refusing. The check must include `observation_id IN (this membership's observations)`, not only `membership_id = $1`: the schema does not force a read's `membership_id` to equal its observation's membership. |

### → `loyalty_instruments(id)`

| Table.column | FK ON DELETE | Class |
|---|---|---|
| `loyalty_redemptions.instrument_id` | SET NULL | **refuses (guardian decision, flagged)**. Left to the FK, deleting the instrument would silently null the "paid with" link on a redemption. The owner said a redemption that points at the membership refuses, so this counts. A redemption of the membership's own stay or flight booking already refuses through that stay or leg. The case this adds is a redemption on another membership's booking that holds one of this membership's instruments. The routes do not allow that (D5, same membership), but raw SQL can create it. |

### Transitive references (no action needed)

These are reached only through rows that already refuse: `loyalty_redemptions.stay_id` → stays
(CASCADE), `loyalty_stay_charges.stay_id` and `loyalty_stay_charge_rejections.stay_id` → stays
(CASCADE), `loyalty_inbox_booking_reads.stay_id` → stays (none). A flight redemption is removed by
trigger only when its last leg is deleted. Legs refuse, so this never fires from this route.

### Non-FK id references (reported, not acted on)

`loyalty_alert_notices.subject_id` holds a membership id (`inactivity`, `certificate_missing`) or an
instrument id (`instrument_expiry`). It is deliberately not an FK. Its rows outlive the delete and are
inert: SERIAL ids are never reused, so they can never suppress a notice for another subject. The daily
step purges them by `due_on`. The owner did not list them, and the delete leaves them alone.

## Notes for the spec and the implementer (not contract)

- **Lock first.** Run `SELECT 1 FROM loyalty_memberships WHERE id = $1 FOR UPDATE`, answering 404
  when no row comes back, before the refusal checks. Every child insert's FK check takes FOR KEY SHARE
  on this row, so the lock makes a concurrent stay, observation or instrument insert wait until the
  delete commits, and its FK then fails. Without the lock, an observation inserted after the
  observations DELETE ran would make the membership DELETE fail with 23503. The route would then answer
  `MEMBERSHIP_IN_USE` for a reading, which is the wrong reason. Keep the 23503 → 409 mapping anyway, as
  the backstop the brief requires.
- **Order inside the transaction:** lock → refusal checks → `DELETE FROM loyalty_observations` →
  `DELETE FROM loyalty_instruments` → `DELETE FROM loyalty_memberships` (earn rules and elite target
  cascade).
- No backfill or data correction is needed, so no CSV backup applies.
