---
date: 2026-12-03
type: added
impact: medium
title: Specimen types: Used by, Availability, Show retired and Correct specimen type
area: Test catalog
link: /configuration/specimen-types
---
The Specimen types list has a **Used by** column (how many methods and tests use the type) and an **Availability** column (Active or Retired), and **Show retired** under More filters. **Correct specimen type**, in the row menu and on the type's page, changes the code, name or availability as a new revision with a required reason. The code can change only while nothing uses the type, and a type cannot be retired while a method, test or panel version in effect or in draft uses it. A retired type is not offered to new method versions. The type's page lists the methods, tests and panels that use it as links.

## Technical notes

New commands `update_specimen_type` (manage configuration, audited), `specimen_type_history` and `specimen_type_usage`. Migration 9 of the catalog module adds `cat_specimen_type_history`, `active` and `revision` to `cat_specimen_types`, with a baseline revision for every existing type.
