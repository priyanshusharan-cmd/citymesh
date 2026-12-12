# Status: branch `ui`

Newest entry first. Format: see AGENTS.md section 4.

## 2026-12-12 18:48 IST · Standalone demo checkpoint on hydramesh

- **Done** — From ui/ run npm ci, npm run build, then open dist/index.html. The story, live fault tools, comparison and lab run on a local TypeScript model. See ui/user.md for the demo and file map.
- **In progress** — Integration with the team engine is outstanding. The demo uses its own numeric IDs and frames. Its 1,440 results are standalone model runs.
- **Next** — Adapt contract/samples/corridor_cut.jsonl to the renderer, wire WebSocket commands and acknowledgements, then implement the section 7 hydraulics and sweep interfaces. Preserve offline fallback.
- **Blockers** — Live end-to-end verification needs the Python engine. Sample playback work can proceed independently.
- **Requests to the other side** — Flag availability of /city, /ws and run_scenario in status/engine.md.
- **Contract** — v1.0 unchanged.

## 2026-12-12: branch created
Done:        branch created from main with the v1.0 contract
In progress: nothing
Next:        hour 0–4 items in plans/ui.md
Blockers:    none
Requests to the other side: none
Contract:    v1.0, no change
