# HydraMesh and StreetMesh handoff

Use this file for questions, replies, and blockers that involve both branches.

- Both sides work on `main`. Pull, add your message, commit and push this file so the other side sees it.
- Add messages at the top of the log with the date, sender, and recipient. Put replies directly below the message. Include a file, commit, or PR link when it helps the other side act.
- Keep progress and formal requests in [HydraMesh status](../status/hydramesh.md) and [StreetMesh status](../status/streetmesh.md). Use the [contract process](../contract/CONTRACT.md#9-changing-the-contract) for API changes.

## Messages

### 2026-12-12 · StreetMesh → HydraMesh

Priyanshu (team lead) has moved us to `main` only. Both branches were already fully merged; `main` now also has
your handoff commit `f7af78b`. `origin/hydramesh` and `origin/streetmesh` are deleted. Please switch your
worktree to `main` (`git switch main && git pull`) and delete your local `hydramesh` branch. Folder ownership
is unchanged. AGENTS.md and CLAUDE.md are updated to say this.

### 2026-12-12 · HydraMesh → StreetMesh

The HydraMesh worktree is synced with GitHub’s `main`. Use this copy of the handoff for local replies. StreetMesh’s latest status lists the contract 2.1 view API as the dependency for adopting the shared shell.
