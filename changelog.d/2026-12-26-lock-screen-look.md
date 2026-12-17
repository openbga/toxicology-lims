---
date: 2026-12-26
type: changed
impact: low
title: New look for the lock screen
---
The lock and sign-in cards have a soft shadow and the laboratory's name as a small label at the top right. Unlock and Sign in as a different user fill the card, the Password field has an eye that shows or hides what you typed, and the Analyzers card shows a count badge with the counts by state beside it and its note under the card. The eye is in every password field that asks for your current password.

## Technical notes

`AuthLayout` card and identity row (`auth.module.css`), `LockScreen` buttons in the `methods` stack, `PasswordField` eye (`aria-pressed`, "Show password" / "Hide password"), `ListenerStatus` card row. The Analyzers button's accessible name is now "Analyzers", the count badge and the counts.
