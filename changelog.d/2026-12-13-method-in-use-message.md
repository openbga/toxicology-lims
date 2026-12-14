---
date: 2026-12-13
type: fixed
impact: medium
title: Approving or retiring a method version names the tests and panels that use it
area: Test catalog
link: /configuration/methods
---
When a current test or panel still uses a method version, approving a new version or retiring it is refused with a message that says what to do (draft and approve a new version of it that uses another method version, then try again) and a "Used by" list that names each test or panel by code, name and version, with a link to it. The refusal no longer shows internal identifiers.

## Technical notes

`CatalogError::MethodInUse` now carries the blocking tests and panels (ID, code, name, version). The command error keeps the `gate_blocked` code and adds one `method_in_use` gate reason per test or panel; `GateReason` has a new optional `orderable` field (`GateOrderable`). No migration.
