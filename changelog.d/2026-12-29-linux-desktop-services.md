---
date: 2026-12-29
type: security
impact: high
title: Keep Linux desktop services connected
area: System
---
On Linux, a message with an unfamiliar header could interrupt the application's communication with desktop services. The updated D-Bus library ignores unrecognized header fields and flags so it can continue receiving messages.

## Technical notes

`zbus` and `zbus_macros` move to 5.19.1 for RUSTSEC-2026-0724. The GTK dependency `field-offset` moves to 0.3.8 because 0.3.6 was yanked.
