# REVIEW-1 — PL2b-places-plan-trip
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer

## Falsification log
| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | Q4: the ended rule uses `<=`, or compares the start, or mishandles month/year ends | Read `tripHasEnded` (placePlans.ts:416, `e.start < t.start`), `tripPeriodBounds`/`periodPartBounds` (:388-410, the last day of the end unit via `daysInMonth`, year gives `-12-31`). Compared with `lib/domain/trips.ts` `periodEndOf`/`tripTab` (`periodEnd >= today` means upcoming): they are equivalent. Read I3 (plansTrip.test.ts:226): eight precision/boundary cases, plus a leap February checked against SQL. | REFUTED |
| 2 | Q4: `today` does not come from the same transaction as the write | createPlan/replacePlan call `todayOf(q)` inside `writing`'s txn. setPlanTrip reads `CURRENT_DATE` in the same `FOR UPDATE` select (store:433). checkTrip receives that today. No JS clock in the store, contract, route or pages (#22 is green and I confirmed by reading). | REFUTED |
| 3 | Q7: the exemption also applies on the link route | setPlanTrip calls `checkTrip` unconditionally when tripId != null (store:437-441). I5 line 306 asserts that the same ended trip is refused there. | REFUTED |
| 4 | Q7: the exemption is judged against the body rather than the stored value, so "No trip, save, then re-pick the ended trip" passes | replacePlan reads `trip_id` FOR UPDATE (store:366) and checks only when `tripId !== stored`. I7 lines 352-356 assert the 400 after clearing. | REFUTED |
| 5 | The Edit form silently drops a link when the options failed to load | `tripId` state is seeded from `plan.trip.id` (Form:97). There is exactly one `setTripId` (the select onChange), and that select is not rendered when `trips === null`. `sent` always includes `tripId` on a PUT (Form:127). UI4 asserts all of this. | REFUTED |
| 6 | The Edit form silently drops a link when the linked trip has ended or is beyond the 200 cap | `heldTrip` is rendered as the first `<option>` whenever `plan.trip` is not among the offered options (Form:105, 184), and the select value is the stored id. A save sends the stored id, which is exempt. | REFUTED |
| 7 | The Edit form silently drops a link when the trip is deleted after the page loaded | The form sends the stale id, the stored value is now NULL, so `checkTrip` runs and answers 400 `tripId: that trip does not exist.` That is visible, not silent. | REFUTED (acceptable) |
| 8 | A PUT without `tripId` leaves the old link (M11) | `body.tripId ?? null` is always written (store:368-374). I7 line 360 covers it. | REFUTED |
| 9 | A 23503 is mapped by code alone | `writeFailure` switches on `err.constraint === 'place_plans_trip_id_fkey'` (store:206-208). I15 lines 641-649 hand it real Postgres errors from both foreign keys. | REFUTED |
| 10 | The FOR KEY SHARE race: a trip delete slips between the check and the write | Traced the lock interleavings for createPlan, replacePlan (tripId != stored) and setPlanTrip with an initially unlinked plan. In each, the delete either waits on KEY SHARE and then cascades SET NULL onto the committed row, or commits first so the check finds no row and answers 400 with the missing sentence. | REFUTED |
| 11 | The FOR KEY SHARE race: lock order plan, then trip, deadlocks against the trip delete's trip-then-plan order | setPlanTrip locks the plan FOR UPDATE (store:432-434), then the trip FOR KEY SHARE (checkTrip). A trip DELETE locks the trip row, then its ON DELETE SET NULL action must update every plan with `trip_id = T`. When the plan ALREADY holds T and the link route re-sends T, each transaction waits on the other: deadlock (40P01). | CONFIRMED by reading → N1, INC-1 |
| 12 | The LEFT JOIN duplicates plans or members | `trips` is joined on its PK after the member join and grouped `BY p.id, t.id`. That is at most one trip row per member row, and `array_agg` is per plan. I12 covers it. | REFUTED |
| 13 | An inner join drops unlinked plans | The trips join is LEFT (store:142). | REFUTED |
| 14 | An unlinked plan gets `trip: null` | `planOf` spreads `trip` only when both `trip_id` and `trip_name` are non-null (store:172). C2 and I1 check the raw text. | REFUTED |
| 15 | The trip leaks into the ORDER BY | `PLAN_ORDER` is unchanged and has no `t.` column. | REFUTED |
| 16 | Q6 order is non-deterministic or ties are unbroken | `orderTripOptions` ends in `id`; `orderPlansForTrip` ends in `comparePlans`, which ends in `id`. loadTripOptions' pre-cap sort is `(periodStart, id)`. Copies are made, so inputs are not mutated. C5 and C7 use literal expected orders. | REFUTED |
| 17 | The 200 cap cuts before expansion or ordering | Options: `tripHasEnded` filter and the `(periodStart, id)` sort run in JS after `optionOf` expansion, then the slice, as Q6 specifies. Trip page: the slice comes after `orderPlansForTrip` (store:320). | REFUTED |
| 18 | Distance is off by one at a month end, a leap day or a year end | `dayNumber` is integer Gregorian arithmetic. `spanDistance` subtracts the earlier end from the later start and returns null on overlap. C4 literals cover 20, 1, 2 and 1. | REFUTED |
| 19 | The Add candidates include linked, past or orphan plans | `trip_id IS NULL`, plus `IN_CATALOG`, plus the `planIsPast` filter (store:317-319). Linked plans also carry `IN_CATALOG`, so orphans are hidden while their links stay. | REFUTED |
| 20 | The trip reads touch `budget`, `note` or a ledger table | Every trips SELECT lists exactly `id, name, precision, start_text, end_text` (store:256, 293, 312). There is no `transactions` reference. #21 is green. | REFUTED |
| 21 | Auth: the new route does work before the caller check | `callerOf` runs first (route:21-22), then the path id, then the strict body. | REFUTED |
| 22 | The new route returns 404 for an absent plan whatever the body says (Q5 line 28) | The body is validated before the store, so an absent plan with a malformed body answers 400, not 404. This is the same order as PL2's `PUT /plans/[id]`, and Q5 also says a malformed body is 400, so the spec contradicts itself. | CONFIRMED, minor → N3 |
| 23 | Responses conform to `PlanCreateResponseSchema` | `{tripId:null}` on an orphan plan answers the orphan via `planById`, which has no catalog filter. `PlanSchema.superRefine` rejects a non-catalog code, so that 200 body does not parse against its declared contract. I6 never parses it. | CONFIRMED → N2 |
| 24 | `PlanTripRefSchema.name.max(80)` (UTF-16 units) disagrees with the DB `char_length <= 80` (code points) | The trips write path uses `TripNameSchema .max(80)`, also UTF-16 units. A stored name is therefore at most 80 units, unless it was written by raw SQL. | REFUTED (route-written data) |
| 25 | The migration or schema has wrong delete semantics, or the Down fails with links present | SET NULL is named, the partial index exists, the Down drops the index, then the constraint, then the column. No deferred trigger is on `place_plans` UPDATE: the memberless trigger is `AFTER DELETE ON place_plan_members` (schema:2963). Blocks A to C are recorded at G1. | REFUTED |
| 26 | D6: the trip page's `loadPlaces` read widens what /trips/[id] exposes or breaks H26 | `loadPlaces` reads only `household_members` and `place_visits`, with no viewer and no ledger. Both viewers get the same bytes. The H26 script was green at G2 (#16). Side effect: if that read fails, the whole Places section shows the error sentence even though the plans loaded. | REFUTED for leakage; NIT N5 for coupling |
| 27 | The server/client boundary is broken | TripPlaces, PlacePlanForm and PlacePlanRow are `'use client'` and import only contracts, `next/*` and sibling client components. The store's import of `./domain/trips` is server-side. Both pages have no `'use client'`. | REFUTED |
| 28 | Phone: a long trip name or typed name widens the page | The trip `<Link>` carries `break-words` inside a block `<p class="min-w-0">`. TripPlaces' label is `min-w-0 flex-1 break-words` in a `flex-wrap` row. The select is `min-w-0 flex-1`. The harness (k) and the screenshots at G2 agree. I did not re-run them. | REFUTED (by reading plus G2 evidence) |
| 29 | A row renders the trip name in an aria-label or title, or inside a button | The name is visible text in the one `<a>` only. Unlink's aria-label uses the place label. The link sits outside every button. | REFUTED |
| 30 | The trip page's `ended` flag uses a different definition from the store's refusal | The page uses `tripHasEnded(trip.periodEnd /*domain periodEndOf*/, places.today)`; the store uses the contract's `tripPeriodBounds`. They are equivalent by reading, but they are two implementations of one concept. | REFUTED (equivalent) → NIT N4 |
| 31 | A raw-SQL trip row the DB CHECK accepts but the contract does not (e.g. day `2027-02-30`, allowed by the `[12][0-9]\|3[01]` regex) crashes the new code | `optionOf` and `tripHasEnded` throw RangeError. loadTripOptions then fails for every trip, so the field shows "Trips could not be loaded."; checkTrip answers 500; and on /trips/[id] the `tripHasEnded` call at page.tsx:62 is OUTSIDE the try, so the whole trip page answers 500 where it rendered before. The trips routes refuse such text, so this is reachable only by raw SQL. | CONFIRMED, low → N6 |
| 32 | Tests restate the implementation | I10's order check reuses `orderTripOptions`, but C5, C6 and C7 pin literal orders. UI4 is partly source-shape matching but is backed by static renders. | REFUTED (adequate) |
| 33 | The I15 race test is vacuous for the deadlock class | Every iteration starts with the plan UNLINKED, because the previous delete set it to NULL. The already-linked same-trip interleaving of #11 is never exercised. | CONFIRMED (gap) → N1 |

## Findings

### [NIT, fix recommended in-cycle] apps/web/lib/placePlansStore.ts:432-440 — the link route locks plan then trip, which deadlocks with a trip delete
**Failure scenario:**
1. Plan P has `trip_id = T`.
2. Tab B still shows P in /trips/T's Add list, or an API client re-sends `PUT /plans/P/trip {tripId:T}`.
3. At the same moment, someone deletes trip T.
4. setPlanTrip takes `FOR UPDATE` on P. The DELETE takes the lock on T, and its SET NULL action waits on P. checkTrip's `FOR KEY SHARE` on T waits on the DELETE.
5. Deadlock (40P01). After `deadlock_timeout`, Postgres aborts one side. `writeFailure` does not map 40P01, so the link answers 500, or the trips DELETE answers 500 (whichever waited first, typically the DELETE).

**Contradicts:** Q8 ("Trip deleted … No error"), negative control #19 ("never 500").

Fix: take the trip `FOR KEY SHARE` before the plan's `FOR UPDATE` in setPlanTrip, which matches the delete's trip-then-plan order. Add an I15 variant whose plan already holds T.

### [NIT] apps/web/lib/placePlansStore.ts:443 — unlinking an orphan answers a body that violates `PlanCreateResponseSchema`
`PUT /plans/<orphan>/trip {tripId:null}` returns 200 `{plan:{code:'ZZ',…}}`, and `PlanSchema` refuses a non-catalog code. Q5 requires both "200 with the plan" for an orphan unlink and "answers PlanCreateResponseSchema". The spec contradicts itself, so this needs an amendment: either answer the plan only when it is in the catalog, or relax the response type for this route.

### [NIT] apps/web/app/api/v1/places/plans/[id]/trip/route.ts:25-27 — absent plan plus malformed body answers 400, not 404
This conflicts with Q5's "404 … whatever the body says". It matches PL2's PUT ordering and Q5's own "malformed body is 400". I5 tests only well-formed bodies on an absent id. A spec wording amendment is enough.

### [NIT] apps/web/app/trips/[id]/page.tsx:62 together with packages/contracts/placePlans.ts:405 — two periodEnd implementations
The ended flag on the page comes from `lib/domain/trips.periodEndOf`; the store's refusal comes from the contract's `tripPeriodBounds`. They are equivalent today, and G1 accepted the duplication because of the layering rule. Still, no test asserts that the two agree for every precision. A follow-up should add a parity test over day, month (including a leap February) and year.

### [NIT] apps/web/app/trips/[id]/page.tsx:48 — the Places section depends on PL1 `loadPlaces` for its member dots
That read is the whole PL1 read, including the visit aggregation. If it fails, `places` becomes null and the section shows "Places could not be loaded." even though `loadTripPlaces` succeeded. A narrower member read, or a separate catch that falls back to no dots, would remove the coupling.

### [NIT] apps/web/app/trips/[id]/page.tsx:62 and placePlansStore.ts:245 — a malformed raw trips row crashes the new code
A row the DB CHECK accepts but the contract refuses (e.g. day `2027-02-30`) makes `tripHasEnded` throw outside the try, so /trips/<that id> answers 500 where it rendered before. The same row breaks the entire /places trip picker, and checkTrip answers 500. It is reachable only via raw SQL. A follow-up should move the ended computation inside the try and skip unparseable rows in `loadTripOptions`.

## Scope violations
- None found. Every changed or new file is in the Files-in-scope list. The A1 exclusion in the PL2-UI8 guard was accepted at G2. I did not run Block S (#20); G2 reports `grep-exit=1`.

## Inconclusive — requires execution
- INC-1 (N1), on `b8_pl2b_throwaway`:
  1. Seed a trip T `current_date+20..+40` and a plan P at `current_date+30` with one member and `trip_id = T`.
  2. Session 1 runs `BEGIN; SELECT trip_id FROM place_plans WHERE id=P FOR UPDATE;`.
  3. Session 2 runs `DELETE FROM trips WHERE id=T;`. It blocks.
  4. Session 1 runs `SELECT id FROM trips WHERE id=T FOR KEY SHARE;`.
  5. Expect `ERROR: deadlock detected` (SQLSTATE 40P01) in one session within about 1 s.
  For the end-to-end version, add a loop variant of I15 with 20 iterations of `Promise.all([linkTo(P,{tripId:T}), deleteTrip(T)])` where P is linked to T via raw SQL before each iteration. Expect some iteration to return 500 on either call.
- INC-2 (N2): in an integration test, seed an orphan plan `('country','ZZ')` linked to a live trip, call `PUT …/trip {tripId:null}`, and assert `PlanCreateResponseSchema.safeParse(r.body.data).success === false`. That result confirms the contract mismatch.
- INC-3 (N6): run `insert into trips (name,precision,start_text,end_text) values ('ZQPL2B Bad','day','2031-02-30','2031-02-30')` (the CHECK accepts it), then `curl` /trips/<id> on the #18 build and expect status 500. Also load /places and expect the "Trips could not be loaded." sentence.
