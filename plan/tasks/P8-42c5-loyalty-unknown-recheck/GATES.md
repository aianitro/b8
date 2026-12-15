# P8-42c5-loyalty-unknown-recheck — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
Behaviour change in `patchMember` / `patchProgram` (store functions behind existing routes). No
contracts, schema, migration, money or outbound surface. Not UI-only, so not the tweak lane. Stated
to the owner 2026-12-15.

## G0 — PASS 2026-12-15 (orchestrator)
Spec from spec-writer (fresh dispatch; no Write grant, persisted verbatim by the orchestrator).
Amendment A0.1: acceptance #7/#8 alternations rewritten as plain ERE (#8 split into 8a/8b). Open
questions settled by default: test file name `loyaltyUnknownRecheck.test.ts`, log field `released`.
Toolchain: scratch DB `b8_p42c5_throwaway` migrated; 42c1 integration 12/12; matcher 4/4; tsc exit
0; 0 dataless files. Frozen (`.frozen`).

## G2 — PASS 2026-12-15 (orchestrator, bash)
Implementer (fresh dispatch) +63/−4 in `lib/loyaltyStore.ts`, new `loyaltyUnknownRecheck.test.ts`
(R1–R9). Orchestrator re-ran #1–#9: tsc 0, eslint 0, #3 9/9, #4 12/12, #5 4/4, #6 empty, #7 `2`,
#8a/#8b/#9 no output. Wider: whole `app/api/v1/loyalty` integration folder 23 files / 174 tests
pass; `next build` exit 0. Before/after (implementer, EVIDENCE.md): HEAD store fails R1–R8, R9
passes (asserts no deletion only). Diff read: release runs after the replace's INSERT inside the
transaction, sentinel excluded by name, `right()` not `LIKE`. Scratch DB dropped.

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G4 — PASS 2026-12-15 (orchestrator)
Owner go-ahead to commit and push given 2026-12-15. No migration.
