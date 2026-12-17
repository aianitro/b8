# REVIEW-1 — PL2-places-plans
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (fresh dispatch, 2026-12-16). Persisted by the orchestrator: findings verbatim, falsification log condensed to hypothesis → result.

## Falsification log (condensed)
1. Mark-visited not atomic → REFUTED (one statement: members CTE + upsert + delete, inside one transaction).
2. Mark-visited not idempotent under concurrent taps → REFUTED (`FOR UPDATE`; second caller gets `marked:false`; I14 runs on separate clients).
3. SQL year rule differs from `yearForMarkedVisit` → REFUTED (update only when `first_year IS NULL`).
4. Year above the PL1 ceiling or 0 → REFUTED (plan must be past; ranges match).
5. Concurrent PUT moves plan to the future while mark-visited waits → REFUTED (EvalPlanQual re-reads the row).
6. Not-past rule reads a JS clock → REFUTED (`CURRENT_DATE` on the transaction client).
7. PUT keeping a now-past date accepted → REFUTED (I8).
8. PUT member replacement deleted by the memberless trigger → REFUTED (deferred; G1 probe, I8).
9. Concurrent deletion of two members wrongly deletes a plan → REFUTED.
10. Trigger `FOR UPDATE` deadlocks with PUT/DELETE/visited during a member delete → CONFIRMED by reading (N1).
11. Duplicate create or PUT onto another key answers 500 → REFUTED (`ON CONFLICT DO NOTHING` / 23505 → 400; I6, I8).
12. Unknown member leaves a stranded plan → REFUTED (rowCount check, 23503 → 400; I7).
13. SQL order differs from `comparePlans` → REFUTED (key-by-key; I10).
14. `memberIds` unordered → REFUTED.
15. Orphan listed/pinned/undeletable → REFUTED (I11).
16. Memberless plan in GET → REFUTED (inner join).
17. `who` filter drops other members' dots or ignores who → REFUTED (U2, UI1, I18).
18. P8 suppression uses only shown visits → REFUTED (full visits passed).
19. PL1 filled-pin markup changed / `plans=[]` differs from no prop → REFUTED (UI2 sha256 pinned to HEAD 7df8bf9).
20. Hollow pin carries fill or `data-pin` → REFUTED.
21. Planned-only region shaded → REFUTED.
22. Read-scope token can write / reads before auth → REFUTED (I17).
23. Error bodies leak values → REFUTED.
24. Form reads a clock / client-side `min` → REFUTED.
25. Server-only module in a client bundle → REFUTED.
26. Dots and actions accessible → PARTIAL (N2).
27. A gate passes without the behaviour → REFUTED.
28. Integration tests read a clock → REFUTED.
29. Figures or real data in tracked files → REFUTED.
30. PUT absent id + past date answers 400 not 404 → REFUTED as a defect (N3).

## Findings

### [NIT] N1 — `migrations/1794200000000_place_plans.sql:159` (trigger `FOR UPDATE`) with `apps/web/lib/placePlansStore.ts:197-202`, `:210`, `:221`: possible deadlock, answered as 500
Plan X has members a and d. T2 deletes member d (the cascade row-locks membership row (X,d); the deferred trigger is queued). Before T2 commits, PUT X (T1) takes `FOR UPDATE` on X and deletes X's member rows, waiting on (X,d). T2's COMMIT runs the trigger, which waits on X held by T1 → 40P01. If T1 is chosen, PUT answers 500; if T2, the PL1 member delete fails. DELETE and visited hit the same pattern. No corruption; tiny window. Fix options: map 40P01/40001 to a retry or a 400 in `writing()`, or take the plan lock with `FOR NO KEY UPDATE` (still conflicts with `FOR UPDATE`; needs a design note).

### [NIT] N2 — `apps/web/components/PlacePlanRow.tsx:96`: the Edit button has no accessible name naming the place
Yes and Remove carry `aria-label`s naming the place; Edit does not, so a screen reader announces "Edit" once per row with no way to tell rows apart. Same for the Remove-confirm button (line 108) and Keep (line 110).

### [NIT] N3 — `apps/web/lib/placePlansStore.ts:195-198`: PUT checks the date before existence
A PUT to an absent id with a past date answers 400, not 404. The spec does not order the checks; conforms. Precedence recorded.

## Scope violations
None seen. Every changed file is inside the #22 allow-list; contracts additive; `GET /places` and PL1 files unchanged.

## Inconclusive — requires execution
N1 repro with two psql sessions on `b8_pl2_throwaway` (members a, d; plan X with both): A `BEGIN; DELETE FROM household_members WHERE id=<d>;` (open); B `BEGIN; SELECT 1 FROM place_plans WHERE id=<X> FOR UPDATE; DELETE FROM place_plan_members WHERE plan_id=<X>;` (blocks); A `COMMIT;` → expected `ERROR: deadlock detected` in one session.
