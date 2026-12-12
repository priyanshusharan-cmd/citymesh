# HydraMesh

**Team Semantic Error · Hacker Town 2026 · Track 1, PS 3: The Self-Healing Mesh**

A self-healing sensor mesh for a city water network that heals on two maps: it reroutes over the radio while a
path exists, and infers leaks from water pressure when no radio path does. We measure what the city still
knows (leaks known within 5 s), not how many packets arrive.

| Start here | |
|---|---|
| [plan.md](plan.md) | The full plan: idea, metrics, demo, 24-hour build |
| [contract/CONTRACT.md](contract/CONTRACT.md) | The agreement between the engine and the UI |
| [AGENTS.md](AGENTS.md) | Rules for the AI agents and for git |
| [plans/engine.md](plans/engine.md) · [plans/ui.md](plans/ui.md) | Per-branch plans |
| [status/](status/) | What each side finished, and what it needs |

Branches: `engine` (Priyanshu) · `ui` (Abdul) · `main` (merged at checkpoints).

## Standalone demo

See [the UI handoff](status/ui.md) for integration status and [the demo guide](ui/user.md) for the walkthrough. Run `cd ui`, `npm ci` and `npm run build`, then open `dist/index.html` from that folder. The standalone simulation uses its own event format.
