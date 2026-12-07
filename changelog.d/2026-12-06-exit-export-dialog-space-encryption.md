---
date: 2026-12-06
type: changed
impact: medium
title: Export all data: package size up front, a space check and a question for unencrypted drives
area: System
link: /operations/exit-export
---
The **Export all data** dialog now says what the package holds before a folder is chosen: the database size, the number of stored files, "audit anchors, data dictionary, independent verifier" and the space needed. Reason shows an example, and the main button is a primary **Choose folder and export** with the line "Next you choose the folder; nothing is written before that."

When the chosen drive has too little free space, the export is refused before anything is written ("The drive has 12 MiB free; the package needs about 30 MiB."). When the drive is not encrypted, or its encryption cannot be checked, the dialog asks once more, with a box to tick, before writing; clearing the box lets you choose another folder. The warning about patient information in plain files stays.

## Technical notes

The estimate is the database file with its write-ahead log plus the stored files, a tenth more, and 4 MiB for the small files around them. A drive whose free space cannot be read is not refused; the write then fails as before. The request event records `folder_encryption` (`encrypted`, `not_encrypted` or `unknown`) and never the path. `RequestExitExportInput` gains `confirmUnencrypted`; the engine asks for it with a field error on `confirmUnencrypted` and holds the folder in memory for the retry, so the renderer never supplies a path.
