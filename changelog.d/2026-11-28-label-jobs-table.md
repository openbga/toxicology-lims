---
date: 2026-11-28
type: changed
impact: medium
title: Label jobs of a container show the printer, who asked and the reprint reason
area: Front desk
link: /containers
release: 0.1.2
---
On Container lookup, the **Label jobs** tab is now a table, newest first: when the label was requested, print or reprint, the printer (code and name), who requested it, the reason for a reprint, and the outcome with the printer's failure in words. **View in audit trail** opens the Audit trail on that job.

## Technical notes
`LabelJobView` (accession and container reads, `print_labels`) gains `printerCode`, `printerName`, `reason`, `requestedBy` and `requestedByDisplay`. No migration: the reason and the requester were already stored with each job.
