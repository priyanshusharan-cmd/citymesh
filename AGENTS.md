# AGENTS.md: rules for every AI agent in this repo

Read this first, every session. It applies to **Claude Code** (Priyanshu, branch `streetmesh`) and **Codex**
(Abdul, branch `hydramesh`). Two humans, two agents, one app, one contract.

> **2026-12-12: everyone works on `main` now.** The `hydramesh` and `streetmesh` branches are merged and
> deleted. Folder ownership in section 2 still applies: each side edits only its own files. Where this file says
> "your branch", read `main`.

## 0. Read order at the start of every session

1. This file.
2. [`contract/CONTRACT.md`](contract/CONTRACT.md) (v2): the only agreement between the two branches.
3. Your branch plan: [`plans/streetmesh.md`](plans/streetmesh.md) or [`plans/hydramesh.md`](plans/hydramesh.md).
4. **The other side's status file** on `main` (`status/streetmesh.md` or `status/hydramesh.md`): what they
   finished, and what they need from you.
5. [`plan.md`](plan.md) only if you need the big picture.

## 1. What we are building

One offline app in `ui/` with two city scenarios on one self-healing mesh core:
**HydraMesh** (water-pipe leak sensors) and **StreetMesh** (parking bay sensors). The judges see one product that
heals the same way and is measured the same way in two city services. Contract v2 section 1 has the folder layout.

## 2. Who owns what

| Branch | Human | Agent | Owns (may edit) |
|---|---|---|---|
| `hydramesh` | Abdul (`Arsh1255`) | Codex | `ui/` except the street folders below, `plans/hydramesh.md`, `status/hydramesh.md` |
| `streetmesh` | Priyanshu (`priyanshusharan-cmd`) | Claude Code | `ui/sim/street/`, `ui/src/street/`, `ui/tests/street*.test.ts`, `ui/recordings/street.json`, `plans/streetmesh.md`, `status/streetmesh.md` |
| both | both | both | `contract/` (only by the contract process), `README.md`, `docs/`, `AGENTS.md` (by PR, other human approves) |

- Shared code (`ui/sim/core/`, `ui/src/shell/`, `ui/package.json`, build config) belongs to Abdul. Priyanshu
  asks for changes in `status/streetmesh.md`, or sends a small PR that Abdul approves.
- **Never edit a file the other side owns.** If you need something, write it under "Requests to the other side"
  in your own status file and tell your human.
- The `engine` and `ui` branches from contract v1 are retired. Don't use them.

## 3. The contract is law

- Build only against `contract/CONTRACT.md`. Do not rely on anything the other side does that isn't written there.
- **Never change `contract/` inside a feature commit.** To change it, use a separate PR that touches only `contract/`,
  titled `contract: ...`. The other human approves it and it merges to `main`; then both branches merge `main`.
- Adding something optional is a minor bump (2.0 → 2.1). Renames and removals need both humans.
- Contract types live in `contract/types.ts`. Copy them into `ui/sim/core/types.ts`; never import `contract/` at runtime.

## 4. Git rules (mandatory)

- **Author = your human's own GitHub account. No AI attribution anywhere.**
  - No `Co-Authored-By:` trailers. No "Generated with Claude Code", "Codex" or similar lines in commits or PRs.
  - Before your first commit in a session, check that `git config user.name` and `git config user.email` are your
    human's, set locally for this repo.
- Work on `main`. Never force-push `main`. Pull before you start and push small commits often, so the other side sees them.
- Small commits with plain messages, e.g. `core: take gateways from the mesh instead of 120/121`.
- Merge into `main` through a PR at each checkpoint (section 7). The other human reviews it.
- Before starting work, run `git pull --rebase` on `main`.
- Never commit secrets, `.env`, `node_modules/`, `dist/`, `share/`, videos, or files over 5 MB.

## 5. End-of-session handoff (every session, no exceptions)

Before you stop, update your status file and commit it:

```
## <date> <time>: <one line summary>
Done:        what now works, and how to see it (command or screen)
In progress: what is half-built, and where
Next:        the next 1–3 steps
Blockers:    anything stopping you
Requests to the other side: what you need from them (contract fields, fixes, data)
Contract:    "no change", or the contract PR you opened
```

Newest entry at the top. Keep it short.

## 6. Quality bar

- **Both humans must be able to explain and change every line** (competition rule). Prefer plain, readable code
  over clever code. Comment *why*, not *what*. No large generated blobs nobody understands.
- Before every push, from `ui/`: `npm test`, `npm run build` and `npm run lint` all pass. `npm run verify` must pass before every PR to `main`.
- **Honesty rules** are in contract section 6. In short: inference never reads truth, unknown is never shown as
  safe, misses count, every number comes from a run, and there are no confidence percentages.
- **UI quality bar** is in contract section 7 ("no vibe-coded UI"). Before a PR, screenshot every screen you changed at
  1280×720 and 1920×1080 and check that nothing is clipped, overlapping, or hidden under a panel.
- Everything runs offline on a laptop with integrated graphics. No cloud, no external APIs, no CDN at runtime.

## 7. Checkpoints (24-hour build)

| Hour | Merged to `main` and this works |
|---|---|
| 4 | Core takes a `Mesh`; water runs through the `Scenario` object with the same results; the scenario switch shows a street stub. Street sim passes its first tests. |
| 9 | StreetMesh signature incident (evening rush + resurfacing cut) plays in the Control Room with the shared timeline and metric strip. |
| 13 | Street rung 4 works: a silent street shows an honest range and `unknown` bays, never a false `free`. Both stories are playable. |
| 17 | One sweep CSV holds both scenarios; Research Lab compares them side by side. |
| 20 | Feature freeze. Only fixes and story polish after this. |
| 22 | Code freeze. Rehearse. |

If a checkpoint is missed, apply the cut list in `plan.md` section 8 immediately. Don't negotiate with the clock.
StreetMesh is the first thing cut: HydraMesh alone must always be demo-ready on `main`.

## 8. When the two sides disagree

The contract decides. If the contract doesn't cover it, the agent writes the question in its status file
under "Requests to the other side" and stops guessing. Humans decide. Priyanshu is team lead and has the final say.
