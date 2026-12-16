# TR1g — Trip badge on /transactions rows

**Origin:** owner, 2026-12-15: "show trip icon in travel transactions list when opened from budget
grid, let it be 1 letter/icon of trip name". Follow-up to TR1a (trip links). Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). Changes the /transactions page loader (`apps/web/app/transactions/page.tsx`
row query gains the linked trip) and `components/TransactionTable.tsx`. No contract, schema,
migration, money arithmetic or outbound surface. A loader change, so not the tweak lane. Stated to the
owner 2026-12-15; owner chose Light.

## Required behaviour
1. Every /transactions row linked to a trip (a `trip_charges` row) shows a small badge: the trip
   name's first letter, uppercased (first grapheme; a name starting with a non-letter shows that
   character). Owner decision: on every linked row, whatever the filter, not only the budget-grid
   drilldown (`/transactions?category=Travel&month=N`).
2. The badge carries the full trip name as its accessible name and `title`, and links to
   `/trips/[id]`. It must not open the detail sheet (it sits inside the sheet button's area today;
   the spec settles placement so there is no nested interactive element).
3. A row gift-masked for this viewer shows no badge and the page payload carries no trip id or name
   for it (same rule as `tripsStore` readLink: a masked row's link never leaks).
4. A row with no link renders exactly as before (absent key or null → no element).
5. The row set, ordering, counts and totals of /transactions are unchanged (enrichment by scalar
   subquery or LEFT JOIN on the unique `trip_charges.transaction_id`, never a row-multiplying join).
6. Visual: same family as the receipt/gift marks beside the merchant name; works on phone (390 px)
   with no sideways scroll; dark-mode tokens per `uiux-promax`.

## Out of scope
Other pages' transaction lists (accounts, categories/[name]); linking/unlinking from the badge; trip
colour/icon customisation.
