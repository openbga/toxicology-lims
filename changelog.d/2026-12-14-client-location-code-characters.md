---
date: 2026-12-14
type: fixed
impact: medium
title: Client and location codes accept only letters, digits, dot, underscore and hyphen
area: Laboratory setup
link: /configuration/clients
---
Add client and Add location now refuse a Code with a space or any other character the hint does not allow, and the message names each wrong character. The engine applies the same rule, so codes that arrive another way are refused too. Codes saved earlier are unchanged and Correct client still accepts them.
