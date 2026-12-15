---
date: 2026-12-13
type: fixed
impact: medium
title: Method limits and reportable range cannot be negative
area: Test catalog
link: /configuration/methods
---
In a method draft, Cutoff, Limit of detection, Limit of quantitation and Reportable range low and high now refuse negative values under the field: "Enter 0 or more; a limit cannot be negative." The help for these fields says they take 0 or more. Versions saved earlier still open and show as before; correcting one into a new draft needs non-negative values.

## Technical notes

The engine refuses a negative limit with the field error code `negative_limit` when a method draft is created or updated; stored versions are not re-validated. There is no setting for negative limits.
