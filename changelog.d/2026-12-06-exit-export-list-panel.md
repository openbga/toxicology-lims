---
date: 2026-12-06
type: changed
impact: medium
title: Exit export: summary, full folder path, failures in words and a side panel
area: System
link: /operations/exit-export
---
**Exit export** now opens with a summary: when the last export was made and how it ended, what has changed since the last verified one (for example "212 audit events, 3 reports"), and the reminder that the package is not encrypted. The list shows **Requested** with the time zone in the header, **By**, **State**, **Folder** with its full path, **Size** (database and stored files), **Took** and, only when an export failed, **Failure** in words ("The drive is full or was removed while writing", "The folder could not be used", "A file read back differs from the manifest").

Click a row to open it in a side panel: **Open folder**, **Copy SHA-256**, the full package name and manifest SHA-256, the contents, **Requested** and **Finished** as short times, the reason, a link to the audit trail and one line on checking the package with the independent verifier. Each row also has a **⋯** menu with Open, Open folder, Copy SHA-256 and View in audit trail.

## Technical notes

Database migration `ops` 0006 adds `folder_path` and `reason` to `ops_exit_exports` (nullable; exports requested earlier show only the folder name and say the path was not kept). Both are fixed once requested and never appear in audit events, logs or errors. New engine commands: `get_exit_export_overview` (package size and what changed since the last verified export; `export` right) and `open_exit_export_folder` (the shell opens the stored folder in the file manager; `export` right). `ExitExportView` gains `folderPath` and `reason`.
