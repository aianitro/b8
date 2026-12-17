# PL1a-places-fill — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
Adds a `who` URL parameter to the /places loader plus region fills and chip focus. No contracts,
schema, migration, money or outbound surface; fills are Tailwind classes, not contract hexes. A loader
change, so not the tweak lane. Stated to the owner 2026-12-16; owner answered "yes".

## G0 — PASS 2026-12-16 (orchestrator)
Spec from spec-writer (fresh dispatch, persisted verbatim). Amendment A0: PL1a-W8 slate-scan scoped to
Places files (HEAD already uses bg-slate-50/100/900 elsewhere); open-question defaults 1–6 accepted.
Toolchain: T1 tsc exit 0 on HEAD; T2 psql `1`; T3 Chrome present; T4 dataless count 0. Ramp contrast
re-measured by the orchestrator: all D10 floors hold (thinnest: step 1 vs white 2.56 over 2.4).
Frozen (`.frozen`). G1 n/a (Light).

## G2 return A1 — 2026-12-16 (orchestrator)
Implementer stopped on #12: D1 hexes were Tailwind v3 slate (v4 paints #90a1b9/#62748e/#314158;
verified in theme.css). A1 amends D1 to the v4 values and H6 to match D6; deviations 1–5 accepted.
Returned to the same implementer (findings on the same task) to finish #6, #12, mutations, EVIDENCE.md.

## G2 — PASS 2026-12-16 (orchestrator)
Implementer reported #1–#14 green as written after A1 (#6 160 files / 1778 tests; #12 173 ok, both
widths), M1–M9 each killed (non-kills the spec predicted are explained in EVIDENCE.md, none survives).
Orchestrator re-ran: tsc 0; the four Places unit files 36 passed; allowlist grep-exit 1. Diff read:
ramp classes from fill.ts, stepped paths carry no fill attribute, select is a sibling of the chip
Link inside the 44 px swatch hit box. Screenshots viewed (shrunk): desktop Everyone with legend; phone
focus on member 2 with the focused chip ringed. Observed, not a defect: with the long `ZQPL1A` names
the three chips take one line each at 390 px (two per line before).

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G4 — PASS 2026-12-16 (orchestrator)
Owner go-ahead to commit and push given 2026-12-16. No migration. Cost: spec-writer ~121k and
implementer ~209k subagent tokens (from the task notifications).
