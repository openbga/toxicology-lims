---
date: 2026-12-30
type: added
impact: low
title: Turnaround chart on the Today page
---
Today now charts how long reports take, from receipt of the specimen to the first release: the median for each day, the median and number of reports for the whole period, and how much faster or slower it was than the period before. Choose 14, 30 or 90 days; hover a day for its median and its reports. There is no target line, since the laboratory's target is not recorded in the application.

## Technical notes

New read command `list_report_turnarounds` (`{ days }`, 1 to 180; any signed-in user; one audited access with the days asked and the rows returned): the first release of each report released in that time and the seconds after its specimen's receipt, at most 20,000. No report, accession or patient identifier is returned. The UI asks for twice the period to compare with the one before it. The chart is drawn as SVG; no chart library was added.

The application now opens on Today after sign-in and in a new tab, instead of Work queues.
