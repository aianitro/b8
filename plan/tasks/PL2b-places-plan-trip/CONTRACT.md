# PL2b-places-plan-trip — CONTRACT (G1)

Author: contract-guardian. Source of truth: SPEC.md (G0-frozen, amendments A0a to A0c). Nothing outside `migrations/**`, `db/schema.sql` and `packages/contracts/**` was edited by this step (this file is the task record).

## Classification (BUILD.md section 9.2)

**ADDITIVE.** Every PL2 and PL2a request and response that is valid today stays valid and byte-identical.

| Change | Why additive |
|---|---|
| `place_plans.trip_id INTEGER` nullable, FK `place_plans_trip_id_fkey` to `trips(id)` `ON DELETE SET NULL`, partial index `place_plans_trip_idx` | New nullable column; every existing row gets NULL; no key, check or trigger touched; no row rewritten, no backup needed for the Up. |
| `PlanSchema.trip` optional | An unlinked plan has no `trip` key (not `null`), so an unlinked body is byte-identical. |
| `PlanWriteRequestSchema.tripId` optional nullable | A body without it still parses; the parsed output has no `tripId` key. |
| New schemas and pure functions | New names only. |

Side effect on a neighbour (stated, not a break): deleting a `trips` row now sets `place_plans.trip_id` to NULL. The trips DELETE route is not edited and answers as before.

**Behavioural note for the implementer (not a type change):** a PUT replaces the whole plan, so a PUT without `tripId` UNLINKS the plan (as a PUT without `name` clears the name in PL2a). The Edit form must always send the plan's current `tripId`, including when the options failed to load.

## Files written

- `/Users/andreianpilogov/Documents/b8/app/migrations/1794400000000_place_plan_trip.sql` (new; Up and Down; header carries the `\copy` backup for the Down, which discards links only).
- `/Users/andreianpilogov/Documents/b8/app/db/schema.sql` (column after `place_name`, FK constraint named `place_plans_trip_id_fkey`, index `place_plans_trip_idx`, a `trip_id` comment block; the table header sentence that began the line `-- trip link, no user column` is rewritten, A0c).
- `/Users/andreianpilogov/Documents/b8/app/packages/contracts/placePlans.ts` (additions only).
- `/Users/andreianpilogov/Documents/b8/app/packages/contracts/placePlansTrip.test.ts` (new; PL2b-C1 to C8 plus a read-shape block; well over 35 tests counting table rows).
- `packages/contracts/index.ts` unchanged (`export * from './placePlans'` covers every new name). `trips.ts` unchanged and not imported.

## Exact exports added to `packages/contracts/placePlans.ts`

Schemas and types:
- `PlanTripRefSchema` / `PlanTripRef`: strict `{ id: positive int4, name: string 1..80 }`.
- `PlanSchema` gains `trip?: PlanTripRef`. Absent means unlinked. `null` and `{}` are refused.
- `PlanWriteRequestSchema` gains `tripId?: positive int4 | null`. Absent and `null` both mean no trip.
- `PlanTripWriteRequestSchema` / `PlanTripWriteRequest`: strict `{ tripId: positive int4 | null }`, key required. Body of `PUT /api/v1/places/plans/[id]/trip`; response is the existing `PlanCreateResponseSchema` `{ plan }`.
- `PlanTripOptionSchema`: strict `{ id, name (1..80), periodLabel (non-empty), periodStart (YYYY-MM-DD), periodEnd (YYYY-MM-DD) }`. Five keys, never a note or a figure.
- `TripPlacesSchema` / `TripPlaces`: strict `{ today, linked: Plan[], available: Plan[] }`. Page read, not a route.

Constant: `PLAN_TRIP_OPTIONS_CAP = 200`.

Types and pure functions (integer calendar arithmetic, Gregorian leap rule, no platform date object, no clock):
- `interface DaySpan { start: string; end: string }` (inclusive, both `YYYY-MM-DD`).
- `type TripPeriodPrecision = 'day' | 'month' | 'year'`.
- `interface PlanTripOption { id; name; periodLabel; periodStart; periodEnd }` (the type the order function takes; the store returns objects of this shape).
- `planSpan(date: string): DaySpan` — day plan `[d, d]`; month plan first to last day of the month (`2028-02` ends on the 29th, `2100-02` on the 28th). Throws `RangeError` on a malformed date.
- `tripPeriodBounds(precision, startText, endText): DaySpan` — `start` is the first day of the start text, `end` the LAST day of the end text (day itself, last day of the end month, 31 December). Throws `RangeError` on text not in the precision's shape or reversed.
- `tripHasEnded(periodEnd: string, today: string): boolean` — `periodEnd < today`, strictly. A trip ending today has NOT ended. `today` is the database's `CURRENT_DATE` text.
- `spansOverlap(a: DaySpan, b: DaySpan): boolean` — inclusive; a trip ending on the plan's first day overlaps.
- `spanDistance(a: DaySpan, b: DaySpan): number | null` — whole days from the earlier span's last day to the later span's first day; `null` when the spans overlap (never zero, never negative). Symmetric.
- `orderTripOptions<T extends PlanTripOption>(options: readonly T[], planDate: string | null): T[]` — overlap group first (periodStart, periodEnd, id), then others by distance, periodStart, id. `null` or an unparseable date: whole list by periodStart, periodEnd, id. Returns a new array.
- `orderPlansForTrip<T extends PlanOrderKey>(plans: readonly T[], trip: DaySpan): T[]` — overlap group in `comparePlans` order, then others by distance, then `comparePlans`. Returns a new array. `trip` comes from `tripPeriodBounds`.

Error codes: none new. The store owns the fixed sentences (`tripId: that trip does not exist.`, `tripId: that trip has ended.`, `Trips could not be loaded.` and the rest of Q3/Q9 text) as exported constants; they are not in the contract, as `DUPLICATE_PLAN_MESSAGE` is not.

## Deviations from SPEC.md, with reason

1. **Extra exports** `planSpan`, `tripPeriodBounds`, `tripHasEnded`, `spansOverlap`, `DaySpan`, `TripPeriodPrecision`, `PlanTripOption`. The spec lists "span/distance/orderTripOptions/orderPlansForTrip" without names. The ended rule (Q4) and the periodEnd derivation are one definition used by the store, the components and the tests; leaving them to each module is the divergence this role exists to prevent. `trips.ts` could not be imported (layering), so they are re-derived here.
2. **`spanDistance` returns `null` on overlap** rather than a tagged object. C4 requires "reports overlap, never a negative distance"; `null` is the unambiguous signal and `spansOverlap` is exported for the boolean.
3. **`PlanTripRefSchema.name` max 80.** The trips table CHECK bounds a name at 80 characters; the contract states the same bound so a longer name cannot be wired through. The spec only says non-empty.
4. **Today-literal types reuse the existing `TodaySchema` shape;** the new `periodStart` and `periodEnd` use a day-only check, same rule.
5. **DB check (`ON DELETE SET NULL` count in #24):** the schema comment block above `CREATE TABLE place_plans` also contains the words, which only raises the count; the constraint line itself is the required one.

No other deviation. The unique key, the memberless-plan trigger, `place_plan_members` and `place_name` checks are untouched.

## For the implementer

- The store must tell the trip foreign-key violation apart from the member one by the violated constraint name (`place_plans_trip_id_fkey`), never by SQLSTATE 23503 alone.
- Read only `trips.id, name, precision, start_text, end_text`. Compute `periodStart` and `periodEnd` through `tripPeriodBounds` (or equivalent SQL that agrees with it) and `ended` as `periodEnd < CURRENT_DATE` read in the same transaction as the write; the Q7 exemption (body `tripId` equals the stored `trip_id`) applies to POST/PUT only, never to the link route.
- Join `trips` with a LEFT JOIN placed so member aggregation is not multiplied; the plan ORDER BY must stay equal to `comparePlans`.
- Do not use the words `budget`, `transactions`, `accounts` or the other #21 words anywhere in `placePlansStore.ts`, including comments (A0b: reword line 3).
- Acceptance commands that depend on this step: #2, #4 (contracts part), #7 to #11, #24 (with A0c's fourth check `grep -c "^-- trip link, no user column" db/schema.sql` giving 0).
