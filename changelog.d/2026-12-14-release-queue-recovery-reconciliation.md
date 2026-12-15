---
date: 2026-12-14
type: fixed
impact: medium
title: An open recovery reconciliation blocks reports in the Release queue, not only at release
area: Reports
link: /reports/release
---
While the recovery reconciliation after a restore is open, the Release queue lists reports under Report release blocked with the reason and a link to the reconciliation, instead of Ready. The report workspace and a prepared candidate show the same reason, and Release report is not offered, so nobody enters a password for a release that cannot succeed.
