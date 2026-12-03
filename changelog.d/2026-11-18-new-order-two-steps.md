---
date: 2026-11-18
type: changed
impact: high
title: Enter a new order in two steps that follow the requisition
area: Front desk
link: /orders/new
release: 0.1.2
---
The **New order** form is split into two steps. **Requisition** holds the ordering source and the authority to test, with one **Next: Tests**; **Tests** holds the tests, with sequence role and reflex testing on one row and a link to apply the first test's choices to all, and small buttons with counts for diagnoses, medications, point-of-care results, standing authority and order billing. **Back: Requisition** keeps everything entered, an **Order summary** on the right shows what is still missing, and **Save order** works once it is complete. An empty order billing is a warning, not a block; **Add order billing** opens it on the saved order. Short choices such as **Received as**, **Billing responsibility** and **As supplied** are rows of buttons, with a **?** that explains the field, and **First-line test** now reads **First-line (screen)**. **Change patient** is a link in the patient box, and the trail at the top of New order, Receive specimens and Finish receipt shows its steps as pills: done in green with a check, the current one in blue. Tests are found with one search at the top of **Tests**, and each chosen test is a row with its name, its choices and **×**.
