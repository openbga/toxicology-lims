---
date: 2026-11-30
type: added
impact: high
title: Open several pages in tabs in the same window
---
Pages now open in tabs above the page. Each tab keeps its own page, filters, scroll position and typed input, so you can check Logs while you enter an order. A normal click opens a page in the tab you are in; Ctrl+click, the middle mouse button, or right-click and Open in new tab open it in a new tab. Use + or Ctrl+T for a new tab on Work queues, right-click a tab for New tab, Duplicate tab, Close tab, Close other tabs and Close tabs to the right, and Ctrl+Tab and Ctrl+Shift+Tab to move between tabs. Up to 10 tabs can be open. A dot marks a tab with input that is not saved, and closing it asks first.

## Technical notes

Sign-out or a different person signing in closes all tabs. Lock keeps the same person's tabs; after Unlock each tab loads its page again, so pages whose viewing is audited are recorded again. The application no longer uses the window's address fragment (`#/...`) for its pages.
