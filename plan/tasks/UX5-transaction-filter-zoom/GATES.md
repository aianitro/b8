# UX5-transaction-filter-zoom — gate log

## Tier — tweak lane (BUILD.md A12)
Owner 2026-12-15: the installed iPhone app zooms in when typing in the Transactions search/amount
field. UI-only, one file, no route/loader/store change.

## Checks 2026-12-15 (orchestrator)
`TransactionFilter.tsx`: search, both dates, amount (w-28 on phone) and account select get
`text-base` below sm, desktop sizes unchanged. tsc 0; eslint 0; no test pins the file. Scratch DB +
seed-demo, headless Chrome at 390x844 standalone: computed font-size 16px on all five fields,
scroller 390/390; desktop 14/12/12/12/14 px as before. Phone screenshot viewed (`sips -Z 900`).
`/code-review low`: no findings. Owner go-ahead to commit and push given.
