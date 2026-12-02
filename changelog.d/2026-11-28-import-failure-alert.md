---
date: 2026-11-28
type: changed
impact: low
title: A refused import shows its reason as an alert with the fix
area: Review
link: /review/imports
release: 0.1.2
---
On an import attempt whose whole message or file was refused, Outcome now starts with a red alert that says why, names the instrument and offers the fix as a link, such as "Approve a source for AU simulator in Bench setup". The counts stay on their own line, and the Quarantined tab points to the alert.
