---
date: 2026-12-29
type: added
impact: low
title: Needs you now on the Today page
---
Today now lists the work queues that need someone, up to six: blocked or failed work in red first, work waiting for a person in amber, work paused on purpose in violet. Each line shows the queue, how many items wait, how long the oldest has waited and a link to its next action. All work queues opens the full list.

## Technical notes

`features/today/needsYouNow.ts` picks and orders the queues from `list_work_queues`, the same data and links as Work queues; no new engine command.
