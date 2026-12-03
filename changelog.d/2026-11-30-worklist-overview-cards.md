---
date: 2026-11-30
type: changed
impact: high
title: Worklist opens on one card per method
area: Bench
link: /bench/worklist
---
The Worklist now opens on an overview: one card per method with its version in effect, how many accepted containers wait for a run, the oldest one received, and the buttons **Open worklist** and **Create run**. A method with nothing waiting stays visible, dimmed, with no buttons; the method used last is marked **Last used**. With a single method the page opens straight on its worklist. **All methods** above a worklist goes back to the overview. The version in effect is chosen automatically and a **Version** choice appears only when a method has more than one version open for work. The Method choice shows how many containers wait for each method, and **Bench › Worklist** in the navigation shows the number of distinct containers waiting. When a method's containers wait under more than one approved version, its card says so and the **Version** choice shows how many wait under each.

## Technical notes

New read command `get_worklist_overview` (authority to perform analysis; an unaudited read that returns counts and one time, no container labels), counting with the same rule as the worklist itself. The navigation asks for it every five minutes. No migration.
