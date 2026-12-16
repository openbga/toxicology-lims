---
date: 2026-12-20
type: changed
impact: medium
title: Patients open in a side panel
---
Clicking a patient in the Patients list now shows a summary beside the list: whether an identity hold is open, the identifiers, the portal email, when the record was made and the latest orders, with New order for people who can order. Open page in the panel, or Patient details in the row's ⋯ menu, opens the full patient page as before. Previous, Next and Escape work as in the other side panels.

## Technical notes

`PatientsPage` uses `useOpenRecord` (`?open=<subjectId>`), `DetailLayout` and the new `PatientPanel`, which reads `get_subject` and, with `enter_orders`, `list_orders` for the patient (six rows, to know whether more exist). No engine change. The patient picker in New order is unchanged: it still chooses the patient.
