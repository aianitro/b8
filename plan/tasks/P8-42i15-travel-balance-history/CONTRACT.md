# P8-42i15 CONTRACT

**Status:** DONE at G1 (2026-12-15). Not executed: the contract-guardian has no shell, so `tsc` and `vitest` were not run. The implementer runs acceptance #2 and #4 first.
**Change class (BUILD.md §9.2):** additive. No migration, no `db/schema.sql` change, no change to any existing schema, constant or type.

## Added to `packages/contracts/loyalty.ts`
- `LOYALTY_OBSERVATION_HISTORY_CAP = 400`
- `LoyaltyObservationHistoryReadingSchema`: strict object `{ asOf, balance, unit, source }`.
- `LoyaltyObservationHistorySchema`: strict object `{ membershipId, readings, truncated }`. `truncated` is a required boolean.
- `LoyaltyObservationHistoryResponseSchema = apiResponseSchema(LoyaltyObservationHistorySchema)`.
- Types `LoyaltyObservationHistoryReading`, `LoyaltyObservationHistory`, `LoyaltyObservationHistoryResponse`.
- Header route list: a `GET /api/v1/loyalty/memberships/[id]/observations` line and prose saying thirty endpoints in all (the earlier counts are left as written, following the file's own convention). The "no route updates or deletes an observation" paragraph is unchanged and stays true.
- The D3 ordering and D4 cap rules are in the doc comment above the schemas.

Reused, not restated: `calendarDate` (from gifts) for `asOf`, `LoyaltyUnitSchema`, `LoyaltyObservationSourceSchema`, `LoyaltyIdSchema`, and `LoyaltyWholeBalanceSchema` / `LoyaltyUsdBalanceSchema` for the balance form.

## Added to `packages/contracts/loyalty.test.ts`
New `describe` block at the end of the file with T42i15-C1, C2, C3 and C4 as specified.

## Judgement calls
1. **Balance is checked against its unit.** The reading carries a refinement: `balance` must be canonical for its `unit` (whole digits, or exactly two decimals for `usd`), the same rule `LoyaltyMembershipSchema` applies. A bare `z.string()` would let `"4.00"` pass for `points`. Spec D2 says "exactly as stored", and the per-unit scale CHECK guarantees that form, so a valid row always passes. The reading is therefore a refined strict object, not a bare one. Tests: C3.
2. **`readings` has `.max(LOYALTY_OBSERVATION_HISTORY_CAP)`.** D4 says never more than 400, so the schema says so too. A producer that forgets the cap becomes unparseable instead of silently unbounded. `truncated` is not cross-checked against the length, because a membership with exactly 400 readings is `false` and one with more is `true` and the count of the dropped rows is not in the payload. Tests: C4.
3. **Placement.** The new block sits directly after `LoyaltyMembershipSchema`, next to the shape it must agree with (the last reading equals the membership's current balance, unit, as-of and source). It is not at the end of the responses section.

## Pins outside contracts the implementer must update
- `apps/web/lib/loyalty.test.ts` line 414: `OK H1-H24` to `OK H1-H25` (spec D9).
- Any test that pins the endpoint count or the route-line list or the exact export list of `loyalty.ts`. I could not search for one (no shell), so run the whole contracts and web suites (acceptance #4, #6) and fix any such pin by one line.
- Spec text note: acceptance I2 describes the body as `{ ok: true, data: ... }`. The real envelope in `packages/contracts/envelope.ts` is `{ success: true, data: ... }`. Test against `success`.

## Pin updated after the orchestrator's G1 run
`packages/contracts/loyalty.test.ts`, test T42a-U7, line 125: `expect(responses.length).toBe(19)` became `toBe(20)`, because that test counts every export whose name ends in `ResponseSchema` and the new `LoyaltyObservationHistoryResponseSchema` is one. The rest of T42a-U7 was checked and needs no other change: the "carrying the full member number" check still yields only `LoyaltyMemberNumberResponseSchema` (the new schema has no `memberNumber` key), and the "envelope everywhere" loop picks the new schema up on its own (it accepts the error branch and refuses `{ success: true }` with no data). Not re-run by me (no shell).

## Not done, by design
No store function, route handler, component or domain helper. No registry change (spec D1, D9).
