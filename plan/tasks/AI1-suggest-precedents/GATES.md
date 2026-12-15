# AI1-suggest-precedents — gate log

## Tier — Full, G1 n/a (BUILD.md A8)
Widens what the suggester sends to a third party (model prompt) and reads history that must exclude
gift-held rows (P7-41b): outbound surface → G3 blocking. No contract/migration/schema/route.

## G0 — PASS 2026-12-14 (orchestrator)
Spec from spec-writer (fresh dispatch). Amendments A0.1–A0.8 in SPEC.md: scope trimmed by 7 test ids
that duplicated other checks; acceptance 7 replaced; test count corrected; test-kit path corrected;
precedence-over-examples guidance made a rule; toolchain T1–T5 measured; integration baseline
`0 483 0`. Frozen (`.frozen`).

## G2 — cycle 1 FAIL, cycle 2 PASS 2026-12-14/15 (orchestrator, bash)
Cycle 1: acceptance 1, 3–7, 11, 12, 14, 15 re-run by the orchestrator, all as evidenced; 8 `0 ALL`
twice; 10 `0 490 0` dom=14; lint exit 0. Live eval 13 FAILED one case: one-off-different-amount
after = Rent×3 (model copied same-app precedents with sameAmount:false). Before arm reproduced the
owner's bug on the rent case (Transfer×3), so the fixture is faithful. Returned to the implementer.
Cycle 2: one guidance bullet added (weak precedents: app-name-only, different amount → null over
copying); cases file untouched (hash 84d02ab3… = E3). Implementer's live run and the orchestrator's
own live run both: rent Rent×3, own-account Transfer×3, one-off null×3, ambiguous null×3,
correction Tutoring×3 — runner exit 0. Re-run: tsc exit 0, lint exit 0, unit 144/1550.
Known trade, not covered by a case: a specific merchant at a new price now leans to null.

## G3 — ACCEPT_WITH_NITS 2026-12-15 (adversarial-reviewer, fresh dispatch; REVIEW-1.md)
38 falsification attempts; no BLOCK. Gift and identity paths refuted by code and AI1-I2/I4.
Five nits → NITS.md. Inconclusive items run by the orchestrator: C1 legacy before-prompt equals
HEAD `buildPrompt` except the signature line; C2 unfiled read adds only `t.account_id`, history read
adds only `ORDER BY t.date DESC, t.id DESC`, `max_tokens` 4096 and `MAX_EXAMPLES` 80 unchanged,
`sampleExamples` body identical; C3 not run (new code correct either way, per REVIEW-1 rows 19-20).

## G4 — PASS 2026-12-15 (orchestrator)
Unit `Test Files 144 passed (144)`, `Tests 1550 passed (1550)`; tsc exit 0; lint exit 0;
`next build` exit 0; whole integration suite on a fresh scratch DB `0 490 0` (dom=14), DB dropped.

## Cost (A12f)
Subagents: spec-writer 11 calls (avg ctx ~75K), implementer 79 calls over two cycles (avg ~152K,
peak ~234K), adversarial-reviewer 15 calls (avg ~98K). Orchestrator session shared with UX3 and the
token audit: 111 calls, avg ~143K, peak ~241K. RUNAWAY list empty. Live eval: 3 runs × 30 Haiku calls.

## Follow-up N1 — tweak lane (owner's call, 2026-12-15)
Owner overrode the Light tier ("tweak lane"): a one-line change in a pure function. `selectCorrections`
now keeps one correction per subject (its newest decision) instead of one per proposal. New test
AI1-N1; with the old line restored it fails (`1 failed`), with the fix it passes. tsc exit 0, eslint on
both files exit 0, unit `144 / 1551`, build exit 0, cases hash unchanged (84d02ab3…), dry eval exit 0,
one live eval: all five after-cases pass (rent Rent×3, own-account Transfer×3, one-off null×3,
ambiguous null×3, correction Tutoring×3).
`/code-review low`: no findings.
