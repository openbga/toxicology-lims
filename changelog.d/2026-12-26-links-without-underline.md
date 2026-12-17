---
date: 2026-12-26
type: changed
impact: low
title: Links are blue, without an underline
---
Links and clickable names in tables are now shown in blue without an underline, as in the new design. A link has no underline, not even when you point to it.

## Technical notes

`styles/global.css` sets `text-decoration: none` on `a`. The explicit underlines were removed from the link-styled button, the grid's identifier cells, and the name, count and contract-line links in the orders, reports, users, material-configuration, interfaces and updates screens.
