# TR1b-trips-suggest — nits (open)
From REVIEW-1 (G3, 2026-12-15). None blocks merge.
- N1 No integration case with >25 rows plus dismissals: cap-before-split mutant would survive; dismissed cap untested.
- N2 giftAttach C1 suggestions probe has no positive control (row never Travel/unlinked); same as TR1a C1 candidates probe.
- N3 Contract does not refine total >= suggestions.length.
- N4 "Dismissed (n)" shows at most 25.
- N5 trips/[id]/page.tsx header comment cites H26, not H27.
- N6 (implementer) phone screenshot: fixed app header can cover the Dismissed summary line when scrolled to it.
