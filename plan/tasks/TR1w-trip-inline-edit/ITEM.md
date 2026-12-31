# TR1w — Edit a travel item in place (no Edit mode)

**Origin:** owner, 2026-12-31: "travel: no need a separate 'edit' mode for a trip. Think through and
come up with comprehensive UX solution." Orchestrator proposed the design below; owner answered "go
with the recommendations": (1) per-field save, no page-level Save bar; (2) planned lines get the same
treatment in this task; (3) the Add form on /travel stays as it is. Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). UI only on /travel/[id]: no contract, schema, migration, money
arithmetic or outbound surface. `PATCH /api/v1/trips/[id]` already takes any subset of name, note,
period, budget, went, places, cities, memberIds (`editItemBody` sends only what changed), and the
lines routes already exist; no route, loader or store change is expected. Over ~300 changed lines, so
not the tweak lane. Stated to the owner 2026-12-31.

## Required behaviour
1. **No Edit mode.** `TripItemHeader` no longer swaps the head for `TripItemForm`; the `Edit` button
   (`data-item-edit`) is gone. Every value stays where it is read and is edited there.
2. **Name.** The title is a button ("Edit name"); activating it turns it into a same-size text input.
   Enter or blur saves (`{name}`); Esc restores and leaves. A blank name is refused client-side and the
   old name returns. maxLength 80 as today.
3. **Dates.** The period line is a button ("Edit dates"; undated reads "No date — add dates"). It opens
   a panel (popover on desktop, bottom sheet below `sm`) holding today's period controls (precision,
   From/To, MonthField, "+ Spans several …", "No date" where `offersNoDate` allows). Saved only on
   **Apply** (Cancel/Esc discards). If the new period would clear place/city visit dates (the server's
   TR1u rule, `blankStaleDates`), the panel names how many before Apply. Apply sends the period fields
   only (plus nothing else).
4. **We already went.** A toggle chip, drawn only where `offersAlreadyWent` allows; tap saves `{went}`.
   The "spans two years" chip stays read-only.
5. **Note.** Shown as today; when empty a muted "Add a note" button. Activating gives an auto-growing
   textarea (maxLength 500); blur saves; Esc restores.
6. **Places and cities.** Each line gets a remove × (always visible below `sm`, on hover/focus at
   `sm`+). Tapping a line's date (or a muted "add date" affordance) edits that visit date with the same
   min/max as the form (`placeDateBounds`). "+ Add place" under the list opens the existing pickers
   (Country, state or park | City) inline (bottom sheet below `sm`); each add/remove/date change saves
   at once as the whole `places` or `cities` list computed from the server's current item. Duplicates
   refused before sending, as the form does. Remove shows "Removed <label> · Undo" for ~5 s; Undo
   re-adds it with its visit date.
7. **Who went.** All household members are chips: filled in their pin colour when on the item,
   outlined when not, `aria-pressed`. Tap toggles and saves `memberIds`. NO_MEMBER_NOTE rule kept.
8. **Budget.** Editable where it is shown (the Expenses figures strip; "Set budget" when none);
   Enter/blur saves `{budget}` (blank clears). When Expenses is closed ("Track expenses"), opening it
   offers Set budget.
9. **Delete** moves into a "⋯" (More) menu beside the title; same confirmation copy and behaviour.
10. **Planned lines** (`TripLines`): no Edit mode either. Kind, name and estimate are edited in the row
    (same per-field save via the existing line PATCH); × removes with Undo (re-POST). Add line stays.
11. **Save feedback.** Optimistic value; a small per-field "Saving…" then a tick; then
    `router.refresh()`. On failure the old value returns with the server's sentence under that field
    and Try again. One save in flight per field; others stay usable.
12. **Shared pieces.** Period controls, place/city pickers and chip date logic are extracted from
    `TripItemForm` so Add (unchanged behaviour and markup contract) and the inline editors share one
    copy of the rules.
13. **Accessibility / phone.** Every editable value is a real button named for its field; Enter saves,
    Esc cancels, focus returns to the trigger; no hover-only control below `sm`; targets ≥44 px; fields
    `text-base sm:text-sm`; no sideways scroll at 390 px. Pending ("Did you go?") items keep their
    answers block and no "No date".

## Out of scope
The Add form on /travel and "Plan a trip" prefill (unchanged); a slimmer Add flow; any API route,
contract or store change; fare watch, Suggested, Add charges sections; /travel list rows.
