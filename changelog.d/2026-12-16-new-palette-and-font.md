---
date: 2026-12-16
type: changed
impact: medium
title: A new color palette and the Inter font
---
The application now uses a new palette: an indigo blue for the main action button, links and the active item, a violet for holds and paused states, and softer tints for the status badges, in both the light and the dark appearance. Text is set in the Inter font, which now comes with the application, so it looks the same on every computer and without a network connection.

## Technical notes

Inter (variable weight, Latin and Latin Extended ranges, SIL Open Font License 1.1) is bundled in `ui/src/styles/fonts/` with its license; `NOTICE` and `docs/governance/library-policy.md` record it. The color tokens in `ui/src/styles/tokens.css` take the new values, add `--color-page`, `--color-primary`, `--color-primary-hover` and `--color-on-primary`, and the contrast test now uses the WCAG 2.2 AA minimums (4.5:1 for text, 3:1 for control borders and the focus ring). Three values are darker than the mockups so they pass: the control border, the subtle text and the success text; in the dark appearance the control border and the primary fill are also adjusted.
