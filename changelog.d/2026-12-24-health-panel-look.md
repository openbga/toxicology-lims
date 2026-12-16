---
date: 2026-12-24
type: changed
impact: low
title: New look for the health panel in the top bar
---
The panel opened from the heart icon now shows the time of the last check at the top, three tiles for alerts, warnings and OK checks, each alert on its own row, and two buttons: Open Host health and Check now. The note under them says how many warnings are listed on the Host health page.

## Technical notes

`HealthIndicator.tsx` and `frame.module.css`. Check now reuses the `refresh_host_health` command through the new `useRefreshHealth` hook, which the Host health page now uses too; the panel toasts its outcome, including the once-a-minute limit. The panel's "Last checked" line now always shows ("Checked …"), not only when all checks are OK.
