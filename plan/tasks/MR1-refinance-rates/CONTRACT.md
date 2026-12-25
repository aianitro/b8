# CONTRACT — MR1-refinance-rates
**Author:** contract-guardian
**Lease:** opened 2026-12-24T23:52:13Z · closed 2026-12-24T23:53:46Z

## Change
| File | Change | Class (§9.2) |
|---|---|---|
| `packages/contracts/mortgageRates.ts` | New file: series-id, reason, point, series, rates and response schemas with inferred types | additive |
| `packages/contracts/mortgageRates.test.ts` | New file: named tests MR1-C1 to MR1-C4 | additive |
| migrations, `db/schema.sql` | No change | none |

## Rationale
The source's terms forbid storing its data, so there is no table behind this shape. Each series carries its
own status, so one failed request cannot remove the other; a source failure is part of a 200 body. An
unavailable series carries only a reason from a closed set and every object is strict, so upstream free text
(which can echo the key) has no field to travel in. Rates stay as the published decimal strings. The pair is a
tuple in a fixed order. Consumers import `@b8/contracts/mortgageRates`; it is not in `index.ts` or
`CONTRACT_SCHEMAS`. The calendar check reuses `tripDaysInMonth`; `parsePlanDate` has a year range this
contract does not, and would pull in the places catalog.

## Domain invariants preserved
- **Derived, not stored:** nothing is stored or cached.
- **Money:** none. A rate is a positive percent as decimal text, never a JSON number.
- **Null semantics:** a missing reading is absent, never zero; `staleDays: null` means not stale.
- **Inheritance:** not applicable.

## Migration
None.

## Backfill / data correction required
None.

## Consumers checked
Both files are new and no existing export changed. Run by the orchestrator: apps/web `tsc --noEmit` exit 0.
