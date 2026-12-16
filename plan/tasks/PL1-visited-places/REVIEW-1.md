# REVIEW-1 — PL1-visited-places
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (fresh dispatch, read-only; persisted by the orchestrator)

## Falsification log (summary of 42 hypotheses)
REFUTED: read-scope writes (403 via `scopePermits`, I12); side effects before auth; no-credential
access (401); cross-member access (one household, S6); SQL injection (all parameterised; `idFrom`
regex + int4 ceiling); malformed member ids; out-of-catalog codes on PUT (`isPlaceInCatalog`);
orphan DELETE and malformed DELETE codes; JS clock for the year ceiling (Postgres `CURRENT_DATE`);
future year; malformed bodies (`z.strictObject`); repeated PUT churn (`IS DISTINCT FROM`); null year
stored as 0; concurrent duplicate rows (single upsert on the unique key); count multiplication and
orphan counting; null counts; PATCH colour race (shared advisory lock); PATCH vs insert race;
9th-member colour; backfill order; down residue; runtime map library / outbound URL (generator
packages devDependencies only, geometry rendered server-side); vacuous #24; null year rendering;
malformed typed years; optimistic UI drift; untick-with-year confirmation; bad URL params; field
sizes; tap targets; non-goal breaches; foreign-table reads; money figures; server-only import in
client files; far-park note names.
CONFIRMED: #19 (N1), #29 (N3), #35 (N4), #36 (N2). INCONCLUSIVE: #30 (Enter then blur double PUT).

## Findings
- **N1** `apps/web/lib/placesStore.ts:188` — PATCH to the key the member already holds returns 400 when another member shares it (possible past 8 members or under REPEATABLE READ); S11 says 200. Fix: early 200 when stored `pin_color` equals the request. `PlacesMembers.tsx:65` likewise disables the member's own option.
- **N2** `apps/web/app/places/page.tsx:35` — bare `catch {}` shows the error line but logs nothing; add a server log.
- **N3** `apps/web/components/PlacesVisitCell.tsx:49-55` — `router.refresh()` not awaited; control re-enables showing the stale value; repeat request is idempotent.
- **N4** `apps/web/components/PlacesList.tsx:58,72` — fixed `w-44` member columns overflow at 640–760 px with 4+ members (outside the gated case).

## Scope violations
None found by reading; #22 is authoritative.

## Inconclusive — requires execution
Enter then blur in the year field: assert exactly one `PUT …/country/AU` with `{"year":2010}`.
