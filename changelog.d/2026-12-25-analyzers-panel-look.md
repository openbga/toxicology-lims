---
date: 2026-12-25
type: changed
impact: low
title: New look for the analyzers panel in the top bar
---
The analyzers chip is a bordered chip, and the panel it opens has a heading with the analyzers counted by state and an overall badge ("All working" or "n in error"). Each analyzer has a mark for its state, its name with the reason and the time, its state as a badge and its Enable or Disable button at the right.

## Technical notes

`ListenerList.tsx` (`ListenersHeader`, the row layout), `listeners.module.css`, and the counting moved to `lib/listenerDetail.ts` (`listenerCounts`) so the sign-in card and the panel count the same way. The connection details in the mockup (port, speed) are not part of `ListenerStatusView` and are not shown.
