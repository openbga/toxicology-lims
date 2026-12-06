---
date: 2026-12-06
type: changed
impact: medium
title: Top bar: fewer items, with Health and Analyzers as status icons and one Help menu
area: System
---
The top bar now has the application name, a wider **Scan or search** field in the centre ("Scan or search accession, container, patient, order…") and four compact items at the right, instead of long texts.

**Health** is a heart icon with a dot: red when a check is in Alert, yellow with only warnings, green when everything is OK (no dot while the first check is not finished). Pressing it opens a small panel with the state, how many checks are in each state (a zero is gray), each alert by name with its summary, the time of the last check when all is OK, and **Open Host health**.

**Analyzers** is a short chip such as **6 analyzers** with a dot: green while every analyzer works or waits, red when one is in Error. Pointing at it shows the full count by state, for example "6 analyzers: 2 connected, 2 listening, 1 manual loading only, 1 disabled". It still opens the Analyzer listeners window, where an analyzer in Error now says since when ("Could not open the connection since today 12:10") and, for people who manage analyzers, a disabled analyzer says when and by whom it was disabled.

**Help** is one **?** icon that shows the number of new changes; its menu has **Page help** and **What's new** with the same number. Each icon shows its name when you point at it.

**What's new** now shows each change as a card instead of one long scrolling list. A menu at the left lists **All**, **Unreleased** and each version with its number of changes and narrows the list. At the right the newest change is featured on a row of its own, with its whole text and, in a column beside it, its type, date, area, release and link, and the next ones sit under it three to a row, showing their first lines with **Read more** for the rest. Seven changes show to a page, with **Previous page** (from the second page on), the page number and **Next page** under the cards.

## Technical notes

Runtime migration 0020 of the interfaces module adds `disabled_by` and `disabled_at` to `ifc_instruments`, set when an instrument is disabled and cleared when it is enabled; `InstrumentConfiguration` (`list_instruments`) gains an optional `disabled` stamp with the account's current display name. Analyzers disabled before this migration have no record and show only Disabled. The public `list_listener_status` is unchanged, so the sign-in screen names nobody.
