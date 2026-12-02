# CONTRACT — P8-42e2-loyalty-redemptions
**Author:** contract-guardian
**Lease:** opened by the orchestrator for G1 (timestamp in GATES.md) · closed by the orchestrator after M16

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1793400000000_loyalty_redemptions.sql` | New tables `loyalty_redemptions` and `loyalty_elite_targets`; three trigger functions and four triggers (one on `loyalty_stays`, three on `loyalty_segments`, see below); a backfill of the award bookings that exist at deploy. No existing column, constraint or index is added, changed or dropped. The down drops only what this file adds. | additive (new tables, new triggers) |
| `db/schema.sql` | The same two tables, functions and triggers, appended after the flights section. | additive |
| `packages/contracts/loyalty.ts` | New exports only (listed below), a new section at the end of the file, and the header's endpoint list extended by the four new routes. No existing schema, enum, constant or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One line: `expect(responses.length).toBe(13)` becomes `toBe(16)`, following the three new `*ResponseSchema` exports. | additive (pin follows the new exports) |

Triggers, precisely: `loyalty_stays_redemption` on `loyalty_stays`; `loyalty_segments_redemption`, `loyalty_segments_redemption_cleanup` and `loyalty_segments_redemption_truncate` on `loyalty_segments`.

## Rationale

### Why the redemption is a stored row at all
A redemption carries three facts its booking cannot: a cash price, where that price came from, and the instrument the person said paid for it. Those are typed or confirmed by a person, so they cannot be derived and must be stored. They must also survive the booking's award flag flipping off and on, a cancellation and re-booking, and a third leg being added to a two-leg code (SPEC.md D1, D2, D10). That rules out keying them on anything that changes in those events, and it rules out deleting and re-creating the row: a re-created row silently drops a typed price. So the row is keyed on the booking's identity and is never removed because a flag or a state changed.

What is *not* stored is whether a redemption is listed. "Listed" (award flag exactly true and booked) is a read-time rule over the current rows of `loyalty_stays` and `loyalty_segments`. A stored "listed", "current" or "eligible" column would be a derived value that goes stale silently, which is the one thing this schema exists to prevent.

### The D3 mechanism, and why it lives in the database
SPEC.md D3 requires that, at every committed state, the listed set equals D2's rule applied to the current rows, however those rows were written — typed routes, mail passes, `place`, or a raw `INSERT` or `UPDATE` — and that award rows already in production appear at deploy. The integration tests write rows with raw SQL precisely to defeat a mechanism that covers only the application's paths.

Only the database sees every path, so the mechanism is there:

1. **Insert-if-absent triggers.** `AFTER INSERT OR UPDATE ... FOR EACH ROW WHEN (NEW.award IS TRUE)` on `loyalty_stays` inserts `(stay_id)`; the same on `loyalty_segments` inserts `(program_id, confirmation_code)`. Both use `ON CONFLICT DO NOTHING` against the table's unique keys, so a second write finds the existing row and does nothing: the redemption id is stable. They fire on any update that leaves the flag true, not only an update of the `award` column, so a raw update of a code or a re-booking still lands on (or creates) the right row. A mixed flight booking (some legs true, some false or null) gets its row from its true leg, which is D1's rule. A null or false flag never fires the trigger, so it never produces a redemption.
2. **Triggers before backfill, in one transaction.** `CREATE TRIGGER` takes a lock that blocks writes to its table until the migration commits, so no award row can be written between the backfill's read and the trigger's existence.
3. **Backfill.** Every stay with `award IS TRUE`, and every `(program_id, confirmation_code)` with at least one leg `award IS TRUE`, gets its row, ignoring state (a cancelled award booking gets an unlisted row, exactly as the trigger would have given it one). This is the "existing production award rows at deploy" half of D3.
4. **Removal only with the booking.** No application path deletes a stay or a segment. A raw `DELETE` of a stay cascades to its redemption (`ON DELETE CASCADE`). A flight booking has no row of its own, so `loyalty_segments_redemption_cleanup` (`AFTER DELETE OR UPDATE OF program_id, confirmation_code`) deletes the booking's redemption only when no leg of that program and code remains, and `loyalty_segments_redemption_truncate` does the same for every flight redemption on `TRUNCATE`. This keeps the set of redemption rows from outliving the bookings it describes — and it is what keeps the carried 42e1 and 42e1b integration tests, which delete their stays and segments in cleanup and cannot be edited (pin 12), from failing on a foreign key or leaving rows behind for command 15.

So: rows ⊇ listed, and listed = D2 exactly, for every write path.

**Stated residual.** A session that sets `session_replication_role = replica` (or disables triggers) bypasses the triggers; nothing in this app does either. If it ever happens, re-running the migration's two backfill `INSERT ... ON CONFLICT DO NOTHING` statements restores the invariant without touching an existing row.

**Alternatives rejected.** (a) Materialising redemptions in the application on each write path: defeated by any forgotten path, by raw SQL, and by existing rows — the exact failure D3 names. (b) Creating rows lazily in the loader: the invariant would not hold "at every committed state", and a write inside a read path is a trap. (c) A view with no stored row: there would be nowhere to keep a typed price or a link, and no stable id.

### Columns, and the choices that are not obvious
- **`cash_price NUMERIC` with `CHECK (cash_price > 0 AND cash_price < 1e6 AND scale(cash_price) = 2)`, not `NUMERIC(8,2)`.** A typmod would silently round a three-decimal value to two on insert. SPEC.md D4 says nothing rounds anywhere, so the column must refuse such a value, not reshape it. This is the precedent `loyalty_observations` set. With the scale pinned at 2, `cash_price::text` is always the one canonical spelling (`isLoyaltyCashPrice`), so a handler emits it unchanged and never passes it through a JS number. The bound `< 1e6` is "at most six integer digits", written as a power of ten.
- **`cash_price_source` in (`typed`, `email`, `screenshot`), paired with the price by CHECK.** The price is one fact: an amount and its provenance, or neither. No request body names a source.
- **The membership is not stored.** It is the stay's, or the legs' (42e1b keeps all legs of one code on one membership). A stored copy could disagree with them.
- **No second copy of a full code beyond the booking reference.** A stay's redemption holds only `stay_id`. A flight booking has no row of its own, so `(program_id, confirmation_code)` *is* its reference; it is stored in the legs' normal form (same shape CHECK) and masked in every payload.
- **`instrument_id` is `UNIQUE`.** The spec's contract row asks for "at most one redemption per instrument among rows that hold it". The index also decides the concurrency case of D7: two simultaneous links of one instrument to two redemptions end with exactly one holder; the loser gets 23505, which the route maps to 400 `INVALID_INPUT`. `ON DELETE SET NULL` because no route deletes an instrument and a deleted one cannot hold a link.
- **`loyalty_elite_targets` keyed on `membership_id`,** so one target per membership and a later write replaces it. `stated_year` is the calendar year of Postgres's `CURRENT_DATE` at the write; the read shows progress only when it equals the current year. Clearing a target deletes the row (no row = no target; `target_nights` is never zero). "Hotel memberships only" is the route's rule: enforcing it in the schema would need a new index on the existing `loyalty_programs` table, which this task does not alter.
- **`ON DELETE CASCADE` from a stay to its redemption and from a membership to its target.** Neither has meaning without its parent, and no application path deletes either parent. (`loyalty_redemptions.program_id` has no action: the cleanup trigger has already removed a flight redemption before its last leg, and so before its program, can be deleted.)

### The contract exports (`packages/contracts/loyalty.ts`, section "Redemptions and elite progress (P8-42e2)")
- `LOYALTY_REDEMPTIONS_MAX` = 100 — the payload's cap (D2).
- `LOYALTY_REDEMPTION_KINDS`, `LoyaltyRedemptionKindSchema` — `stay` | `flight`. Not a column: it follows from which reference the row holds.
- `LOYALTY_CASH_PRICE_SOURCES`, `LoyaltyCashPriceSourceSchema` — equals the column's CHECK.
- `LOYALTY_ELITE_TARGET_MAX_NIGHTS` = 365 — equals the target CHECK's upper bound (the lower is 1).
- `isLoyaltyCashPrice(text)` and `LoyaltyCashPriceSchema` — the one canonical spelling of D4: an integer part of one to six digits with no leading zero (a lone `0` only before the point), a point, exactly two decimals, and not zero. Decided on the text alone. A JSON number is refused. This is the rule for the typed route, the screenshot confirmation and every payload; `cleanPrintedPrice` (the app's domain) is the only code that turns a model's proposal into this spelling, and it may only pad zeros.
- `LoyaltyRedemptionSchema` — one listed redemption, discriminated on `kind`, strict per branch. Common: `id`, `membershipId`, `programId`, `maskedCode` (the only code field; the masked member-number form, so at most four characters of a code fit), `cashPrice` (canonical or null), `cashPriceSource` (null exactly when the price is null — refined), `instrumentId` (or null), `eligibleInstrumentIds` (ascending, no repeat — refined). A stay adds `property` (null = not stated), `checkIn`, `checkOut` (check-out after check-in — refined). A flight adds the earliest booked leg's `flightDate`, `origin`, `destination` (different airports — refined). No key can hold a full code, a member number, a total or a per-point figure.
- `LoyaltyRedemptionsSchema` — `{ redemptions, hasMore }`. At most `LOYALTY_REDEMPTIONS_MAX` entries; ordered by booking date descending (a stay's check-in, a flight's earliest booked leg's date) then id descending — refined, so an unordered list is refused; `hasMore` true only with a full list — refined.
- `LoyaltyRedemptionPatchRequestSchema` — strict `{ cashPrice?, instrumentId? }`, at least one key; `cashPrice` canonical or null; `instrumentId` a positive integer or null. No `source`, `cashPriceSource`, `state`, `membershipId` or booking key can pass.
- `LoyaltyCashRateReadSchema` — `{ outcome, errorCode, cashPrice }`, the existing screenshot outcomes and read error codes reused. `errorCode` exactly on `error`; `cashPrice` null on `disabled` and `error`; on `read` canonical or null.
- `LoyaltyRedemptionScreenshotConfirmRequestSchema` — strict `{ cashPrice }`, canonical, never null.
- `LoyaltyEliteProgressSchema` — `{ membershipId, targetNights (1..365), nightsThisYear (≥ 1 or null, never 0) }`, strict.
- `LoyaltyEliteSchema` — `{ progress }`, membership ids strictly ascending.
- `LoyaltyEliteTargetRequestSchema` — strict `{ nights }`, a required key: a JSON integer 1..365 or null.
- `LoyaltyEliteTargetSchema` — the PUT answer `{ membershipId, nights }`, nights as stored or null.
- Three envelopes: `LoyaltyRedemptionResponseSchema` (PATCH and screenshot confirm), `LoyaltyCashRateReadResponseSchema` (screenshot read), `LoyaltyEliteTargetResponseSchema` (PUT). None has a `memberNumber` key.
- The inferred types of each of the above.

No existing schema, enum, constant or `LoyaltyErrorCodeSchema` value changed. `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyStaySchema`, `LoyaltySegmentSchema` and `LoyaltyMembershipSchema` are untouched and still refuse `redemptions`, `elite` or `targetNights` keys.

### Readings of the spec the implementer must follow
- **Linking an instrument held by an unlisted redemption moves the link.** D6 keeps a cancelled or no-longer-award redemption's link; D5 rule 6 and T42e2-I4 let that instrument be linked to another listed redemption; the contract row requires at most one holder per instrument. The only way all three hold is that such a link *moves*: in one transaction the route sets the old holder's `instrument_id` to null (first) and the new holder's to the instrument, and sets that instrument's `used_on` to `CURRENT_DATE`. If the old booking is later listed again it shows no instrument. Unlinking still touches only the held instrument.
- **A mail price only fills an empty price** (D11): the store must write `email` with a guard such as `WHERE cash_price IS NULL`, in the same transaction that applied the booking, so two runs cannot both fill it.
- **The membership of a flight redemption** is that of its legs; if raw rows ever disagree, the loader should take the earliest booked leg's, the same leg that dates and describes the booking.
- **Instrument eligibility, listing and the cap are read-time SQL.** No column caches any of them.

## Domain invariants preserved
- **Derived, not stored:** "listed", "eligible", "progress", the booking's date and the counted nights are all read-time rules. No "current" or "latest" column is added. The observation tables are not touched. `stated_year` is the year a target was *stated* (a fact of the write), not a cached "is current" flag.
- **Money:** `cash_price` is `NUMERIC` with scale exactly 2 by CHECK (no typmod, so nothing is rounded on insert), strictly positive, below `1e6`. Never a float, never a JSON number, never negated, never a ledger amount.
- **Null semantics:** a null price is unknown and is shown as a dash; zero is refused by the CHECK and by `isLoyaltyCashPrice`. A null instrument is "not said". No target is no row; a lapsed target is absent from the payload. `nightsThisYear` null means nothing counted, never 0. A null award flag is never an award.
- **Inheritance:** no new nullable column inherits. `stay_id`, `program_id` and `confirmation_code` are a reference whose nullness is the discriminator (CHECK `loyalty_redemptions_one_booking`), not an "inherit" signal.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
To be run by the orchestrator against `b8_p42a_throwaway` (command 14); output recorded in GATES.md and EVIDENCE.md. The guardian cannot run commands.

## Backfill / data correction required
- **None outside the migration.** The migration's own backfill is the D3 mechanism's second half and runs inside `migrate:up`; it inserts one row per existing award booking with no price, no source and no link, and changes no existing row of any table. No CSV backup is needed before `up` (nothing existing is modified).
- **Before any `migrate:down` on a real database,** back up both new tables to a path outside the repository, printing nothing:
  - `\copy loyalty_redemptions TO '<a path outside the repo>/loyalty_redemptions.csv' CSV HEADER`
  - `\copy loyalty_elite_targets TO '<a path outside the repo>/loyalty_elite_targets.csv' CSV HEADER`

## Rollback (what the down loses)
The down drops the four triggers, the three functions and the two tables, and nothing else. It is **not lossless**: every typed or screenshot-confirmed cash price, every mail-printed price, every redemption-to-instrument link and every elite target made while this was live is discarded and cannot be rebuilt (mail prices only from the thirty days of mail still kept, and only for bookings applied again). **The down does not clear `used_on`** on instruments a link marked used: those dates are ordinary instrument data and stay; the backup's `instrument_id` column lists which instruments were linked, so the person can clear them with the existing instrument edit. No stay, segment, read row, membership, program, instrument or ledger row is changed by the up or the down. Revert the application code first, so nothing queries a missing table.

## Consumers checked
- `npx tsc --noEmit --incremental false` → to be run by the orchestrator (command 1). Every change is an addition; no existing export's type changed.
- `packages/contracts/loyalty.test.ts` T42a-U7 counts `*ResponseSchema` exports: exactly three were added, so 13 becomes 16; none of the three has a `memberNumber` key at any depth, so `carrying` stays `['LoyaltyMemberNumberResponseSchema']`.
- Carried integration tests (42e1, 42e1b, 42e1c) write and delete stays and segments: the triggers only insert into the new table, a stay deletion cascades to its redemption, and a segment deletion removes an orphaned flight redemption, so their cleanup is unblocked and command 15's counts return to zero. Their whole-row comparisons of stays and segments are unaffected: no trigger writes the row that fired it.
- The ledger, `/api/v1/loyalty`, the overview, bookings and flights payloads: unaffected (no schema of theirs changed).
