---
date: 2026-12-14
type: changed
impact: medium
title: Billing handoff items show the accessions and the patient
area: Billing
link: /billing/handoffs
---
The Items table on a billing handoff now shows each item's **Accessions** and **Patient** instead of the internal item ID. The full item ID stays in the item's side panel, next to the same accessions and patient.

## Technical notes

`get_billing_handoff` returns `accessionNumbers` and `patient` on each `HandoffItemView`. The read was already audited.
