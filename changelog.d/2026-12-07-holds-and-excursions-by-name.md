---
date: 2026-12-07
type: changed
impact: medium
title: Excursions, storage locations and holds shown by name in the audit trail, container history and result review
area: Quality and audit
link: /audit
---
**Audit trail:** the **Record** column names a storage excursion by its place, start and what was observed (for example "Excursion · Fridge 1 (2–8 °C) · 2026-12-07 08:00 UTC · Temperature 11 °C for 40 min") and links to it, a storage location by code and name, and a container hold by the container's barcode and the kind of hold, instead of a cut ID.

**Container lookup, History, Holds and releases:** each placement and each release of a hold is its own line, oldest first, in the form "Excursion hold placed – today 14:06 – robertdanila – reason." The kind of hold is a badge, the time is short (the full time with the zone is the tooltip), a page holds the newest 50 events and lists them oldest first, the person is shown by name, and an excursion hold links to its excursion. A reason that ends in a full stop no longer gets a second one, also in the open hold line above the actions. The tab count now counts these events.

**Result review:** a container with an open excursion or quality hold is listed under "Blocking review of …" as **Container on hold:** "Container C00000001 has an open excursion hold." with the barcode linking to Container lookup. When the review is blocked does not change.

## Technical notes

No migration. `MaterialHistoryEntry` gains optional `holdKind` and `excursionId`; hold events have `kind` `hold_placed` or `hold_released` and `totals.holds` counts events. `GateReason` gains an optional `container` (`barcode`, `holdKind`) on the codes `container_quality_hold` and `container_excursion_hold`, whose messages now name the container; the review's `container_on_hold` code is unchanged. Audit record labels for `excursion`, `location` and `hold` are resolved at read time; stored audit records are unchanged. The excursion label carries its start as the stored UTC instant, which the audit trail shows as a short time in the laboratory zone. `MaterialHistorySnapshot` gains `maxReleasedAt`, so a release made after a page was read does not change that snapshot's pages or totals. A report-release gate is kept for each held container, not once for its code.
