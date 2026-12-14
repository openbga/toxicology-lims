---
date: 2026-12-13
type: changed
impact: medium
title: Result imports name why a value was quarantined
area: Review
link: /review/imports
---
A result file value that reads as zero or negative, as an unmapped word or as empty is now quarantined with its own reason, named as in Check with a file on the file template, for example "Zero or negative value – map it to an approved value word". "The value could not be read" now means the text is not a number. Rows quarantined earlier keep their reason.

## Technical notes

New quarantine and set-aside reason codes `zero_or_negative_value`, `unmapped_value_word` and `empty_value` (migration 0011 of the results module rebuilds `res_quarantine_items` and `res_set_aside_rows`). Rows stored earlier keep `malformed_value`.
