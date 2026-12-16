---
date: 2026-12-19
type: changed
impact: low
title: New look for the side panel
---
The panel beside a list now matches the new cards: softer corners, a gentle shadow and a blue line along its top edge. The status sits above the record's name, with Previous, Next and Close on the same row, and the name is larger.

## Technical notes

`DetailPanel` draws its top line with `::before` (`--panel-accent-height`), uses `--radius-card` and `--shadow-card`, and its header holds a top row (status, tools) above the `h2`. No props changed.
