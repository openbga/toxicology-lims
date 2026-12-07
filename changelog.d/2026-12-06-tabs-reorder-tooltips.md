---
date: 2026-12-06
type: changed
impact: medium
title: Tabs show their full title, a tooltip, and can be reordered
area: System
link: /about
---
A tab shows its whole title while the tab bar has room; tabs shrink, and cut their titles, only when the bar is full. Hovering or focusing a tab shows its full title, and for a record page also the list and record. Tabs can be dragged along the bar as in a browser: the tab follows the pointer and the others slide aside to open its place; **Move tab left** and **Move tab right** in the tab's right-click menu and **Ctrl+Shift+Page Up** / **Page Down** move a tab without the mouse, and screen readers are told each move. The order is kept through a lock and Unlock.

## Technical notes

UI only (ticket #5085). The drag uses pointer events rather than the browser's drag and drop, so it does not depend on the desktop window passing drag events on every system; no dependency was added.
