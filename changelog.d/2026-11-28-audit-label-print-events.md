---
date: 2026-11-28
type: changed
impact: medium
title: Audit trail words label print events by what happened and names the container
area: Quality and audit
link: /audit
release: 0.1.2
---
A reprint is now listed as **Reprint label**. A label outcome event says what the printer hand-off came to, such as "Handed off to printer" or "Failed – Printer refused the connection", with a red **Failed** badge for a failed hand-off instead of **Succeeded**; the event panel still shows that the outcome was recorded. A label job shows as the container it belongs to and Find lists label jobs by container label or accession number. In an event's details the printer shows by code and name and the container by its label.

## Technical notes
No migration. The audit records and their action codes are unchanged; the wording is resolved when the trail is read. `AuditEventView` gains the optional `resultLabel` and `resultFailed`.
