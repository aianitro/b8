# RT1 — Retirement projection page

**Origin:** owner, 2026-12-30: "introduce a new page which will be growing. Idea is to show projection into the
age of 60 when I plan to retire. Right now I have [a balance] on 401k which I start using only when turning 65.
Calculate value based on 7% average annual growth and plot on a graph." Outside ROADMAP §5.
The owner's real balance is NOT written anywhere in the repo (public repo, AGENTS.md); it comes from the ledger.

**Tier: Full** (BUILD.md A8): projection is money arithmetic; stored inputs (birth year/month, linked account,
ages, rate) need a contract + migration; new page + route. Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Starting balance = the latest balance of the owner's 401k account(s) already in the ledger (picked on the
  page), not a typed figure. Projection moves on its own as the ledger balance changes.
- D2 Age from a stored birth year + month; current age computed at render, never stored.
- D3 Horizon: plot from today to age 65 (first 401k withdrawal), with a marker at 60 (retirement). Show the
  projected value at 60 and at 65.
- D4 Growth only for now: 7% average annual growth on today's balance, no contributions. Rate and both ages
  editable. Contributions and other income sources are future steps ("page which will be growing") — the design
  should leave room for more sections/accounts without a rewrite.

## Required behaviour
1. **Page `/retirement`** in the sidebar. Server-rendered like the other pages; gift surface registry + HTTP
   script PAGES table (memory: new page needs both).
2. **Settings** (one row per household is fine; spec decides): birth year, birth month, retirement age (default
   60), first-withdrawal age (default 65), growth rate (default 7%, stored without float drift, e.g. basis points),
   linked account id(s) restricted to accounts that are plausibly retirement accounts (investment type; spec
   decides how to identify 401k/IRA subtypes and whether to allow any investment account). Empty state when
   nothing is set: a short form to set them.
3. **Projection math** in a pure, tested function (contracts or `lib/domain`): start = sum of latest balances of
   linked accounts as of their observation date; compound annually at the rate from today; yearly points by age
   up to the withdrawal age, plus exact values at retirement age and withdrawal age (fractional first year
   handled by a stated rule — spec decides, e.g. monthly compounding equivalent of the annual rate). Integer
   cents, stated rounding. Nominal, not inflation-adjusted, and the page says so.
4. **Chart:** value by age (x = age, also year), line/area, marker lines at 60 ("Retire") and 65 ("401k
   withdrawals"), today's point marked; follow `uiux-promax` chart conventions and the existing chart library
   in the app. Headline figures: today, at 60, at 65.
5. **Editing:** the inputs editable on the page (dialog or inline), fields `text-base sm:text-sm`. Phone layout
   at 390 px with no sideways scroll.
6. **Privacy:** no real figures in tests, fixtures, comments or commits; demo seed may get a fabricated 401k
   account if useful.

## Out of scope (later steps)
Contributions, employer match, Social Security, IRA/Roth tax treatment, inflation-adjusted view, Monte Carlo,
withdrawal-phase drawdown.
