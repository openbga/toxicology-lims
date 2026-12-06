---
date: 2026-12-06
type: changed
impact: low
title: Short times and one rule for status badges in every table
---
Every date and time in a table now reads the way the Orders list does: `today 12:22`, `yesterday 09:05` or `20 Nov 14:31`, with the year only when it is not the current one. The time zone is named once in the column header, such as "Occurred (GMT+2)", and hovering a time shows the full date, time and zone. The list columns show hours and minutes, not seconds (the Audit trail's event panel still does), and sorting still uses the full time.

Status badges follow one color rule: Attested in Host health and Handed off in the Audit trail (now worded "Handed off to printer", as on the container page) are green. Availability shows as a badge (Active green, Retired gray) for practitioners, clients and analytes, in lists and panels. A badge is as wide as its text in every table.

## Technical notes

Grid columns opt in with `zoned: true` and `<Timestamp short>`. The status-tone test now scans every status map and literal badge for a word shown in two tones.
