# PL3-places-map-detail — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
Better offline SVG map (owner chose it over self-hosted or hosted tiles, so PL1 D2 stands): finer
outlines, easier and deeper zoom, bundled public-domain cities shown by zoom. No contracts, schema,
migration, money or outbound surface; generator + bundled data + zoom wrapper exceed the tweak lane.
Stated to the owner 2026-12-26.

## G0 — PASS 2026-12-26 (orchestrator)
Spec from spec-writer (fresh dispatch), persisted verbatim to SPEC.md, then A0 appended (open-question
defaults accepted; U3 and D7 wording clarified; stop rule on budgets). Toolchain T2 51, T3 0, T5 0,
T6 1, T7 0; T1 left to the implementer's first command. Frozen (`.frozen`). G1 n/a (Light).

## G2 return A1 — 2026-12-26 (orchestrator)
Implementer stopped before editing source: D8 fixed-population ranges unreachable (US has 5 cities of
the level-1 size), US 2x vertex floor above what states-10m holds (max 1.66x), 7 `-99` iso records.
A1: rank-based minimum levels per view, revised D8 floors, US floor 1.4x, `-99` → XK / SO. Returned
to the same implementer (findings on the same task).

## A2 (G2, orchestrator, 2026-12-26) — recorded here; the scope guard blocks writes to the frozen SPEC.md
Acceptance command fixes, no behaviour change: #19 runs `git status --porcelain -uall` (git collapses an
untracked directory); #20 runs under `bash -c` (zsh aborts on the unmatched `--include` glob).
Implementer deviations 1–10 in EVIDENCE.md accepted (world frame still fitted to 1:110m land so pins
and viewBox are unchanged; 15 pin-only countries stay pin-only; far 1:50m pieces go to otherLand; city
layer counter-zoomed as a whole; capture-phase scroll listener because the main pane scrolls).

## G2 — PASS 2026-12-26 (orchestrator)
Implementer reported #1–#22 green (with A2), H1–H10 37 PASS / 0 FAIL, M1–M15 each caught; full suite
184 files / 2523 tests. Orchestrator re-ran: six Places test files 41 passed, `--check` exit 0, status
matches the allowlist. PlacesMapZoom diff read (wheelDecision obeyed, no data import). Screenshots
viewed (shrunk): Europe 8x labels spaced, Paris omitted under the France pins (D10), Italy 32x coast
smooth. World render about 3% under its raw cap. Open: delivered /travel HTML is large because the RSC
payload repeats the map markup (not budgeted by D5); not tried in Safari or on an iPhone.

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G4 — PASS 2026-12-26 (orchestrator)
Committed `39bb59c` on local main; pre-commit suite green. Push awaits the owner.
