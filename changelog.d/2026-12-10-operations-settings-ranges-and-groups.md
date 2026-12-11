---
date: 2026-12-10
type: changed
impact: low
title: Operations settings show every allowed range, the reason and grouped values
area: Operations
---
On **System › Operations settings**:

- **Change operations settings** now shows the range the app accepts under all 16 settings before you save, including the three that must be above another setting (backup age warning above the backup interval, backup age alert above the warning age, audit anchor lag incident above the warning lag).
- A number too large to be read (for example 99999999999) used to end in **This function is not available in this version of the app.** It is now refused on the field with its range message, for example **Enter a value from 1 to 1024.**, here and in **Change security policy**.
- The **Audit anchor lag incident** error now names the incident lag and compares both lags in minutes: **The incident lag (1 hour = 60 minutes) must be longer than the warning lag (120 minutes).**
- **Change operations settings** is wider and shows each group as its own row: the title and a short explanation of what the group is for at the left, its fields at the right.
- The page groups the values under the dialog's titles (**Backups**, **Backup and recovery warnings**, **Audit anchoring**, **This computer**, **Lots**) and shows **Version**, **Reason** and **Set** apart under **Version in force**. The groups sit in two columns.
- A version the app recorded itself during first-run setup shows **by System (first-run setup)** instead of **by another user**, in Operations settings, Security policy and Separation of duties.

## Technical notes

`get_operations_settings` and `set_operations_settings` return the new `reason` field of `OperationsSettingsView`. The screen sends a number above 4294967295 as 4294967295 so the engine's range check answers.
