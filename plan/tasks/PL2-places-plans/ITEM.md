# PL2 — Planned visits on the Places page

**Origin:** owner, 2026-12-16: "places: future plans (could be exact date or month + could be country,
state or national park)". Follow-up to PL1 (`05b7780`) and PL1a–PL1e. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). New table + migration and new contract types/schemas for plans. No money
arithmetic, no outbound surface. Stated to the owner 2026-12-16.

**Owner answers (2026-12-16, orchestrator's recommended option chosen on all four):**
- D1 Per member: a plan names one or more household members (like visits); the Show switch / `?who=`
  filters plans as it filters visits.
- D2 Map: planned places draw as HOLLOW pins (outlined teardrop/dot in the member's colour, no region
  fill). Visited shading is unchanged. The legend gains a "Planned" entry.
- D3 After the date: a past plan is flagged "Did you go?"; one tap marks the place visited for the
  plan's members (first-visit year from the plan's date, without overwriting an existing visit's year)
  and removes the plan; or the owner dismisses (deletes) it.
- D4 Separate from /trips for now: no trip link, no read of trips tables.

## Required behaviour
1. **A plan** = one place (kind country | state | park, code from the existing catalog in
   `packages/contracts/placesCatalog.ts`) + a date with precision: exact day (`YYYY-MM-DD`) or month
   (`YYYY-MM`) + one or more members. Spec decides storage (one row per member vs a plan with a member
   set) and whether the same place may be planned twice for one member at different dates.
2. **Dates.** A new plan's date is not in the past (today or later for a day; current month or later
   for a month), validated by a pure contract function taking "today" as a parameter, as PL1 does for
   the year ceiling. An existing plan may become past by time passing; that is the D3 state.
3. **Add / edit / delete** from /places: an Add plan control (place picker across the three kinds,
   day-or-month date field reusing the month-or-day pattern of the trip form from TR1d where it fits,
   member checkboxes). Edit and delete each plan.
4. **Upcoming list** on /places: plans soonest first (a month plan sorts as its first day), showing
   place, date (e.g. "12 Mar 2027" or "Mar 2027"), members' colour dots; past plans grouped at the top
   as "Did you go?" with Yes (mark visited, D3) and Remove. Respects `?who=`.
5. **Map:** hollow pins per D2, in both World and US views, both browser teardrop and installed-app
   dot styles (PL1e), counter-scaled with zoom (PL1c). A place both visited and planned by the same
   member shows the visited pin only (spec confirms). Legend entry "Planned".
6. **Mark visited (D3)** is one server-side statement/transaction: upsert visits for each member of
   the plan (keep an existing non-null first_year; otherwise set the plan's year, which is ≤ the
   current year by construction once past), delete the plan. Idempotent on retry.
7. Phone: no sideways scroll at 390 px; fields `text-base sm:text-sm`. Server component stays a server
   component; no geometry in a client bundle (PL1-UI7). Gift surface check per memory (new route in
   ROUTES, page already registered). No figures in tracked files.

## Out of scope
Trip links (D4); notifications/push about upcoming plans; dashboard cards; the chat agent tool;
cities or places outside the catalog; plan notes beyond what the spec finds necessary.
