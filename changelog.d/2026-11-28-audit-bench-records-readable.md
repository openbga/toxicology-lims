---
date: 2026-11-28
type: changed
impact: medium
title: Audit trail shows Bench records by name and Find searches them
area: Quality and audit
link: /audit
release: 0.1.2
---
Lots, runs, run positions, preparation batches, executions, deviations, QC observations, assessments and conflicts and source registrations now show a readable name in the Record column and the event panel, such as "Lot 1234 · DEMO3 (Control)" or "Run LCMS v2 on LCMS · 2026-11-27 11:42", with the ID kept under Record ID. Find searches them by lot number, product, sample label, method, instrument, position, container label or analyte.

## Technical notes
No migration. Names are read from the Bench tables when the trail is shown and are never copied into audit storage.
