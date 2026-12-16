---
date: 2026-12-17
type: changed
impact: medium
title: New look for buttons, fields, checkboxes and status badges
---
Buttons, text fields, drop-down lists, checkboxes and status badges follow the new design: taller controls with rounder corners, tinted fields, a glow on the main action button, and checkboxes in the application's blue. Every status badge is now a pale tint with an icon and a word; holds and failures are no longer drawn as solid fills, so a Failed badge is a red x-circle and an Identity hold is a violet pause-circle.

## Technical notes

`--control-height` is 35px; `--badge-height`, `--radius-control` and `--shadow-primary` are new tokens, and the solid badge tokens and the `variant` prop of `StatusBadge` are gone. Input-like controls (`Form` control, `FindField`, `RecordPicker` chips, `SegmentedInput`) share the control radius and the sunken field background. `docs/governance/ui-standards.md` describes the badge weights.
