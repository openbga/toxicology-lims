---
date: 2026-12-13
type: added
impact: medium
title: An import attempt that was retried links to the new attempt
area: Review
link: /review/imports
---
After Retry import, the old import attempt shows **Retried as** with a link to the new attempt once the retry has been processed (use Refresh). Before, the only way to the new attempt was the Result imports list.

## Technical notes

`get_import_attempt` returns `retriedAs` (the latest later attempt of the same receipt: attempt id and number). No migration.
