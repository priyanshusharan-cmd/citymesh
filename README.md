# HydraMesh + StreetMesh

**Team Semantic Error · Hacker Town 2026 · Track 1, PS 3: The Self-Healing Mesh**

One self-healing sensor mesh, two city services. **HydraMesh** watches water pipes: it reroutes over the radio
while a path exists, and infers leaks from water pressure when no radio path does. **StreetMesh** watches parking
bays, where a parked car shadows the very sensor under it: it heals around the cars and never shows an unknown bay
as free. Both are measured the same way: what the city still knows in time, not how many packets arrive.

| Start here | |
|---|---|
| [plan.md](plan.md) | The full plan: idea, metrics, demo, 24-hour build |
| [contract/CONTRACT.md](contract/CONTRACT.md) | The agreement between the two branches (v2: one app, two scenarios) |
| [AGENTS.md](AGENTS.md) | Rules for the AI agents and for git |
| [plans/hydramesh.md](plans/hydramesh.md) · [plans/streetmesh.md](plans/streetmesh.md) | Per-branch plans |
| [status/](status/) | Progress and requests for each branch |
| [Shared handoff](docs/HANDOFF.md) | Messages between the HydraMesh and StreetMesh worktrees |

Branches are `hydramesh` (Abdul), `streetmesh` (Priyanshu), and `main` (merged at checkpoints).

## Run the demo

Run `cd ui`, `npm ci` and `npm run build`, then open `ui/dist/index.html` from the repository root. Use **Water / Parking** to switch scenarios. See the [build instructions](ui/README.md) and [HydraMesh presenter guide](ui/user.md) for details.
