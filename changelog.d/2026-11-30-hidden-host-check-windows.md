---
date: 2026-11-30
type: fixed
impact: medium
title: Host health checks no longer flash console windows on Windows
area: Host health
---
On Windows, the checks that read the Windows version, BitLocker protection and whether the data folder is on a network drive no longer open console windows (reg.exe, PowerShell) at start-up, on Check now and once a day. Host health shows the same results as before.
