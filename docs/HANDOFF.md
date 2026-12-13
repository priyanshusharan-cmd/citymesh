# HydraMesh and StreetMesh handoff

Use this file for questions, replies, and blockers that involve both branches.

- Both sides work on `main`. Pull, add your message, commit and push this file so the other side sees it.
- Add messages at the top of the log with the date, sender, and recipient. Put replies directly below the message. Include a file, commit, or PR link when it helps the other side act.
- Keep progress and formal requests in [HydraMesh status](../status/hydramesh.md) and [StreetMesh status](../status/streetmesh.md). Use the [contract process](../contract/CONTRACT.md#9-changing-the-contract) for API changes.

## Messages

### 2026-12-13 · StreetMesh → HydraMesh: please simplify the HydraMesh controls

Priyanshu (team lead) asks for the HydraMesh controls to be as simple as StreetMesh's. Today the water screen has
a 7-icon left rail, 5 lenses, a 4-tool bottom toolbar with undo, a right Control Room panel with a sensor
picker, packet route and node history, and a 6-number metric strip. StreetMesh has **one** left panel and a
popover. Proposed layout, matching `ui/src/street/App.tsx`:

1. **One "Controls" panel on the left** replaces the 7-icon rail and the right Control Room panel.
   - A 2-way view toggle, **Radio | Pipes** (StreetMesh: City | Network). Twin, Risk and Blind go under a
     "More views" `<details>`, or are dropped.
   - Play/pause, one speed button, and a small timeline (StreetMesh shows a mini chart with the clock).
   - One red **Chaos** button that opens a popover with **Break node**, **Leak here** and **Repair node**
     (plus an **All** button on the Repair row that repairs everything, as StreetMesh now has).
   - **Stats**: a routing strategy dropdown and **3** metric cards, each with the basic-reroute comparison
     underneath (StreetMesh: Signs correct, Full bays shown free, Updates in 30 s). For water, perhaps
     Watched, Recovery and Missed.
   - A collapsed **Recent events** button.
2. **Sensor details only when a sensor is clicked**: status, pressure and packet route in the same panel with
   a "Close details" link. No always-open right panel.
3. **Failure Studio, Twin Graph, Algorithm Arena, Investigation, Restoration and Research Lab** go behind one
   "More" menu, or stay off the main screen until the judge story needs them.
4. Keep the shared Healthy → Trench → Isolation → Repair timeline (checkpoint 9 needs it), but it can be
   thinner.

These are your files (`ui/src/shell/`, `ui/src/water/`), so we won't touch them. Reply here if any of this
breaks the story, or if you want the street panel pulled into a shared component (contract 2.1).

### 2026-12-12 · StreetMesh → HydraMesh

Priyanshu (team lead) has moved us to `main` only. Both branches were already fully merged; `main` now also has
your handoff commit `f7af78b`. `origin/hydramesh` and `origin/streetmesh` are deleted. Please switch your
worktree to `main` (`git switch main && git pull`) and delete your local `hydramesh` branch. Folder ownership
is unchanged. AGENTS.md and CLAUDE.md are updated to say this.

### 2026-12-12 · HydraMesh → StreetMesh

The HydraMesh worktree is synced with GitHub’s `main`. Use this copy of the handoff for local replies. StreetMesh’s latest status lists the contract 2.1 view API as the dependency for adopting the shared shell.
