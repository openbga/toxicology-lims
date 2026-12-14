---
date: 2026-12-14
type: changed
impact: medium
title: Codes that differ only in upper or lower case are refused
area: Test catalog
---
A code now counts as already used when another record has the same letters in a different case, for example **pAnElCoDe01** next to **PANELCODE01** or **ur** next to **UR**. This applies to tests and panels, methods, analytes, specimen types, clients, client locations, storage locations and label printers. For the Test catalog the refusal appears under the Code field and names the record that holds the code, for example **This code is already used by PANELCODE01 Amphetamines Panel.** Codes saved earlier keep working.

## Technical notes

The catalog refusal is now a `validation` error on the `code` field (`duplicate`) instead of a `conflict`. Codes are compared with SQLite's `NOCASE` collation, which folds only the letters A to Z: a client code with another character, such as **Émile** and **émile**, is compared as typed. Stored duplicates are not changed.
