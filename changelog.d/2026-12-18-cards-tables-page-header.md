---
date: 2026-12-18
type: changed
impact: medium
title: New look for page headers, cards and tables
---
Every list page now has its icon in a tile beside the title. Panels and lists are white cards with softer corners and a gentle shadow, and on list pages the search and filter bar is the top of the same card as the table. Table rows are taller and roomier, with a lighter header, and the open or selected row has a blue bar on its left edge.

## Technical notes

New tokens: `--space-7`, `--radius-card`, `--radius-tile`, `--shadow-card`, `--tile-size`, `--tile-icon-size`, `--color-active`, `--color-active-border`. `DataGrid` now owns its row (51px) and header (39px) heights and passes them to the stylesheet as custom properties; the virtualizer's row height had been left at 32px while the control height grew to 35px. The route (`app/routes.tsx`) provides the screen's navigation icon to `PageHeader` through `PageIconContext`.
