---
date: 2026-12-07
type: fixed
impact: medium
title: Top bar search finds accessions, orders, patients and containers
area: Accessioning
---
The top bar field **Scan or search accession, container, patient, order…** used to treat everything you typed as a container barcode, so an accession number, an order number or a patient name ended in **No container has the barcode…**. It now looks the text up as an accession number, an order number, a container barcode and a patient's name or identifier at once.

- One accession, order or container that matches the text exactly opens at once, and the field clears for the next scan; patients that match only part of the text do not stop a scanned barcode from opening its container. A newer search replaces an older one that is still running.
- Matching patients are listed under the field; choosing one opens the patient.
- When several kinds match, a short list grouped by **Accessions**, **Orders**, **Containers** and **Patients** opens under the field to choose from.
- When nothing matches, it says **No accession, container, patient or order matched** the text, and the text stays so you can correct it.
- Each kind is searched only if your role may read it: finding accessions and orders needs **Enter orders**, patients **Enter orders** or **Manage quality**, containers **Accession** or **Manage quality**.

In **Container lookup**, a barcode that no container has now stays in the field to correct, and is no longer shown as **Last**.

## Technical notes

UI only: the search uses the existing audited reads `list_orders` (find text; exact accession number, order number and sample barcode are kept from its answer), `search_subjects` and, only when those find nothing, `find_container`. No engine, binding or capability change.
