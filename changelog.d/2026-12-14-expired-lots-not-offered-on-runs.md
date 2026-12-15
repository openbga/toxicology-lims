---
date: 2026-12-14
type: fixed
impact: medium
title: Expired lots are no longer offered when creating a run or adding a control
area: Bench
link: /bench/worklist
---
**Create run** and **Add control, calibrator or blank** leave out lots past their expiry date and say so under the list, for example **LOT-TEST-1 expired on 2026-11-26.** If a lot expires or is withdrawn while the dialog is open, the refusal now names the lot.

## Technical notes

The gate reasons `lot_expired` and `lot_withdrawn` keep their codes; their messages now name the lot number and, for expiry, the date.
