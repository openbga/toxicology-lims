---
date: 2026-12-03
type: added
impact: medium
title: Printers and storage show activity and can print a test label
area: Laboratory setup
link: /setup/material
---
Label printers now show **Last print** and **Failed today**, and their side panel lists the ten most recent label jobs with their outcomes. **Print test label** in the panel sends a synthetic label (TEST, no patient, no container) to an active printer and says whether the printer took it. Storage locations show **Containers here** and **Open excursions**, and their side panel lists the open excursions and the ten containers most recently moved there; the two lists need the accession or manage quality authority and reading them is audited.

## Technical notes

New commands `list_printer_activity`, `list_printer_jobs`, `list_location_activity`, `list_location_containers` and `list_location_excursions` (the last two are audited reads) and `print_test_label` (manage configuration; audits the request and its result). No migration.
