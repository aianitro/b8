# PL6-travel-antarctica — gate log

## Tier — Full (BUILD.md A8)
Places catalog change in packages/contracts (territory catalog + city-parent rule) and World map geometry/frame.
Stated to the owner 2026-12-30. Owner decisions D1 (full outline) and D2 (counts with territories) in ITEM.md.

## G0 — PASS 2026-12-30 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim from its report). Measured at HEAD `9d5af31`:
T1 `1`; T2 `exit=0`; T4 `exit=0`; T5 `1 1 1`;
T6 `224 89571005663ae21754b19cfa7c1ae66aa9670a413698d1040848481f0527d629 91f1a3c1cc6e8c05b1a8ae1bff8ddb23579ec99dc4e63ae0ef0c1e2ee3049a13 {"scale":171.688022,"translate":[480,248.126431]} 960 fa49a9e68dd9244a6d7fb029cc6f950fd0b91b5dd1c56215df0cf929d8ea4367`
(Node prints two "Reparsing as ES module" warnings on stderr; ignore them);
T7 world raw 588883, world gzip 173198 (us raw 189526, us gzip 53117); `mapWorld.ts` 458970 bytes; T8 `0`; T9 `3`.
T3 at G1. T10 by the implementer before any other edit.
- A0a (spec open questions 1–6, owner 2026-12-30: "Accept all"): AQ refused as a city parent; map ~11% taller
  accepted; caps raised as R13 with AQ at the common step (ask before a coarser step); point (-78, 0) subject to
  --verify; no larger phone hit area; header wording "inhabited territories, plus Antarctica by owner decision".
Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: `placesTerritories.ts`
(AQ added, additive), `travelCities.ts` (narrowing, controlled: (territory, AQ) refused by `parentIsValid` and, after
one return, by `TripCityTypedRequestSchema`'s own superRefine, message 'Antarctica is not a city parent'),
`placesCatalog.ts` (comment only), `placesTerritories.test.ts` (46→47, null set AQ EH TW XK, PL5-C7 skips AQ,
PL6-C1..C6). No migration, no schema. Cycle 1 return: PL6-C4 failed (typed schema bypassed `parentIsValid`); fixed.
Checks: contracts vitest 24 files / 1124 tests green; CONTRACT #2 `0`, #3 `0`, #4 `0`, #5 `exit=0`; web tsc clean;
T3 `exit=0` (territories.test.ts 24 passed).
- A1: CONTRACT #6 cannot run under plain `node` (travelCities.ts imports `./places` without an extension →
  ERR_MODULE_NOT_FOUND). Its facts are covered by PL6-C1/C4 under vitest; #6 is replaced by command 4 of SPEC.
  Same trap may hit SPEC Block G (imports `apps/web/lib/places/flag.ts`): if it does, the implementer runs Block G's
  expressions inside a vitest test and reports the printed line instead.
Lease closed; contracts frozen. Digest in `G1.sha256` (checked at G2/G4).

## G2 — PASS 2026-12-30 (orchestrator)
implementer (fresh dispatch, main tree). Evidence in EVIDENCE.md. Orchestrator re-ran: G1.sha256 OK ×4; Block F identical
to T6 (+ height 499); #6 `exit=0`; #1 `exit=0`; places/contracts vitest 45 files / 1570 tests green; no added line
matches `[$][0-9]`; phone screenshot: AQ strip drawn and shaded, no stray band, flag shown.
Implementer results: 1–18, 20, 21, 23, 24 as expected (20: 203 files / 3403 tests); sizes mapWorld.ts +27961 bytes,
World raw 616834, gzip 181712, /travel page +4.1%; AQ path 27832 chars; --verify `territory: 47 checked, 39 inside`,
point (-78, 0) kept.
- A2 (orchestrator, factual spec defect): R6's "no vertex north of -63.5" cannot hold (1:50m Antarctica reaches about
  -60.5 at the South Orkneys; Peninsula and South Shetlands are north of -63.5). Bound is -60 (PL6-M3), inverted-ring
  control kept.
- A3: #22 prints `7`: all in content byte-identical at HEAD (regex back-references in edited files, plus one QUEUE.md
  row); no added line matches. Accepted. Negative control 20 replaced by the controls listed in EVIDENCE.md (the spec's
  own pin-top mask makes it unsatisfiable).
- #19 integration: only H-PL4-a (`travelYear.test.ts` 7) + `loyaltyFlightRead.test.ts` hook timeout under load (9/9
  alone). Accepted as pre-existing / load.

## G3 — ACCEPT_WITH_NITS 2026-12-30 (adversarial-reviewer, fresh dispatch)
20 hypotheses, 19 refuted, 1 inconclusive (seam sliver near ±180). Orchestrator ran the reviewer's seam command:
`105 []` (no narrow ring against either sphere edge). Nits N1–N3 in NITS.md. No blocker, no scope violation.

## G4 — PASS 2026-12-30 (orchestrator)
G1.sha256 OK ×4; lint exit 0 (5 pre-existing warnings); build green; full unit suite in the pre-commit hook.
Cost: spec-writer, contract-guardian (Sonnet, one return), implementer, adversarial-reviewer — one fresh agent each.

## Post-push CI fix — 2026-12-30 (orchestrator)
CI on `3840cdf` failed PL6-M2 and PL6-M16: the raw-float anchor hash (T6's last token) is platform-dependent (CI Linux
x64 vs macOS arm64 trig last-bit differences); the outline and otherLand hashes matched. A4: anchors rounded to 6
decimals before hashing, new literal measured at `3840cdf` (projection.ts and every non-AQ point unchanged from
`9d5af31` by git diff). Test-only change; nothing deployed in between (deploy waits for CI green).
