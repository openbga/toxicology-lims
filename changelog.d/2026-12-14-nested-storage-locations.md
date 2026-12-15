---
date: 2026-12-14
type: added
impact: high
area: Laboratory setup
title: Storage locations nest, with a type, an allowed temperature range and a capacity
link: /setup/material
---
A storage location can now be placed **Inside** another, so a shelf is recorded in its refrigerator and the refrigerator in its room. Each location can have a **Type** (Room, Refrigerator, Freezer, Shelf, Rack or Box), **Lowest allowed (°C)** and **Highest allowed (°C)**, or use the range of the location it is inside, and a **Capacity (positions)**. Storage locations are now a tree you can expand and collapse, with the columns Type, Temperature range and Containers (used of capacity), such as 12 of 80; a location with others inside it counts their containers too. Locations that are full, or at 90% or more of their capacity, are marked, and the Move container list marks them without blocking the move. Storage excursions show the allowed range of the location beside each incident so a reading can be compared with it. Existing locations stay as they are, at the top level.

## Technical notes

Migration 0006 of the specimens module adds nullable `parent_id`, `location_type`, `lowest_celsius`, `highest_celsius`, `capacity` and `uses_parent_range` (default 0) to `spc_locations`; nothing is rewritten. `configure_location` accepts the new optional fields, refuses cycles and nesting deeper than 6 levels, and records the type, whether it is nested and the capacity in its audit event.
