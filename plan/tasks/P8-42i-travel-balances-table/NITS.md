# P8-42i — open nits (follow-ups, not absorbed)

- **N1** H21 in `scripts/gifts-surface-check.mjs` reads non-script markup only — recorded as amendment A1 in GATES.md (G3).
- **N2** Updated cell shows the ISO as-of date before hydration, and a page left open across midnight keeps yesterday's ages until reload.
- **N3** "Certificates" tab label fits its 390 px cell edge to edge (checked in the phone screenshot); no margin left for a larger font setting.
- **N4** Add control uses ARIA menu roles without menu keyboard behaviour; switch to a disclosure (`aria-expanded` buttons) or add arrows/Escape/outside-click.
- **N5** Stale comment in `components/LoyaltyListEditor.tsx` names the deleted `LoyaltyProgramCard`.
- **N6** ~~Phone: a non-first member of a program shows its member name, not the program, on line 1.~~ FIXED by A2 (owner decision D4, 2026-12-07): every phone row names its program.
- **H-42e2-ts** (found 2026-12-09, not this task) `app/api/v1/loyalty/loyaltyRedemptions.test.ts` `logsClean` fails when a log line's ISO timestamp happens to contain a fabricated price string such as `22.22`; strip the `"time"` field before scanning.
