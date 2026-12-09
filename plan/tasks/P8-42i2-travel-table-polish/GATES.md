# P8-42i2 — gate log

Small follow-up to P8-42i (owner request 2026-12-09); acceptance checks in ITEM.md, no contract surface.

## Build/integration — PASS 2026-12-09 (orchestrator, bash)
1 `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 whole integration suite `1 477 0`, `dom=09`. The one failure is `loyaltyRedemptions.test.ts` T42e2-I9's `logsClean`:
a log line's own timestamp `…17:24:22.220Z` contains the fabricated price text `22.22`. Not this change (that file is
untouched); the file re-run twice → `Tests  9 passed (9)` both times. Recorded as pre-existing flake H-42e2-ts.
`loyaltyBalances.test.ts` `Tests  2 passed (2)` · 5 `grep=1` · 6 `grep=1` · 7 build `exit=0` ·
P8-42i blocks #8 `done`, #10 four OK lines, #9 four OK lines; #9 `OK no figures` flags `$1`-style SQL placeholders
in `app/api/v1/loyalty/loyaltyBalances.test.ts` only because its base is `b18a610` and that file is now tracked
(committed in `b587837`); no figure was added by this task. · 9 `git status`: only the five allowed files + `plan/`.

Browser (implementer, EVIDENCE.md; screenshot at 1470 viewed by the orchestrator): Updated one line, balance one line
with a 12 px gap, at 1470x900 and 1280x800; phone 390 one line, no horizontal scroll. Mutations M19 (source word
back) and M20 (zero column floors) killed. Side effect seen: the Program column is narrower, so two-word program
names can wrap to two lines at 1470 px.
