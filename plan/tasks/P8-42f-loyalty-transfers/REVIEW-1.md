# REVIEW-1 — P8-42f-loyalty-transfers
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-02, read-only)

34 hypotheses, all refuted as defects. Pairing merges only on mutual-unique compatibility and a later round never
merges a pair that was ambiguous at the start; all five D6 rules in the domain rule; ratio in `BigInt`, never int4 or
float; merge deletes the in row before updating the out row; complete and dismissed rows never touched. Every writer
takes the shared transaction lock; dismissed transfers cannot be revived by key, reference or identity re-forward;
duplicate check looks in both evidence columns. Supersession needs exactly one qualifying typed side; typed creates
only insert. Actions, 404/400, auth, `remove` on mail sides all as D12. Read pass: no key sends nothing; purge never
deletes a transfer; amounts never repaired; counterpart text never stored; attribution byte-identical to 42e1b; logs
fixed. Overdue strictly after ten days from `CURRENT_DATE`. UI per A1/D10. H21 meaningful. M3a caught at U2 only is
acceptable (the database cannot hold that state); the five-to-one integration case is adequate with the exact bound
in U2.

## Nits
N1–N4, see NITS.md. No scope violations.
