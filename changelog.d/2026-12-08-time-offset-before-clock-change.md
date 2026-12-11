---
date: 2026-12-08
type: fixed
impact: low
title: List times from before a clock change show their own offset
---
List pages name the time zone once in the column header with today's offset, such as "Released (GMT+2)". A time from before the change to winter time used to read as if it were in that offset. It now names its own, such as "22 Oct 17:32 GMT+3", on Reports, Orders, Runs, Users and Versions and updates.

## Technical notes

`formatShortReceived` adds the zone name when it differs from the zone name at the current time; the headers are unchanged.
