# TR1j — Filter /travel by year

**Origin:** owner, 2026-12-27: "travel: add filter by year". Owner answers to the orchestrator's
three questions: (1) the filter narrows the Upcoming/Past **lists only** — the map is untouched;
(2) **one shared year** — the existing `year` URL parameter (today only the roll-up's year) also
filters the lists, with an "All years" state in which the roll-up is hidden; (3) an item is in a
year when its period **overlaps** that year (a Dec–Jan trip is in both). Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). Changes how the /travel page loader reads its `year` parameter, so
not the tweak lane. No contract, schema, migration, money arithmetic or outbound surface (the
roll-up's figures and SQL are unchanged; only whether it is drawn). Stated to the owner 2026-12-27.

## Required behaviour
1. **`year` gains an All state.** `/travel` with no `year` (or an absent/invalid/repeated one) is
   **All years**: both lists unfiltered, and the roll-up section is NOT drawn (and its load is
   skipped). A valid `year` (2000–2100, four digits) filters the lists AND drives the roll-up exactly
   as today. Orchestrator default, owner may correct: All years is the default view (today's default
   was next year's roll-up).
2. **Overlap rule.** With a year Y, a list keeps an item iff it is dated and its period
   `[periodStart, periodEnd]` intersects `[Y-01-01, Y-12-31]`. Undated items (Past "Date unknown"
   group) are hidden while a year is chosen. Pure function in `lib/travel/travelPage.ts`, unit-tested
   (day/month/year precisions, spans crossing a year boundary, undated, boundary days).
3. **Composes with `who`.** Filters apply together (year AND who); the order and grouping of
   `groupForTab` are unchanged.
4. **Control.** A Year select beside the Upcoming/Past tabs: "All years" plus years. Which years it
   offers is for the spec to settle (e.g. every year any item in the household touches, newest first,
   plus the chosen one), but it must never offer a year outside 2000–2100. Choosing navigates to the
   URL (no client state); `tab`, `map` and `who` are kept. Phone: ≥44 px target, `text-base
   sm:text-sm`, no sideways scroll at 390 px.
5. **Every link keeps the year.** Tabs, map switch, member chips (already carry `year`) keep the
   chosen year, and carry NO `year` when All is chosen. The roll-up's ‹ › links move the shared year
   (and therefore the filter); they should keep `map` and `who` too.
6. **Empty result.** A year with no items in the open tab shows a plain one-line empty state naming
   the year, not a blank area.
7. **Map unchanged.** Map fills, pins, tooltips and counts ignore `year`.

## Out of scope
Filtering the map; filtering /travel/miles or /travel/[id]; a range of years; changing the roll-up's
start-year counting rule or its figures; any API route change.
