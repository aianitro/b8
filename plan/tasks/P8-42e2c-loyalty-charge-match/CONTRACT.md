# CONTRACT — P8-42e2c-loyalty-charge-match
**Author:** contract-guardian
**Lease:** opened by the orchestrator for G1 (timestamp in GATES.md) · closed by the orchestrator after M14

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/<next>_loyalty_stay_charges.sql` (the one new migration file; its timestamp is the one after the loyalty_redemptions migration's) | New tables `loyalty_stay_charges` (the link) and `loyalty_stay_charge_rejections` (rejected pairs), their constraints and one index. References to `loyalty_stays(id)` and the ledger table's `id` only, all `ON DELETE CASCADE`. No existing table, column, constraint, index or trigger is added to, changed or dropped. No column holds ledger text, an amount or a date. The down drops the two tables only. | additive (new tables) |
| `db/schema.sql` | The same two tables, constraints and index, appended after the redemptions section. | additive |
| `packages/contracts/loyalty.ts` | New exports only, in a new section at the end of the file; the header's endpoint list gains the one new route and its count moves from twenty-four to twenty-five. No existing schema, enum, constant or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One line: `expect(responses.length).toBe(16)` becomes `toBe(17)`, following the one new `*ResponseSchema` export. | additive (pin follows the new export) |

## Rationale

### Why a link is a stored row at all
A confirmed link and a rejection are a person's decisions: they cannot be derived from anything, so they must be stored. An auto link could in principle be recomputed on every read, but SPEC.md D3 and D5 make it sticky (the "only one candidate" test applies only when creating a link, so a second plausible charge arriving later does not dissolve it), and stickiness needs memory. So both kinds live in one table, distinguished by `source`.

What is *not* stored is everything that follows from current rows: whether a charge is a candidate, offered or confident, whether a link is currently shown (a gift may hold its row), the charge's date, amount and account. Each is a read-time rule or a read-time value. A stored copy would go stale silently: a gift starts holding the row, a sync corrects the amount, a stay is re-dated.

### Why the link lives on the loyalty side and touches nothing else
SPEC.md D4 and D10: no ledger row, stay, segment, redemption or instrument is written by linking. A column on `loyalty_stays` (for example a nullable "matched charge" id) was the obvious alternative and is rejected: it would alter an existing table, it would make the stays' whole-row comparisons in I6 move on every link, and it could not express the rejection list. A column on the ledger table is out of the question (the ledger is never written, and a ledger column read by the gift mask would need its own masking decision).

### One stay, one charge, decided by the database
`loyalty_stay_charges_stay_key UNIQUE (stay_id)` and `loyalty_stay_charges_transaction_key UNIQUE (transaction_id)`. Two simultaneous confirms of one charge for two stays, or a confirm racing the daily pass, cannot both commit: the loser's INSERT fails with 23505. The route maps that to its one fixed 400 `INVALID_INPUT` body; the pass treats it as "not linked this run" and must not throw (SPEC.md D7, D11, I3's concurrency case). An application-level "check then insert" would not hold under concurrency, which is exactly what M10 tests.

### Deletes cascade, in both tables
A link or a rejection describes a pair and has no meaning once either side is gone. With `ON DELETE CASCADE` on the ledger reference, a sync that deletes a row (the pending-to-posted churn of the Failure modes list) takes its link with it, so no link ever points at a missing row and the stay is offered or linked again by the same rules. A confirmed link is lost in that case too; SPEC.md D4 states this ("deleting the ledger row removes the link"). The stay side cascades for symmetry; no application path deletes a stay.

### Columns, and the choices that are not obvious
- **`source` in (`auto`, `confirmed`) by CHECK, `NOT NULL`.** Equals `LOYALTY_CHARGE_SOURCES`. Never chosen by a request body.
- **No `updated_at` on the link.** A link is only ever inserted or deleted: confirming a stay that already holds a link is refused (D7), so `source` never changes and nothing else is mutable. An `updated_at` would be a column that can never move. The spec's contract row says "timestamps"; `created_at` is the one timestamp that carries meaning, and it is what I2's idempotence check reads. Read this as a deliberate narrowing, not an omission.
- **Rejections keyed on the pair** (`PRIMARY KEY (stay_id, transaction_id)`), so recording one twice is a no-op with `ON CONFLICT DO NOTHING`, and a second index on `transaction_id` so a ledger row's deletion finds its rejections without a scan (the key leads with `stay_id`). The link table needs no extra index: both unique constraints are indexes.
- **No CHECK ties a link to a booked stay.** A confirmed link survives cancellation (D5), and an auto link on a stay cancelled since the last pass legitimately exists until the next pass. Booked-ness is the pass's and the route's rule.
- **No cross-table rule that a pair is never both linked and rejected.** It spans two tables, so it is the application's duty: `reject` applies only to an offered (therefore unlinked) charge, and `unlink` deletes the link and inserts the rejection in one transaction.

### The contract exports (`packages/contracts/loyalty.ts`, section "Stay charges (P8-42e2c)")
- `LOYALTY_CHARGES_MAX` = 50, `LOYALTY_CHARGE_OFFERS_MAX` = 3, `LOYALTY_CHARGE_WINDOW_AFTER_DAYS` = 7 — the names the spec fixes.
- `LOYALTY_CHARGE_SOURCES`, `LoyaltyChargeSourceSchema` — `auto` | `confirmed`; equals the column's CHECK.
- `LOYALTY_CHARGE_MATCH_STATES`, `LoyaltyChargeMatchStateSchema` — `matched` | `offered`. Never stored.
- `isLoyaltyChargeAmount(text)`, `LoyaltyChargeAmountSchema` — the one spelling of a charge amount: one to ten integer digits with no leading zero (a lone `0` only before the point), a point, exactly two decimals, and not zero. Ten integer digits because the ledger column is `NUMERIC` with precision 12 and scale 2, so its `::text` is always this spelling for a positive value. A JSON number, a negative, zero, one or three decimals, an exponent and a separator are all refused.
- `LoyaltyChargeRefSchema` — strict `{ transactionId, postedOn, amount, accountName }`. `accountName` is `z.string().min(1)`.
- `LoyaltyChargeOfferSchema` — the reference plus `onLinkedCard: boolean`, strict.
- `LoyaltyStayChargeEntrySchema` — strict `{ stayId, membershipId, programId, property, maskedCode, checkIn, checkOut, state, match, charge, source, offers }`. Refined: check-out after check-in within the night limit; `matched` has a charge and a source and no offers; `offered` has no charge, no source and one to three offers (the array's `max` and the refine together); an `offered` entry's stay is `booked`; offers' `transactionId`s unique; offers ordered newest `postedOn` first, then `transactionId` descending.
- `LoyaltyStayChargesSchema` — `{ charges, hasMore }`, at most 50; ordered by `checkIn` descending then `stayId` descending (refined, so an unordered list is refused); `hasMore` true only with a full list (refined).
- `LoyaltyStayChargeRequestSchema` — discriminated on `action`, strict per branch: `confirm` and `reject` with a required positive-integer `transactionId`, `unlink` with no other key.
- `LoyaltyStayChargeSchema` — the answer `{ charge }`, an entry or null.
- `LoyaltyStayChargeResponseSchema` — the one new envelope (exact name from the spec). No `memberNumber` key at any depth.
- The inferred types of each.

No key in any new schema is named `name`, `merchant`, `description`, `note`, `category` or `memberNumber`, and none can hold a full confirmation code (the only code field is `maskedCode`, which cannot fit more than four characters of a code). No existing schema, enum, constant or `LoyaltyErrorCodeSchema` value changed.

### Readings of the spec the implementer must follow
- **Two refinements are stricter than the spec's contract row lists, and both state D3/D1 rules the loader must already obey:** offers are ordered (newest posted date, then id descending), and an `offered` entry's stay is `booked`. U1 fixtures must therefore list offers in that order; a fixture with duplicate offer ids is still refused (by both the uniqueness and the ordering refine).
- **`state` is the stay's state; `match` is the entry's.** A `matched` entry may carry `state: 'cancelled'` (a confirmed link survives cancellation; an auto link is shown until the next pass dissolves it). The section renders such a stay as cancelled (D5).
- **The loser of a race is a 23505 on one of the two unique constraints** (`loyalty_stay_charges_stay_key` or `loyalty_stay_charges_transaction_key`). The route maps it to the fixed 400 body; the pass catches it per pair and continues.
- **`unlink` is one transaction:** delete the link, then `INSERT ... ON CONFLICT DO NOTHING` the pair into `loyalty_stay_charge_rejections`.
- **Dissolving an auto link writes no rejection.**
- **The amount is selected as text** (`amount::text` through `visibleTransactions(null)`) and emitted unchanged; it passes `isLoyaltyChargeAmount` only because the hard filter already required it to be strictly positive.

## Domain invariants preserved
- **Derived, not stored:** candidate, offered, confident, "shown" and the charge's date, amount and account are all read-time. No "current" or "latest" column is added. The observation tables and the ledger are not touched.
- **Money:** no money column is added. The amount stays in the ledger's `NUMERIC` column (scale 2) and travels as its own decimal text; never a float, never a JSON number, never negated, never rounded, never copied into `cash_price`.
- **Null semantics:** a stay with no shown link and no offer has no entry (never an empty entry, never a zero). In an entry, `charge` and `source` are null exactly when `offered`; `property` null means not stated.
- **Inheritance:** no new nullable column; every column of both tables is `NOT NULL`.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
To be run by the orchestrator against `b8_p42a_throwaway` (command 13, whose fenced block prints nine lines); output recorded in GATES.md and EVIDENCE.md. The guardian cannot run commands.

## Backfill / data correction required
- **None.** No existing row is changed by the up. Existing stays are linked by the first daily pass (SPEC.md Non-goals: no backfill script). No CSV backup is needed before `up`.
- **Before any `migrate:down` on a real database,** back up both new tables to a path outside the repository, printing nothing:
  - `\copy loyalty_stay_charges TO '<a path outside the repo>/loyalty_stay_charges.csv' CSV HEADER`
  - `\copy loyalty_stay_charge_rejections TO '<a path outside the repo>/loyalty_stay_charge_rejections.csv' CSV HEADER`

## Rollback (what the down loses)
The down drops the two tables and nothing else. It is **not lossless**: every confirmed link and every rejection (a person's decisions) is discarded and cannot be rebuilt; auto links are re-derived by the next pass after a re-deploy. No ledger row, stay, segment, redemption, instrument, membership or read row is changed by the up or the down. Revert the application code (the scheduler hook included) first, so nothing queries a missing table.

## Consumers checked
- `npx tsc --noEmit --incremental false` → to be run by the orchestrator (command 1). Every change is an addition; no existing export's type changed.
- `packages/contracts/loyalty.test.ts` T42a-U7 counts `*ResponseSchema` exports: exactly one was added (`LoyaltyStayChargeResponseSchema`), so 16 becomes 17; it has no `memberNumber` key at any depth, so `carrying` stays `['LoyaltyMemberNumberResponseSchema']`. It is an `apiResponseSchema` envelope, so the error-branch and `{ success: true }` checks hold.
- `apps/web/lib/loyaltyFlightContract.test.ts` T42e1b-U12: the new name sorts immediately before `LoyaltyStayResponseSchema` (pin 4, the implementer's edit).
- **New foreign keys onto the ledger table and `loyalty_stays`.** A `DELETE` of a ledger row or a stay now also deletes its links and rejections (intended). A `TRUNCATE` of either table without `CASCADE`, or without naming the two new tables, now fails with "cannot truncate a table referenced in a foreign key constraint". The ledger table was already referenced by `gift_transactions`, so a working `TRUNCATE` of it must already name its referrers; the orchestrator should still grep the scripts and carried tests for `TRUNCATE` of the ledger table or of `loyalty_stays` before G2. Command 14 checks that the tests leave no rows in either new table.
- The ledger, `/api/v1/loyalty`, the overview, bookings, flights, redemptions and elite payloads: unaffected (no schema of theirs changed).
