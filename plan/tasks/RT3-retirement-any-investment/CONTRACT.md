# CONTRACT — RT3-retirement-any-investment
**Author:** contract-guardian
**Lease:** opened 2026-12-31T00:42:53Z · closed at G1 pass 2026-12-30 (see GATES.md)

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| packages/contracts/retirement.ts | Remove the exported const `RETIREMENT_SUBTYPES` and the exported function `isRetirementSubtype`. Rewrite the header paragraph "WHICH ACCOUNTS MAY BE LINKED" and the doc comment on `RetirementAccountChoiceSchema`. No schema, type or constant of the wire contract changes. | **Breaking by symbol, no wire change** (BUILD.md §9.2 row "Removed or renamed field/column"; the "deprecate first" step is waived, see the classification below). Header paragraph, the `RetirementAccountChoiceSchema` doc comment and the lines 2-3 wording are comment-only (additive class). |
| packages/contracts/retirement.test.ts | Drop the three `RT1-C10` cases and the two imports. Add `RT3-C1` (module exports neither name; `RetirementAccountChoiceSchema` parses subtype null and `'brokerage'`). | n/a (test) |
| migrations/ | none | n/a |
| db/schema.sql | none | n/a |

## Classification (§9.2) and why
Removing an exported symbol is the "removed field" row: **breaking**, and a compile-time break for any importer. It is not a wire break: no schema, field, type, constant value or payload shape changes, so no stored or transmitted value is reinterpreted, and the semantic-change-without-type-change trap does not apply to stored history (the rule is write-time only and nothing is stored under it).

The "deprecate first, keep both, migrate consumers, then remove" step is waived on a stated reason: the only importers are `apps/web/lib/retirementStore.ts` (two uses) and this contract's own test, both edited in this same task, and nothing outside the monorepo consumes `@b8/contracts/retirement` symbols. A deprecation window would keep a second, stale statement of the linkable-account policy alive, which is the exact drift this role exists to prevent. `apps/web/lib/retirementStore.ts` will not compile between G1 and the implementer's edit; that is expected and closes at G2 (`tsc` exit 0 and the grep for both names empty).

## Rationale
Owner decision RT3 D1 (2026-12-30) supersedes RT1 A0-1. Any `investment` account that is not a liability may be linked, whatever its subtype. The fifteen-subtype list was the only place the old rule lived, and it had a single consumer, so keeping the exports unused would leave a dead, misleading statement of policy. The two exports go, rather than the list being widened. The obvious alternative, a list extended with `brokerage` and `stock plan`, was rejected: it would still drop null-subtype and any future subtype, which D1 says must be accepted. `RetirementAccountChoiceSchema` keeps `subtype: string | null`, because the picker still shows the stored subtype and a null is now a normal eligible value. The eligibility predicate (`type = 'investment' AND NOT is_liability`) is enforced in SQL in the store, not in the contract, because both uses are SQL-side.

## Domain invariants preserved
- **Derived, not stored:** no new column or "current" value. `account_valuations` stays append-only. Readings remain derived by `latestValuationByAccount`.
- **Money:** integer cents per account, summed as integers; no float; the NUMERIC(14,2) text-to-cents parse is unchanged. `NOT is_liability` stays, so a debt balance is never summed as an asset.
- **Null semantics:** a linked account with no reading is `valueCents: null, valuedAt: null` and renders "—", never 0. `subtype: null` is eligible and offered.
- **Inheritance:** not applicable; no nullable column means "inherit".

## Migration
Not applicable. No migration is created. The check for this is `git diff --name-only HEAD -- migrations db/schema.sql | wc -l` printing `0`.

## Backfill / data correction required
- none. Accounts already linked stay linked. No rows change.

## Consumers checked
- `(cd apps/web && npx tsc --noEmit --incremental false)` → exit 0: every consumer still compiles after the two exports go.
- `grep -rnE "RETIREMENT_SUBTYPES|isRetirementSubtype" apps packages --include='*.ts' --include='*.tsx' --exclude-dir=node_modules --exclude-dir=.next --exclude='* 2.*'` → empty: the only former consumers were `retirementStore.ts` (two uses) and `retirement.test.ts`, both edited in this task.
- `GET`/`PUT /api/v1/retirement`, the page, the form, the edit dialog and the chart read `RetirementAccountChoice` / `RetirementSettingsResponse`, whose shapes are unchanged. No other package or outbound surface imports the removed names.
