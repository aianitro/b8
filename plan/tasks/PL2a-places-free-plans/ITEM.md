# PL2a — Free-form places in planned visits

**Origin:** owner, 2026-12-24: "places: free form place in future plans". Follow-up to PL2 (`b1e1b22`).
Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). Changes the `place_plans` schema (migration) and `packages/contracts/placePlans.ts`.
No money arithmetic, no outbound surface. Stated to the owner 2026-12-24.

**Owner answers (2026-12-24, orchestrator's recommended option chosen on all three):**
- D1 Map: a free-form place is pinned on its parent country or US state, with the same hollow planned
  pin as a catalog plan. No geocoding, no outbound call.
- D2 "Did you go?" Yes: each member of the plan gets a visit for the PARENT country/state (existing
  non-null year kept, as PL2), and the plan is removed. The typed name is not stored as a visit.
- D3 Parent required: every free-form place names a parent that is a country or a US state from the
  PL1 catalog (not a park).

## Required behaviour
1. **A free-form plan** = a typed name (e.g. "Kyoto", "Big Sur") + parent (kind country | state, catalog
   code) + the PL2 date (day or month) + one or more members. Catalog plans (country/state/park) keep
   working unchanged; existing rows need no rewrite. Spec decides storage (e.g. nullable `place_name`
   column on `place_plans`, CHECK so a name only appears with kind country/state), name rules (trimmed,
   non-empty, length cap, no control characters), and the uniqueness key (two different names in the
   same parent on the same date are two plans; same name differing only by case/spaces is one).
2. **Add / edit** on /places: the Add plan form lets the person either pick a catalog place (as today)
   or type a place name and pick its country/state. Edit can switch between the two. Fields
   `text-base sm:text-sm`.
3. **Planned list** shows the name with its parent, e.g. "Kyoto, Japan" / "Big Sur, California";
   sorting per PL2 `comparePlans`, extended deterministically for the name.
4. **Map:** hollow pin at the parent's pin position (spec: dedupe when a member has a catalog plan and/or
   several free-form plans in the same parent; visited-over-planned rule from PL2 applies to the parent).
5. **Mark visited** per D2, still one statement; idempotent; an orphan parent is refused as PL2.
6. Phone: no sideways scroll at 390 px; long names wrap between words. Server component stays a server
   component; no geometry in a client bundle. Gift surface: routes unchanged unless spec adds one.
   No figures in tracked files; no real place names of the household in fixtures beyond generic examples.

## Out of scope
Geocoding or exact coordinates; free-form VISITS (place_visits unchanged); parks as parents; trip links;
notifications; the chat agent tool.
