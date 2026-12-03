# CONTRACT — P8-42f-loyalty-transfers
**Author:** contract-guardian
**Lease:** opened by the orchestrator for G1 (timestamp in GATES.md) · closed by the orchestrator after the contract checks

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/<next>_loyalty_transfers.sql` (the one new migration; the timestamp after the stay-charges migration's) | New tables `loyalty_transfers` and `loyalty_inbox_transfer_reads`, their CHECKs, two partial unique indexes on the first and two plain indexes on the second. References to `loyalty_programs(id)` (the read table's with `ON DELETE CASCADE`, the transfer table's with no action) and two composite references to `loyalty_memberships (id, program_id)` through the existing `loyalty_memberships_id_program_key`, which this file neither creates nor drops. No existing table, column, constraint, index, trigger or function is added to, changed or dropped. No column holds counterpart text, mail text, model output or a name. The down drops the two tables only. | additive (new tables) |
| `db/schema.sql` | The same two tables, constraints and indexes, appended after the stay-charges section. Added lines only. | additive |
| `packages/contracts/loyalty.ts` | New exports only, in a new section "Point transfers (P8-42f)" at the end of the file. The header's endpoint list gains the two routes as **added lines** after the last entry, plus a two-line note that the count is now twenty-seven (see "Readings" 1 for why the existing count line is not edited). No existing schema, enum, constant or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One line: `expect(responses.length).toBe(17)` becomes `toBe(18)`, following the one new `*ResponseSchema` export. | additive (pin follows the new export) |

## Rationale

### Why one row per transfer with two optional sides, not a side table
SPEC.md D5 defines a transfer as at most one out side and one in side, at least one, plus a dismissed marker. The "Contracts touched" row asks for that row shape. A separate sides table (one row per side, a transfer id on each) was considered. It is rejected here because it needs a third table, which the spec's "two new tables, nothing else" forbids. It would also make "at most one side per direction" and "at least one side" into cross-row rules. With one row, every one of those rules is a CHECK. The cost is that each side's columns appear twice, under `out_` and `in_`. The payload's `from` and `to` are the out and in sides.

### Direction is the column, never a sign
Every amount on both sides is positive digit text: `^[1-9][0-9]{0,8}$` (one to nine digits, no leading zero). It is TEXT and not an integer column for two reasons. First, the stored spelling must be emitted unchanged. Second, D6 rule 4 multiplies an amount by four, and nine digits times four leaves the 32-bit integer range. So per SPEC.md A2, every comparison or product casts the text explicitly to `bigint` in SQL, or uses `BigInt` in TypeScript. An `int4` cast is never used, and neither is `Number(...)`.

### Nothing derived is stored
Open or complete follows from which sides are present. Overdue is a read-time rule against `CURRENT_DATE` (D8). Partners are a read-time rule over the open rows (D6, D9). A stored state, flag or partner list would go stale silently: the next morning for overdue, and on the next mail for partners. No ratio is stored, and neither is a balance (D11: the event only). `created_at` and `updated_at` exist for audit only. Ordering never reads them (SPEC.md Conventions, "Ordering").

### Columns, and the choices that are not obvious
- **A side is whole or absent** (`*_side_whole`, `*_absent_holds_nothing`). Program, amount, date and source are present together or absent together. When the side is absent, its counterpart, membership, reference and evidence are null too. `loyalty_transfers_has_a_side` requires at least one side.
- **`*_membership_id` NULL means UNPLACED, not "inherit".** It does not mean "the other side's membership". The composite key `(membership_id, program_id) → loyalty_memberships (id, program_id)` pins a placed side to a membership of its own program. That makes D12's "a membership of that side's program" unstorable to violate. With a NULL membership, the key is not checked (MATCH SIMPLE), which is exactly the unplaced case. "Both memberships belong to one household member" (D6 rule 2, D7, D12) spans `loyalty_memberships` and stays the application's rule.
- **`*_counterpart_program_id`** holds the resolved other program, or NULL when it was not resolved. It is never the side's own program (`*_counterpart_other`). It is not an inheriting column. On a complete row it is NOT required to equal the other side's program, because supersession (D7) may write the mail's resolved counterpart onto a typed side whose counterpart was none, and D7 says a superseded complete row is not re-checked.
- **`*_source` and `*_evidence_key`.** The evidence key is present exactly when the source is `email` (`*_evidence_iff_email`). A typed side is always placed and never carries a reference (`*_typed_shape`; D7, and D6 rule 5's "a typed side carries no reference"). The evidence key is plain text, never a foreign key, so neither the message's thirty-day purge nor the read row's purge can reach a transfer (D2, D5).
- **`*_reference`** is upper-cased, four to forty of `A-Z`, `0-9` and hyphen (D3). NULL means none was printed.
- **Two sides are two programs** (`loyalty_transfers_sides_differ`). This is D6 rule 1, and the typed create's own refusal. Supersession never changes a side's program, so it cannot violate this.
- **`dismissed` is only ever true on an open row** (`loyalty_transfers_dismissed_is_open`; D12 "dismiss is accepted only for an open transfer"). No pairing or supersession touches a dismissed row, so a dismissed row stays open.
- **No ratio or window CHECK.** D7 says a superseded complete row is not re-checked against them, so a CHECK would make a legitimate supersession fail.

### Uniqueness, and the one rule that is not declarative
- `loyalty_transfers_out_evidence_key_key UNIQUE (out_evidence_key)` and `loyalty_transfers_in_evidence_key_key UNIQUE (in_evidence_key)` cover dismissed rows too. Two writers that record the same mail in one direction cannot both commit: the loser gets 23505.
- `loyalty_transfers_evidence_sides_differ` stops one row from naming one message on both sides.
- `loyalty_transfers_out_reference_key` and `loyalty_transfers_in_reference_key` are partial unique indexes on `(program, reference)` where a reference is printed. They are D5's first identity form ("program, side and reference already identify a recorded side"), dismissed rows included. A race between two copies of one mail therefore ends in a duplicate, never in a second side.
- **Not declarative:** the same evidence key as an out side in one row and as an in side in *another* row. No Postgres constraint spans two columns of different rows. A trigger could enforce it, but its function would be a third object, and the spec allows two tables and nothing else, with a down that drops only those. The case would need one message read twice with opposite answers. Two things exclude that: `loyalty_inbox_transfer_reads_dedupe_key_key` makes a message transfer-read once, and every writer takes turns on the one lock (D6). The application's duplicate check must look up a key in **both** evidence columns. See "Spec gaps" 1.

### The read table (`loyalty_inbox_transfer_reads`)
It is modelled on `loyalty_inbox_flight_reads`, with the same crash-safe attempt row, error codes, attempt bounds, suffix shape, program check and five attribution reasons. Its reason-and-suffix rule is the flight table's, unchanged, because D4 reuses 42e1b's attribution rules unchanged. Differences:
- **Program reference `ON DELETE CASCADE`** (spec, pin 9). The row is a read ledger that records no person's decision. The carried tests that run `runDailyJob()` with a key set leave a `retry` row, and that row must not block their program cleanup (M22).
- **No `booking` JSON, no `membership_id`, no pending state.** An unplaced side is already a `loyalty_transfers` row, and a person acts on the transfer (D12). So nothing waits on the read row. `reason` is set exactly for `unplaced`.
- **States** are exactly the nine the spec lists: `retry`, `failed`, `none`, `no_transfer`, `duplicate`, `recorded`, `unplaced`, `superseded`, `not_mine_known`. `kind` is one of `LOYALTY_TRANSFER_KINDS` and is set exactly when the row has been read. State `none` holds exactly when kind is `none`.
- **`resolved_on`** is set exactly when the row has been read, and is never before `read_on`. With no pending state, it equals `read_on` for every row this task writes. It is kept because the spec's row lists "read and resolved dates" (see "Spec gaps" 3).
- **No link to a transfer.** The side's evidence key equals the row's `dedupe_key`, which is enough for the duplicate rule. The purge deletes read rows by `received_on` and can never reach a transfer.

### The contract exports (`packages/contracts/loyalty.ts`, section "Point transfers (P8-42f)")
- `LOYALTY_TRANSFER_KINDS` holds `transfer_out`, `transfer_in` and `none`. It equals the read table's kind CHECK and the reader schema's `kind` enum.
- The constants, with the values the spec fixes: `LOYALTY_TRANSFERS_MAX` 50, `LOYALTY_TRANSFER_PARTNERS_MAX` 5, `LOYALTY_TRANSFER_RATIO_MAX` 4, `LOYALTY_TRANSFER_PAIR_WINDOW_DAYS` 30, `LOYALTY_TRANSFER_PAIR_EARLY_DAYS` 1, `LOYALTY_TRANSFER_USUAL_DELAY_DAYS` 10, `LOYALTY_TRANSFER_DATE_BACK_DAYS` 60, `LOYALTY_TRANSFER_TYPED_MATCH_DAYS` 3 and `LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX` 9.
- `LoyaltyTransferSideSchema` is a strict object `{ programId, membershipId (nullable), amount, date, source }`. The amount is positive whole digit text and its pattern is built from `LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX`. A JSON number, zero, a leading zero, a sign, a decimal point, an exponent, a separator and ten digits are all refused. The source is `email` or `typed`. Refined: a typed side has a membership.
- `LoyaltyTransferSchema` is a strict object `{ id, state, overdue, from, to, partners, canRemove }`. Refined as follows:
  - `open` has exactly one side.
  - `complete` has both sides, `overdue` false and no partners.
  - Both sides present means two programs.
  - Partners are unique, at most five, and never the entry's own id.
  - An entry with an unplaced side has no partners.
  - `canRemove` is true **exactly** when every present side is typed.
- `LoyaltyTransfersSchema` is `{ transfers, hasMore }`, with at most 50 transfers. Refined as follows:
  - `hasMore` is true only with a full list.
  - No id appears twice.
  - Open entries come before complete ones, and each group is ordered by latest side date descending, then id descending.
  - Every partner id names another open entry **of the same list** whose present side is the opposite one.
- `LoyaltyTransferCreateRequestSchema` is strict: `{ fromMembershipId, toMembershipId, amountOut, initiatedOn, amountIn?, completedOn? }`. Refined: `amountIn` and `completedOn` come together or not at all, and the two membership ids differ.
- `LoyaltyTransferActionRequestSchema` is discriminated on `action`, strict per branch. The branches are `place` (`side` is `from` or `to`, plus `membershipId`), `pair` (`partnerId`), `dismiss` and `remove`.
- `LoyaltyTransferResultSchema` is `{ transfer }`, holding an entry or null.
- `LoyaltyTransferResponseSchema` is the one new envelope, with the exact name from the spec. It has no `memberNumber` key at any depth.
- The inferred types of each, plus `LoyaltyTransferKind`.

No key in any new schema is named `memberNumber`, `reference`, `evidenceKey`, `counterpart`, `name` or `displayName`, and the strict objects refuse each at every depth. The source enum, the state enum and the amount schema are deliberately **not** exported: the spec lists the exports exactly.

### Readings of the spec the implementer must follow
1. **The header count line is not edited.** Command 13 requires zero removed lines in `packages/contracts/loyalty.ts` (`CR` must be 0). Moving "twenty-five" to "twenty-seven" in place would remove a line and fail that check. So the two routes are added as lines after the last endpoint entry, with a note that the total is now twenty-seven. The orchestrator's brief asked for the in-place edit. The frozen gate wins.
2. **Merging two open transfers** deletes the in-side row first and then updates the out-side row, in one transaction under the shared lock. The out-side id survives (D6). Updating first would put the in side's evidence key and reference in two rows, and the statement would fail with 23505.
3. **A counterpart that resolves to the side's own program is stored as NULL.** The CHECK `*_counterpart_other` refuses it. It could never satisfy D6 rule 1 anyway. See "Spec gaps" 2.
4. **`partners` is checked against the list**, so a payload that offers a partner outside the payload is unparseable (D9: "present in the same payload"). The U5 fixtures must respect this, and so must the order refinement.
5. **The amount rule for the clean pass (D3) and the create route** is the side schema's `amount`, which `LoyaltyTransferSideSchema.shape.amount` reaches. Do not restate the pattern in the app. D3's "after trimming" is the clean pass's step before this check.
6. **Ratio, window, date bounds, program kinds, the household rule and duplicates** are the route's and the pass's checks, not the schema's. They need `CURRENT_DATE` or other rows. Every ratio comparison is in `bigint`.
7. **The no-reference identity form of D5** (program, side, member, date and amount) has no index. It cannot be unique: a typed side with the same values must stay possible until supersession. It is the application's check under the shared lock.

## Domain invariants preserved
- **Derived, not stored:** state, overdue, partners and canRemove are all read-time. No "current" or "latest" column. No observation, balance, stay, segment, redemption or instrument is touched.
- **Money and points:** no money column. Point amounts are digit text compared in `bigint`. They are never a float or `int4`, never negated, and never summed.
- **Null semantics:** a missing side is a NULL side (never a zero amount or a placeholder date). A NULL membership means unplaced. A NULL counterpart or reference means unknown or not printed. None is an inheriting column, and each column comment says so.
- **No text from mail or the model** in any column. Only the 3 or 4 character suffix on the read row, as in the sibling read tables.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
To be run by the orchestrator against `b8_p42a_throwaway` (command 14, nine lines). Output recorded in GATES.md and EVIDENCE.md. The guardian cannot run commands, so the migration has **not** been applied by its author. The CHECKs, the composite keys and the partial unique indexes are first exercised by command 14 and the integration suite.

## Backfill / data correction required
- **None.** The up changes no existing row. Already-stored mail is read by the first daily runs (D2). That is application behaviour, not a backfill script. No CSV backup is needed before `up`.
- **Before any `migrate:down` on a real database,** back up both new tables to a path outside the repository, printing nothing:
  - `\copy loyalty_transfers TO '<a path outside the repo>/loyalty_transfers.csv' CSV HEADER`
  - `\copy loyalty_inbox_transfer_reads TO '<a path outside the repo>/loyalty_inbox_transfer_reads.csv' CSV HEADER`

## Rollback (what the down loses)
The down drops the two tables and nothing else. It is **not lossless**: every transfer, typed side and dismissal is discarded, and so is every transfer-read row. Typed sides and dismissals are a person's decisions and cannot be rebuilt. Mail sides can be rebuilt only from mail still holding bytes. Revert the application code first, including the scheduler hook, the two routes and the two one-line test fakes, so nothing queries a missing table.

## Consumers checked
- `packages/contracts/loyalty.test.ts` T42a-U7 counts `*ResponseSchema` exports. Exactly one was added (`LoyaltyTransferResponseSchema`), so 17 becomes 18. Its `keysOf` walk finds no `memberNumber`, so `carrying` stays `['LoyaltyMemberNumberResponseSchema']`. It is an `apiResponseSchema` envelope, so the error-branch and `{ success: true }` checks hold.
- `apps/web/lib/loyaltyFlightContract.test.ts` T42e1b-U12: the new name sorts after `LoyaltyStayResponseSchema` (pin 5, the implementer's edit).
- `npx tsc --noEmit --incremental false` and the contracts vitest are to be run by the orchestrator (commands 1 and 10). Every change is an addition, and no existing export's type changed.
- **New foreign keys onto `loyalty_programs` and `loyalty_memberships`.** Deleting a program or membership that a transfer references now fails with 23503 until the transfer is deleted. Tests must delete transfers before memberships and programs. Transfer-read rows cascade with their program. A `TRUNCATE` of `loyalty_programs` or `loyalty_memberships` without `CASCADE` now also has to name `loyalty_transfers`, and for programs `loyalty_inbox_transfer_reads` too. The orchestrator should grep the carried tests and scripts for `TRUNCATE` of either table before G2. Command 15 checks that the tests leave no rows behind.
- The overview, bookings, flights, redemptions, stay-charges and membership payloads are unaffected, because none of their schemas changed.

## Spec gaps (reported, not guessed past)
1. **Evidence-key uniqueness "across both sides of all rows"** is enforced declaratively only per direction and within a row. The cross-row, cross-direction case would need a trigger function, which the "two tables, nothing else, down drops the two tables" rule excludes. The read table's unique key and the shared lock exclude the case in practice. If the orchestrator wants it enforced in the database, the spec must allow one function and trigger, and allow the down to drop them.
2. **A counterpart that resolves to the mail's own program** is not covered by D4. This contract stores it as NULL, because a CHECK refuses it.
3. **`resolved_on`** is redundant with `read_on` here, because there is no pending state. It is kept because the spec's row names it.
4. **The header count:** the brief's in-place edit conflicts with command 13. The edit was made additively instead (Readings 1).
