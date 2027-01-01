# TR1as gates

**Tier: Light** (A8), 2027-01-01. No contract surface, no migration, no outbound surface, no money
arithmetic. Not tweak lane: new section + server geometry on the /travel/[id] route. Stated to the
owner in the first reply. G3 advisory.

| Gate | Result | Notes |
|---|---|---|
| G0 | ✅ 2027-01-01 | Spec by spec-writer, persisted verbatim. Accepted deviations: C1 new read-only store function for this item's city points (TripDetail strips lat/lon; widening it would be a contract change); PL1-UI7 / PL2-UI7 importer lists gain `lib/places/routeMap.ts` (TR1al precedent). Decisions taken in spec: literal D1 (no date inheritance), literal D2 (only cities suppress; US + park = two stops), typed places never stops, hidden-from-list cities still stops; crop 15 % pad, min span 115.2 u, aspect 1:1–2:1; byte budget 60,000 per section (estimate; implementer stops at G2 if infeasible). |
| G2 | ✅ 2027-01-01 | Implementer: #1–#14 pass under A1 (full suite 4664, integration 54 fails = H-TR1ae-a baseline set, probe `PROBE OK 43 checks`, build green; Europe section 41,291 B, US 22,957 B, PR-9 delta 98,389 B). Orchestrator re-ran tsc (0), the 5 new/edited test files (51 pass), scope check (0 contract/migration/route/geometry files) and read both shrunk screenshots. Deviations accepted: RM-4 whole-frame fixtures changed (spec pairs never fill the frame), index keys for land paths, aria-hidden legend numbers. G3 skipped (Light, advisory). |
| G4 | ✅ 2027-01-01 | Owner go-ahead to commit and push. |

## A1 (orchestrator, 2027-01-01) — amends F4, RM-6, RM-7, RM-13, D5, PR-2, T3
Implementer stopped under F5: the Europe crop's whole intersecting rings measured ~102 KB (RU, GL, NO whole rings). Measured alternatives: clip 81 KB; clip + RDP 0.1 units 49 KB.
- **F4 amended.** Each intersecting ring is CLIPPED to the viewBox grown by 5 % of its width on every side (Sutherland–Hodgman against that rectangle, on unrounded absolute points parsed from the `M`/`l`/`z` text), then simplified with Ramer–Douglas–Peucker at tolerance `0.4u` (u = viewBox width / 480, i.e. ~0.4 CSS px at the 480 px display width); a ring left with fewer than 3 points is dropped; emitted as `M x y` then relative `l` steps, `z`, each number rounded once to 2 decimals (D4). Geometry files stay untouched. The whole-frame case (F3) uses the same pipeline.
- **RM-6** now asserts on emitted rings (all points inside the grown box, FR and IT present, no ring from BR/AU/CN/US/GF), not on substrings of the source text. **RM-7** adds: a ring crossing the box edge is clipped (points on the grown box edge), a ring collapsing under RDP to < 3 points is dropped, relative offsets accumulate correctly. **RM-13** budgets unchanged (60,000 / 60,000 / whole-world limit); PR-9 140,000 unchanged.
- **D5 / PR-2.** The svg `aria-label` uses the bare stop name (city name without its country or state; parks `<name> NP`; places their catalog name), so commas separate stops only. PR-2's expected string stands. The legend keeps S7 labels.
- **T3.** `packages/contracts/loyalty 2.ts` and `loyalty.test 2.ts` (gitignored iCloud copies) stay; known, scope guard blocks moving them (as TR1ac). Not a blocker.

## Existing tests changed (implementer, 2027-01-01)

| File | Assertion | Change | Why |
|---|---|---|---|
| `apps/web/lib/placesUi.test.ts` | PL1-UI7 | expected importer list `['components/PlacesMap.tsx', 'lib/places/stateShape.ts']` becomes `['components/PlacesMap.tsx', 'lib/places/routeMap.ts', 'lib/places/stateShape.ts']`; nothing else in the file changed | the Route map reads both outline sets on the server, as `stateShape.ts` does (SPEC "Existing tests that must change") |
| `apps/web/lib/placePlansUi.test.ts` | PL2-UI7 | the same list change in its one `toEqual`; nothing else changed | same |

No other existing test was edited. T7 holds seen: H-TR1ae-a, 54 integration failures, identical before and after. The
full unit suite was green on the baseline and after the change; `yearEndMoves.test.ts` did not fail either time.
