---
date: 2026-12-23
type: changed
impact: low
title: New look for the user menu
---
The user menu shows a round mark with your initials next to your name, in the top bar and at the top of the menu. Its sections have small capital headings, Sign out is in red, and menus and row actions have rounder corners.

## Technical notes

New `Avatar` component (`initialsOf` takes the first and last word of the display name). `UserMenu.module.css` and the shared popover of `RowActions.module.css` changed; no behavior changed.
