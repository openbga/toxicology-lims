---
date: 2026-12-14
type: changed
impact: medium
title: Order evidence amendments are listed under Order changes and confirmed when saved
area: Front desk
link: /orders
---
On an order, **Order changes** now lists each **Amend supplied evidence** under **Evidence amendments** with its version, who amended it, when and the reason entered. **Save evidence amendment** confirms **Evidence amended – version N**. In **Supersede these existing entries**, an entry reads **Authority to test: Not supplied · HL7 message** instead of an internal code and the document hash.

## Technical notes

Database migration `ord_evidence_amendments` (orders migration 8) records one row per amendment from now on; amendments made before this version stay in the audit trail only. `OrderDetail` gains `evidenceAmendments`; `get_order` resolves the amending person's display name.
