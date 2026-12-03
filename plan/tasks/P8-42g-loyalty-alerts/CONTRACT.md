# CONTRACT — P8-42g-loyalty-alerts
**Author:** contract-guardian
**Lease:** opened by the orchestrator for G1 (timestamp in GATES.md) · closed by the orchestrator after the contract checks

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/<next>_loyalty_alerts.sql` (the one new migration; its timestamp follows the transfers migration's) | New tables `loyalty_inactivity_rules` and `loyalty_alert_notices`, their CHECKs, one unique constraint on the second and one plain index on it. One reference to `loyalty_programs(id)` with `ON DELETE CASCADE`. No other foreign key. No existing table, column, constraint, index, trigger or function is added to, changed or dropped. No column holds a member number, balance, amount, description, name or any text beyond the finding kind. The down drops the two tables only. | additive (new tables) |
| `db/schema.sql` | The same two tables, constraints and index, appended after the transfers section. Added lines only. | additive |
| `packages/contracts/loyalty.ts` | New exports only, in a new section "Expiry alerts (P8-42g)" at the end of the file. The header gains a note, as **added lines** after the 42f note, that the count is now twenty-eight, and lists the one new route. No existing line is edited (see "Readings" 1). No existing schema, enum, constant or error code changes. | additive |
| `packages/contracts/loyalty.test.ts` | One line: `expect(responses.length).toBe(18)` becomes `toBe(19)`, following the one new `*ResponseSchema` export. | additive (pin follows the new export) |

## Rationale

### Why a rules table, and why "no row" is the only way to say "no rule"
SPEC.md D3 makes a rule a person's typed value, with no seed and no default. A column on `loyalty_programs` was rejected for two reasons. First, the spec forbids altering an existing table (command 13 hashes every other table's columns). Second, a nullable column there would sit next to the catalog's own facts and invite a default. With its own table, "no rule" is the absence of a row. It cannot be misread as zero months. Clearing a rule deletes the row.

- **`program_id` is the primary key.** One rule per program is then the key itself. Two simultaneous saves end as one row through `INSERT … ON CONFLICT (program_id) DO UPDATE` (D11: last write wins, never an error). There is no surrogate id, because nothing else ever refers to a rule.
- **`ON DELETE CASCADE`** (the spec's row). A rule describes its program only and records nothing that should outlive it.
- **`months` is `SMALLINT`, 1 to 120.** The CHECK `loyalty_inactivity_rules_months_range` equals `LOYALTY_INACTIVITY_MONTHS_MAX`.
- **`updated_on`** is audit only. Its `DEFAULT CURRENT_DATE` covers an insert only, so the upsert's `DO UPDATE` must set `updated_on = CURRENT_DATE` itself. Nothing orders by it, filters on it or derives from it.

### Why a notices table, and why its key has five parts
D5: the scheduler can skip days, so "notify on day N" would miss a notice. A threshold is instead crossed once `daysLeft` is at or below it, and the table remembers which crossed thresholds each user was told about. The unique constraint `loyalty_alert_notices_once_key` covers `(kind, subject_id, due_on, threshold, recipient_user_id)`:
- **`due_on` is in the key.** Re-dating an instrument, changing a rule or recording activity moves the due date, which makes a new key and so re-arms the notices. Re-saving the same months moves nothing and re-arms nothing (I7, M17).
- **`recipient_user_id` is in the key.** One user's notice never suppresses the other's (U2, M11).
- **`kind` is in the key** because `subject_id` names an instrument for one kind and a membership for the other two, and those ids can collide.

### Columns, and the choices that are not obvious
- **`subject_id` is deliberately not a foreign key** (the spec's row). It names one of two tables, depending on `kind`. A notice also must never block deleting an instrument or a membership. A notice whose subject is gone matches no finding and waits for retention.
- **`recipient_user_id` is deliberately not a foreign key** (the spec's row). A notice records an announcement that was made. Revoking or removing a user must neither cascade it away nor be blocked by it. Routing never reads `household_members` (D6).
- **`threshold` is `SMALLINT NOT NULL`, and a missing certificate stores `0`.** The spec gives `certificate_missing` "a single threshold" but no number. NULL is not an option: under a unique constraint, NULLs are all distinct, so the dedupe would fail without an error. `0` cannot collide with the lead days. The CHECK `loyalty_alert_notices_threshold_fits_kind` allows only `0` for `certificate_missing` and only `7` or `30` for the two dated kinds, so a pipeline bug fails loudly with 23514. This value is a contract decision; see "Spec gaps" 2.
- **`notified_on`** is audit only (`DEFAULT CURRENT_DATE`). Retention reads `due_on`.
- **`id SERIAL`** exists so a row can be named in a test. Nothing references it.
- **Index `loyalty_alert_notices_due`** on `due_on` serves the retention purge. The step's lookups read the whole (small) table or go through the unique key.

### The contract exports (`packages/contracts/loyalty.ts`, section "Expiry alerts (P8-42g)")
- **Constants**, with the values the spec fixes:
  - `LOYALTY_FINDING_KINDS`: `instrument_expiry`, `inactivity` and `certificate_missing`. This list equals the notices table's `kind` CHECK.
  - `LOYALTY_FINDING_WINDOW_DAYS`: 60.
  - `LOYALTY_FINDING_LEAD_DAYS`: `[30, 7]`, a readonly tuple. It equals the dated kinds' branch of the threshold CHECK.
  - `LOYALTY_FINDINGS_MAX`: 50.
  - `LOYALTY_INACTIVITY_MONTHS_MAX`: 120. It equals the months CHECK.
- **`LoyaltyFindingSchema`** is a strict object with eight keys: `kind`, `programId`, `membershipId`, `instrumentId`, `daysLeft`, `dueOn`, `lastActivityOn` and `description`.
  - `daysLeft` is a JSON integer from 0 to 60, or null.
  - `dueOn` and `lastActivityOn` use the package's integer-arithmetic calendar date.
  - `description` is a non-empty string or null.
  - It has exactly four refinements, as the spec states them:
    - `instrumentId` is non-null exactly for `instrument_expiry`.
    - `description` is non-null exactly for `instrument_expiry`.
    - `lastActivityOn` is non-null exactly for `inactivity`.
    - `daysLeft` is null exactly for `certificate_missing`.
  - So a negative count, 61, a dated kind with a null count and a missing certificate with a number are all refused. No ordering rule and no "last activity before due date" rule was added, because the spec names neither.
- **`LoyaltyInactivityRuleSchema`** is strict: `{ programId, months }`, where months is 1 to 120 and never null. A program without a rule has no entry.
- **`LoyaltyExpirySchema`** is strict: `{ findings, hasMore, rules }`.
  - `findings` holds at most 50.
  - `hasMore` true requires exactly 50 findings.
  - No `programId` appears twice in `rules`.
  - Findings order is the loader's duty (D1) and is not checked here, because the spec does not list it among the refinements.
- **`LoyaltyInactivityRuleRequestSchema`** is strict: `{ months }`, a required key holding 1 to 120 or null. `z.int()` refuses `1.5` and `'24'` without coercing them. A missing key and an extra key are refused.
- **`LoyaltyInactivityRuleResultSchema`** is strict: `{ rule: { programId, months } }`. The inner object is strict, and its months are **nullable** (null after a clear; D11). It is written out rather than reusing `LoyaltyInactivityRuleSchema`, whose months are never null.
- **`LoyaltyInactivityRuleResponseSchema`** is the one new envelope (`apiResponseSchema`), with the exact name from the spec. It has no `memberNumber` key at any depth.
- **Inferred types:** `LoyaltyFindingKind`, `LoyaltyFinding`, `LoyaltyInactivityRule`, `LoyaltyExpiry`, `LoyaltyInactivityRuleRequest` and `LoyaltyInactivityRuleResult`.

No key in any new schema is named `memberNumber`, `balance`, `amount`, `reference`, `evidenceKey`, `name` or `displayName`, and the strict objects refuse each at every depth. The kind enum schema and the months schema are deliberately **not** exported: the spec lists the exports exactly. Read the kinds through `LOYALTY_FINDING_KINDS`, and the months rule through `LoyaltyInactivityRuleRequestSchema.shape.months`.

### Readings of the spec the implementer must follow
1. **The header count line is not edited.** Command 12 requires zero removed lines in `packages/contracts/loyalty.ts` and `db/schema.sql` (`CR` must be 0). So the note and the route line are added after the 42f note, as 42f did.
2. **The lapse date is Postgres arithmetic:** `(last_activity + make_interval(months => r.months))::date`. A date plus an interval is a `timestamp`; cast it back to `date` before you subtract `CURRENT_DATE`, or `daysLeft` comes out as an interval. Never compute it in JavaScript.
3. **Write notices with `INSERT … ON CONFLICT ON CONSTRAINT loyalty_alert_notices_once_key DO NOTHING`.** Do this only for a recipient whose `sendWebPush` returned more than zero (D6 step 4).
4. **A missing certificate's threshold is `0`** in the table. `crossedLeadDays(null)` must yield the value the step stores, and the CHECK refuses anything but `0` for that kind. Do not add a constant for it to the contracts: the spec lists the exports exactly. Keep it as a named local in `lib/domain/loyaltyAlerts.ts`.
5. **The rule route** upserts on `program_id` and sets `updated_on = CURRENT_DATE` in the `DO UPDATE`. A clear is a `DELETE` and answers `months: null` whether or not a row existed. Check that the program exists (404) before you write. If a program is deleted between that check and the upsert, the insert fails with 23503. Map that to the same 404, never to a 500.
6. **The payload's `daysLeft` and the dates come from Postgres as integers and `::text`.** The schema refuses a JS `Date`, a timestamp string and a float.

## Domain invariants preserved
- **Derived, not stored:** a finding, its day count, its lapse date, the last-activity date and the fee watch's state are all read-time values. No table stores a "current", "latest" or "due" fact about a membership. A notice records only that an announcement was made.
- **Money and points:** no money or point column, and no balance in any payload. The positive-balance test for `inactivity` is a read-time comparison on the existing observation column.
- **Null semantics:** no rule row means no rule, never zero months. A null `daysLeft` means past due, never zero. A null `lastActivityOn`, `instrumentId` or `description` means "not this kind". None of these is an inheriting column.
- **No text from mail, the model or the ledger** in either table.

## Migration
```
npm run migrate:up && npm run migrate:down && npm run migrate:up
```
To be run by the orchestrator against `b8_p42a_throwaway` (command 13, nine lines: `t`, `t`, `down=0`, `f`, `f`, `up=0`, `t`, `t`, `OK other tables untouched`). The output is recorded in GATES.md and EVIDENCE.md. The guardian cannot run commands, so the migration has **not** been applied by its author. The CHECKs and the unique key are first exercised by command 13 and the integration suite.

## Backfill / data correction required
- **None.** The up changes no existing row and seeds nothing, as D3 requires. No CSV backup is needed before `up`.
- **Before any `migrate:down` on a real database,** back up both new tables to a path outside the repository, printing nothing:
  - `\copy loyalty_inactivity_rules TO '<a path outside the repo>/loyalty_inactivity_rules.csv' CSV HEADER`
  - `\copy loyalty_alert_notices TO '<a path outside the repo>/loyalty_alert_notices.csv' CSV HEADER`

## Rollback (what the down loses)
The down drops `loyalty_alert_notices` and then `loyalty_inactivity_rules`, and nothing else. It is **not lossless**. Typed rules are a person's decisions and cannot be rebuilt. Notices are re-derivable only as "not yet announced", so after a down and a re-apply, an unexpired finding past a threshold is announced once more to each user. Revert the application code first (the scheduler hook, the route, the dashboard card and the `/travel` mount), so nothing queries a missing table.

## Consumers checked
- **`packages/contracts/loyalty.test.ts` T42a-U7** counts `*ResponseSchema` exports. Exactly one was added (`LoyaltyInactivityRuleResponseSchema`), so 18 becomes 19, which is the one-line edit made here. Its `keysOf` walk finds no `memberNumber` in the new envelope, so `carrying` stays `['LoyaltyMemberNumberResponseSchema']`. The new schema is an `apiResponseSchema` envelope, so the error-branch and `{ success: true }` checks hold.
- **`apps/web/lib/loyaltyFlightContract.test.ts` T42e1b-U12:** the array is built with a plain `.sort()` (code-unit order). The new name therefore sorts between `LoyaltyEliteTargetResponseSchema` and `LoyaltyInboxPollResponseSchema`, because `Ina` comes before `Inb`. It does not go next to `LoyaltyInstrumentResponseSchema`. This is pin 5, the implementer's edit.
- **`npx tsc --noEmit --incremental false` and the contracts vitest** are to be run by the orchestrator (commands 1 and 9). Every change is an addition, and no existing export's type changed.
- **New foreign key onto `loyalty_programs`.** It is `ON DELETE CASCADE`, so deleting a program takes its rule with it and is never blocked. However, a `TRUNCATE loyalty_programs` without `CASCADE` must now also name `loyalty_inactivity_rules`. The orchestrator should grep the carried tests and scripts for `TRUNCATE` of `loyalty_programs` before G2.
- **`loyalty_alert_notices` has no foreign key at all.** Deleting a program, membership, instrument or user never removes notice rows. **Every test that writes notices (through the step or raw) must delete them itself.** Command 14 counts the whole table and expects `0`. Cleanup order: notices (any time), rules (or let them cascade with their program), then the 42f-and-earlier order for transfers, stays, segments, instruments, observations, memberships, programs and members, and users and push subscriptions last.
- The overview, bookings, flights, redemptions, transfers, membership and inbox-read payloads are unaffected, because none of their schemas changed.

## Spec gaps (reported, not guessed past)
1. **BLOCKING for the implementer: retention re-pings a missing certificate every day.** D5 says notice rows "are removed 30 days after their due date". A `certificate_missing` finding's due date is the fee watch's expected-by date, which is **already past** while the finding exists. The finding persists for as long as the watch stays `overdue`, which can be until the next annual fee. So from 31 days after expected-by onwards, each run would go like this:
   1. The run finds no notice for the finding, so it sends a ping and records a notice.
   2. The purge then deletes that notice, because its due date plus 30 days is past.
   3. The next run finds no notice again, so the cycle repeats.

   The result is one ping per user per day, indefinitely. That breaks "a missing certificate is pushed once" (owner decision 2) and Negative control 8. The schema is the same whatever the fix. The rule needs an amendment before G2. Here is a suggestion, which the orchestrator must decide. Purge a row only when its due date plus 30 days is past **and** it matches no current finding. Equivalently, never purge a `certificate_missing` row while that membership's watch is still `overdue` for that expected-by date. Retention for the two dated kinds is unaffected, because their findings vanish once the due date passes. I4's retention assertion ("past due plus 30 removed, a younger one kept") should then seed a dated kind, or a certificate row whose finding is gone.
2. **The missing certificate's threshold value is not specified.** The spec says "a single threshold" and "threshold as a whole number". This contract fixes it at `0` and enforces that with a CHECK (Readings 4). If the orchestrator prefers another value, it must not be 7 or 30, and the CHECK must move with it before the migration is committed.
3. **The header count:** the brief allowed a note line. The count line itself is not edited, because command 12 would fail (Readings 1).
