# Branch `hydramesh`: Abdul + Codex

**Goal:** keep HydraMesh demo-ready at all times, and turn the app in `ui/` into the shared shell and core that
StreetMesh plugs into (contract v2).

Read first: `AGENTS.md` → `contract/CONTRACT.md` → this file → `status/streetmesh.md`.

## Where it stands (commit `8b6f61d`)

Complete standalone HydraMesh: seeded twin graphs, four strategies, pressure inference, buffering, a 1,440-run sweep,
Three.js district, a story with nine chapters and narration, Control Room, Failure Studio, Research Lab and offline builds.
10/10 tests pass. The core code still hard-codes 120 sensors and gateways `120`/`121`.

## Blocks, in order

### A. Adopt contract v2 (first, small)
- `git fetch && git merge origin/main` once the contract v2 and rules PRs are merged.
- `git mv status/ui.md status/hydramesh.md` and keep its history entries.

### B. Core refactor (checkpoint hour 4, unblocks StreetMesh)
Behaviour must not change. The water numbers stay identical apart from renamed fields.
1. Split `ui/sim/` into `ui/sim/core/` (mesh types, `advertise`, `spare`, `send`, `coverage`, `recommend`, `noise`, `range`)
   and `ui/sim/water/` (city, pressure, inference, engine, sweep, losses, signature).
2. Copy `contract/types.ts` into `ui/sim/core/types.ts`. `City` becomes `Mesh` plus a water-only `pipes`/`dist` extension.
3. Remove hard-coded `120`, `121`, `122` and `sensors = range(120)` from core: read `mesh.gateways` and `mesh.sensors`.
4. `send()` takes `loss(u, v)` instead of the `fade` set. `coverage()` and `recommend()` take a `near` function
   (water: one pipe edge from a connected sensor).
5. Renames from contract section 4: strategy `HydraMesh` → `Full` in data, shown as the scenario name in the UI;
   `Trial.leak` → `real`; `Alarm` → `Verdict` with evidence `{ id, value, arrival }`; add `scenario` to `Sample`, `falseSafe` to `Stats`.
6. Export `water: Scenario<WaterFrame>` from `ui/sim/water/index.ts`. Route the worker, the Lab and the shell through it.
7. `npm run record`, then `npm test`, `npm run build`, `npm run lint` and `npm run verify`. Confirm the 1,440-row results match before the rename.
8. Add a test that `ui/sim/water/pressure.ts` (inference) imports nothing that holds the leak source or truth.

### C. Shell and scenario switch (hour 4)
- Move the app frame into `ui/src/shell/` and the water layers, inspector and chapters into `ui/src/water/`.
- Header switch **Water · HydraMesh / Parking · StreetMesh**, using URL hash `#water` / `#street`. The street side is a stub: the shared district,
  an empty metric strip and the text "StreetMesh scenario loading from the streetmesh branch". It must not be a fake demo.
- Open a PR `hydramesh → main` titled `core: mesh-generic routing, Scenario module, scenario switch`.

### D. Publish the view API (contract 2.1, by hour 6)
- Open a contract-only PR that adds contract section 5's exact plug-in API: how a scenario adds Three.js layers, lens names,
  an inspector component and chapters. Use what the refactor actually needed. Priyanshu approves it.

### E. Fix what review found (any time before hour 13)
- With the Control Room or Research Lab open, the selected route and labels slide under the panel (seen: the `Direct S036`
  tag clipped by the Lab; the east gateway hidden by the Control Room). Frame the camera into the free area.
- Go through contract section 7 screen by screen and fix whatever breaks it.

### F. Research Lab for two scenarios (hour 17)
- One sweep CSV with a `scenario` column. A scenario filter, and a compare view: the same metric, the same axes, water beside street.

## Rules for this branch
- Keep HydraMesh demo-ready on every push. If the refactor breaks the story, revert first and fix after.
- Don't touch `ui/sim/street/`, `ui/src/street/` or `ui/tests/street*`.
- Record HydraMesh progress and requests in [its status file](../status/hydramesh.md). Use the [shared handoff](../docs/HANDOFF.md) for messages between local worktrees.
