# TR1as3 gates

**Tier: Light** (A8), 2027-01-01. No contract surface, no migration, no outbound surface, no money
arithmetic. Not tweak lane: new crop logic, edge marks and an inset in server geometry for /travel/[id].
Stated to the owner in the first reply. G3 advisory.

| Gate | Result | Notes |
|---|---|---|
| G0 | ✅ 2027-01-01 | Spec by spec-writer, persisted verbatim (status set FROZEN). Accepted: threshold 5x not ~4x (TR1at ALPHA near 4.0x; stop rule if an existing fixture fires); zoom-out stops at the focused crop, inset carries the overview; no existing test edited; TripRouteZoom.tsx changes additively; probe adapted from TR1at. |
| G2 | ✅ 2027-01-01 | Implementer: #1–#13 pass (full suite 5225, probe `PROBE OK 77 checks`, FE-5 fails on HEAD as before-evidence; ALPHA ratio 3.52, no existing fixture fires; EAST section 20,215 B, inset 7,161 B, page +59,378 B). Orchestrator re-ran tsc (0), the 2 new + 4 existing route test files (115 pass), scope check (0 contract/migration/app/routeStops files), read both shrunk screenshots. Deviations accepted: 1.2 label line box, inline stroke styles on edge marks, RF-10 extra Tokyo leg. Three iCloud `* 2` copies reappeared after G2, moved to the session scratchpad. G3 skipped (Light, advisory). Open: inset focus rectangle is so small at coast-to-coast scale it reads like an icon. |
| G4 | ✅ 2027-01-01 | Owner go-ahead to commit and push (overview-box nit left open). |

## Implementer notes for G2 (proposed; the G2 row is the orchestrator's)

- **Existing tests that must change: none.** Acceptance #7 printed `0`; #4 gave the T7 counts (11 files, 306 tests).
- **G3 stop rule: not triggered.** No existing fixture fires at 5x: highest ratio with a 2+ stop G is 3.7793 (HNL-ORD with
  Zqchicago); ALPHA measures 3.5183 (table in EVIDENCE.md, T7).
- **B1: within budget.** EAST section 20,215 bytes, inset 7,161 bytes, page difference +59,378 bytes vs route absent.
- **#8 removed line:** one, the drawing loop's flight test replaced by `isFlightLeg` (same expression, shared per SPEC G1).
- **Reruns for load timeouts:** none needed (#5 and #6 green first time).
- Proposed G2 note: "#1–#13 green; probe `PROBE OK 77 checks`, FE-5 fails on HEAD as required; three iCloud copies moved
  out before the gates."
- Cost line: not measured by the implementer.
