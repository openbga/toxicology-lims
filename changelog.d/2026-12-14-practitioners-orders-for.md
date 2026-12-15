---
date: 2026-12-14
type: added
impact: medium
title: Practitioners: the clients and locations they order for, and the same list as the other setup pages
area: Laboratory setup
link: /configuration/practitioners
---
Register practitioner and Correct practitioner have a new Orders for field where you choose one or more clients or locations; it is optional, and existing practitioners start with none. The Practitioners list has a description under the title, Clients and Last order columns, a Show filter with counts (All practitioners, Active, Retired, No client, No phone) and a row menu with Open, Correct practitioner and View in audit trail. The side panel lists Orders for with a Change link, the last order, the orders of the last 30 days with Open in Orders, and View in audit trail. New order lists the practitioners who order for the chosen client or location first; everyone stays choosable, and the links never choose a practitioner or limit an order. The Orders list's Find also finds orders by the ordering practitioner's family name or NPI.

## Technical notes

Migration `0008_practitioner_orders_for` adds `idn_practitioner_clients` (practitioner, client, optional location). `register_practitioner` and `update_practitioner` take `ordersFor` (the whole set; at most 50; each client and location must exist and a location must belong to its client); a correction that changes only the links still creates a revision, and its audit event carries `orders_for_changed`. `PractitionerView` carries `ordersFor` and `linkedSince`. Migration `0009_directory_history_orders_for` (identity) saves the links with each directory history revision, and the orders module adds an index of orders by practitioner and receipt. New read command `list_practitioner_activity` (Manage configuration, one audited access with the number of practitioners returned): per practitioner, the latest order's time and the clinic's order number and the orders received in the 30 days before now. `list_orders` search also matches the ordering practitioner's family name or NPI start.
