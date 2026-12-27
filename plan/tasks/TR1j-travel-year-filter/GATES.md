# TR1j-travel-year-filter — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
Changes the /travel loader's reading of `year` (All state, list filter, roll-up hidden on All). No
contracts, schema, migration, money arithmetic or outbound surface. A loader change, so not the
tweak lane. Stated to the owner 2026-12-27.

## G0 — PASS 2026-12-27 (orchestrator)
Spec from spec-writer (fresh dispatch, persisted verbatim from its hand-back). Amendment A0: seed `E`
(undated) is a Past item, since `tripIsPast` puts every undated non-pending item on Past; T7/T8
baselines measured by the implementer on HEAD before editing; open-question defaults 1–6 accepted.
Toolchain: T1 psql `1`; T5 dataless count 0; port 3198 free. Frozen (`.frozen`). G1 n/a (Light).

## G2 return A1 — 2026-12-27 (orchestrator)
Implementer (resumed twice after network drops, same task) reported #9 failing 1 of 257: unedited
TB-P5 compared the focused roll-up section byte for byte with the unfocused one, while D7 makes the
‹ › links keep `who`. A1: D7 stands; that one assertion now strips `&amp;who=<id>` before comparing
(intent kept: figures ignore `who`). Edited by the orchestrator; #9 re-run 10 files / 257 passed.

## G2 — PASS 2026-12-27 (orchestrator)
Implementer: #1–#8, #10–#18 green (unit 187 files / 2588 tests = F0+2 / N0+61; #3 39, #4 22, #8 22;
harness H1–H8 both widths; gift script `OK H1-H28` = baseline), M1–M14 + M7b killed. Orchestrator
re-ran tsc 0 and #9. Diff read: roll-up load skipped when year is null, `who` then year filters,
select uncontrolled + keyed, only `/travel?` hrefs pushed. Screenshots viewed (shrunk): desktop
select beside tabs; phone select wraps under the tabs, Add vertically centred on the two-row block
(TripItemAddControl outside the allowlist; left as is).

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G4 — PASS 2026-12-27 (orchestrator)
Owner go-ahead to commit and push given 2026-12-27. No migration. Cost: spec-writer ~169k and
implementer ~222k subagent tokens (from the task notifications; implementer resumed twice after DNS drops).
