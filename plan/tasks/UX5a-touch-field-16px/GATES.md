# UX5a-touch-field-16px — gate log

## Tier — tweak lane (BUILD.md A12)
Owner 2026-12-15 asked for an app-wide sweep after UX5. One unlayered rule in `app/globals.css`:
under `@media (pointer: coarse)` every typed-into input, select and textarea is 16px, except fields
drawn larger (text-lg and up). UI-only, no route/loader/store change.

## Checks 2026-12-15 (orchestrator)
Static scan unreliable (~140 fields in ~40 files), so measured instead. Scratch DB + seed-demo,
headless Chrome 390x844, touch + `pointer: coarse` + standalone, 18 pages: zero visible fields
under 16px, no new sideways scroll. HEAD on the same run: Transactions row category selects 12px;
`/properties/1` scroller 407/390 on HEAD and tree alike (pre-existing, not this change). Screens
viewed: Transactions rows, Gifts form. `next build` 0. `/code-review low`: no findings. Owner
go-ahead to commit and push given.
