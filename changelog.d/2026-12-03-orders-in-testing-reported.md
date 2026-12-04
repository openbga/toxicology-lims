---
date: 2026-12-03
type: changed
impact: medium
title: Orders shows In testing and Reported, and how repeated tests were ordered
area: Front desk
link: /orders
---
The Status column in Orders now says **In testing** when a specimen of the order has been tested and not every tested specimen is reported yet, and **Reported** when every tested specimen has a released report that was not withdrawn. An order whose specimens are received but not yet in a run stays **Accepted – specimens received**. In the Tests tooltip, identical tests are listed once with their count and how they were ordered, for example **Synthetic drug screen (SYN-DS) × 4** with **1 initial, 3 add-on** under it.

## Technical notes

`list_orders` returns two new fields: `progress` on each order (computed from the analytical and reporting modules, never stored) and `kind` on each ordered test. No migration.
