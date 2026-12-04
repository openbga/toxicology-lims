---
date: 2026-12-04
type: changed
impact: medium
title: Client page: name as the title, delivery card, clearer Locations and Delivery destinations tables
---
A client's page now shows the name as the title with its availability badge, and the code, revision and the links Show correction history and View in audit trail under it. The Details section is gone, Correct client sits with the page actions, and three cards show the client's orders of the last 30 days and its released reports (each with a link to Orders or Reports) and whether any destination is blocked. The line under the title says when and by whom the current revision was saved. A blocked destination shows Blocked and its last failed attempt. Locations lists Code, Name, Availability and how many destinations use each location; Delivery destinations lists Label, Location, Channel, Address, State and Verified by (the person, with the date and method under the name). Both tables count their rows in the title, offer Show retired, and have a row menu. The correction history opens at full width under the title.

## Technical notes

New read command `list_client_activity` (Manage configuration, one audited access with the number of clients returned): per client, its latest order's time and the clinic's order number, its orders received in the 30 days before now, and its reports with a released revision. Delivery destinations also carry `lastFailedAt`, the time of the latest failed delivery attempt.
