---
date: 2026-12-13
type: added
impact: medium
title: Blocking reasons link to where they are resolved
area: Review
link: /review/queue
---
On a specimen's result review page, a blocking reason now links to where it can be fixed: "QC not assessed" opens the QC review of the run and names it, and "Test cancelled", "Ordered test not accepted" and the other order reasons open the order. The same links appear wherever the application lists these reasons.

## Technical notes

`GateReason` gains an optional `record` (`kind` `run` or `order`, `id`, optional `name`). QC gates of the dependency check carry the run; the order-side testing gates carry the order. No migration.
