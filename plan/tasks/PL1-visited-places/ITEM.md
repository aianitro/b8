# PL1 — Visited places (countries, US states, US national parks)

**Origin:** owner, 2026-12-16. Outside ROADMAP §5. Its own left-menu item and page.

**Tier: Full** (BUILD.md A8). New tables and a migration, new contracts, new routes. No money
arithmetic.

## Owner decisions (2026-12-16, answers to four questions)
- D1 People: the existing `household_members` (today Daniil, Iuliia and the owner). Each member gets
  a pin colour stored with the member; a future member appears automatically.
- D2 Map: bundled outline maps shipped with the app (World and US views, a switch between them). No
  tile server and no third-party map request at runtime. Visited places show coloured pins, one
  colour per person; where several people visited the same place, their pins sit side by side.
- D3 Record: per person per place, visited (yes/no) plus an optional year of first visit.
- D4 Parks: the 63 officially designated US National Parks only (not all NPS units).

## Required behaviour
1. New sidebar item (own entry, not under Travel/Trips) opening a new page.
2. Three buckets on the page: Countries, US states, US national parks. Each lists every place in
   its catalog, with a per-member tick and an optional year; counts per member per bucket
   (e.g. "Daniil 23 countries").
3. Map at the top of the page with pins per member colour for visited places (countries and states
   at a representative point, parks at their coordinates).
4. Catalogs are static reference data (countries list, 50 states + DC, 63 parks with coordinates)
   — the spec decides where they live (seeded table vs bundled module) and their source/licence.
5. Phone (390 px) usable, no sideways scroll; touch fields 16 px (globals.css rule).

## Out of scope
Linking places to trips or transactions; cities; photos; sharing outside the household.
