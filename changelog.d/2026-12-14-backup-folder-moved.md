---
date: 2026-12-14
type: changed
impact: medium
title: A moved backup folder says what is wrong and how to continue
area: System
link: /operations/backups
---
When the folder of a backup target is moved or renamed, **Backups** now shows **Folder not found** (**Not connected** stays for a removable drive) with the way forward: move the folder back, or retire the target and add the folder again. **Back up now** is disabled with a notice naming the target and its folder, **Newest verified copy** reads the time and target followed by **target not reachable** instead of **None yet**, and **Next backup due** reads **No available target**. Adding the moved folder is refused naming the target that owns it, and **Update to version N** names the unreachable target instead of saying there is no backup folder.

## Technical notes

`TargetAlreadyAdded` now carries the label of the active target that owns the folder, and its message names it.
