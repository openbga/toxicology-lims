---
date: 2026-12-05
type: changed
impact: medium
title: Versions and updates: clearer tabs with Find, Show, short dates and a row menu
area: System
link: /operations/versions
---
**Available updates** shows every change of a build up to eight under **What's new (N changes)**, with the ticket number set apart; Running is green; the status card says when the running version was accepted for clinical use and **Last checked for updates**, and **Check now** replaces Refresh. Nightly and Release show how many versions each channel has, and the build line shows when it was installed here with a link to its record.

**Installed versions** drops the Running column for a green badge beside the version, colors the statuses (Previous gray, Awaiting acceptance yellow, Started without approval red), shows short dates with the person under them, says **Not accepted**, and adds **Find**, **Show** with counts and a **⋯** menu on every row (Open, View update approval, View pre-update backup, Accept, View in audit trail).

**Update approvals** shows a short **Risk class** (Development build), the **Package** as product and platform with the file name, SHA-256 and size on hover, short dates, **Find**, **Show** and a **⋯** menu (Open, View installed version, Withdraw approval, View in audit trail). The tab labels show how many records each holds.

## Technical notes

`UpdateApprovalView` gains `packageSizeBytes`, read from the chosen file when the approval is recorded (runtime migration 0007, nullable; earlier approvals have none). The engine commands are otherwise unchanged.
