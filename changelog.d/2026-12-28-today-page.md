---
date: 2026-12-28
type: added
impact: low
title: A Today page
---
The navigation has a new first entry, Today. It shows how many orders wait to be received, results to review, reports ready to release and deliveries to reconcile, then the analyzers with their state and the runs open now or started today with a progress bar. New order and Receive specimens are at the top. Work queues is still where you land after signing in.

## Technical notes

`features/today` reads `list_work_queues`, `list_work_queue_items`, `list_orders`, `list_listener_status` and `list_runs`; no new engine command. The Needs you now list and the turnaround chart are separate steps.
