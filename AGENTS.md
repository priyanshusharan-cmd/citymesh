# AGENTS.md: rules for every AI agent in this repo

Read this first, every session. It applies to **Claude Code** (Priyanshu, branch `engine`) and **Codex**
(Abdul, branch `ui`). Two humans, two agents, two branches, one contract.

## 0. Read order at the start of every session

1. This file.
2. [`contract/CONTRACT.md`](contract/CONTRACT.md): the only agreement between the two branches.
3. Your branch plan: [`plans/engine.md`](plans/engine.md) or [`plans/ui.md`](plans/ui.md).
4. **The other side's status file** on `main` (`status/engine.md` or `status/ui.md`): what they finished,
   what they need from you.
5. [`plan.md`](plan.md) only if you need the big picture.

## 1. Who owns what

| Branch | Human | Agent | Owns (may edit) |
|---|---|---|---|
| `engine` | Priyanshu (`priyanshusharan-cmd`) | Claude Code | `engine/` except `engine/hydramesh/hydraulics.py`, `plans/engine.md`, `status/engine.md` |
| `ui` | Abdul (`Arsh1255`) | Codex | `ui/`, `experiments/`, `engine/hydramesh/hydraulics.py`, `plans/ui.md`, `status/ui.md` |
| both | both | both | `contract/` (only by the contract process), `README.md`, `docs/` |

**Never edit a file the other side owns.** If you need something from them, write it under
"Requests to the other side" in your own status file and tell your human.

`hydraulics.py` lives in `engine/` but belongs to Abdul. Priyanshu's code only calls the interface in
contract section 7a. Abdul's code only calls `run_scenario` (section 7b) from the engine.

## 2. The contract is law

- Build only against `contract/CONTRACT.md`. Do not rely on anything the other side does that isn't written there.
- **Never change `contract/` inside a feature commit.** To change it: a separate PR touching only `contract/`,
  titled `contract: ...`, approved by the other human, merged to `main`, then both branches merge `main`.
- Adding an optional field or event type is a minor bump (1.0 → 1.1). Renames and removals need both humans to agree.
- After a contract change, regenerate the samples: `python3 contract/samples/make_sample.py`.
- The UI must keep working from `contract/samples/corridor_cut.jsonl` with no engine running.

## 3. Git rules (mandatory)

- **Author = your human's own GitHub account. No AI attribution anywhere.**
  - No `Co-Authored-By:` trailers. No "Generated with Claude Code", "Codex" or similar lines in commits or PRs.
  - Before your first commit in a session, check: `git config user.name` and `git config user.email` must be
    your human's, set locally for this repo.
- Work only on your branch. Never commit directly to `main`. Never force-push `main` or the other person's branch.
- Small commits with plain messages: `routing: add risk-aware spare selection`.
- Merge into `main` through a PR at each checkpoint (section 6). The other human reviews it.
- Before starting work: `git fetch && git merge origin/main` into your branch.
- Never commit secrets, `.env`, `node_modules/`, `.venv/`, or large generated results (keep `results/*.csv` under 5 MB).

## 4. End-of-session handoff (every session, no exceptions)

Before you stop, update your status file (`status/engine.md` or `status/ui.md`) and commit it:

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

## 5. Quality bar

- **Both humans must be able to explain and change every line** (competition rule). Prefer plain, readable
  code over clever code. Comment *why*, not *what*. No large generated blobs nobody understands.
- Engine: `pytest` passes before every push. UI: `npm run build` and `npm run lint` pass before every push.
- **Honesty rules:**
  - Inference code never reads the leak schedule or `truth_leak`. A test enforces this.
  - No invented results. Every chart number comes from a real run of the engine (or is labelled "sample").
  - No confidence percentages until validated; use `strength`.
  - Blind spots are shown as blind, never as healthy.
- Everything runs offline on a laptop with integrated graphics. No cloud, no external APIs, no CDN at runtime.

## 6. Checkpoints (24-hour build)

| Hour | Both branches merged to `main` and this works |
|---|---|
| 4 | Engine emits real `city.json` + events; UI draws them |
| 9 | UI sends `kill_node` / `dig_trench`; engine responds live |
| 13 | A suspected leak from pressure inference appears in the UI |
| 17 | `results.csv` from the sweep shows in the Research Lab |
| 20 | Feature freeze. Only fixes and story polish after this |
| 22 | Code freeze. Rehearse |

If a checkpoint is missed, apply the cut list in `plan.md` section 8 immediately. Don't negotiate with the clock.

## 7. When the two sides disagree

The contract decides. If the contract doesn't cover it, the agent writes the question in its status file
under "Requests to the other side" and stops guessing. Humans decide. Priyanshu is team lead and has the final say.
