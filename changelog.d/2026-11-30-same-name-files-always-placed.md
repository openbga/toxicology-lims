---
date: 2026-11-30
type: fixed
impact: medium
title: HL7 Orders files with the same name are always moved
area: Interfaces
---
A read HL7 Orders file used to stay in the input folder, with an error at every reading, once 100 files with the same name were already in that month's Processed or Failed folder. After `-1` to `-99`, the file now keeps its original name plus the date and time of the move (such as `order-20261124-103512.hl7`), in a folder and on SFTP. Files written to partner folders and exports follow the same naming.
