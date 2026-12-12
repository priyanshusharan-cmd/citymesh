# Branch `ui`: Abdul + Codex

**Goal:** the experience judges see (Story, Control Room, Research Lab), plus the pressure model and the
experiment runner. It must work from the sample recording alone, before the engine exists.

Read first: `AGENTS.md` → `contract/CONTRACT.md` → this file → `status/engine.md`.

## Folders

```
ui/                         React + TypeScript + Vite
  src/
    contract.ts             copy of contract/types.ts (re-copy after every contract change)
    data/
      source.ts             one interface, two sources: RecordingSource (JSONL file) and LiveSource (WebSocket)
      store.ts              Zustand: city, node states, routes, segments, alerts, metrics, timeline
    twin/
      TwinView.tsx          two stacked canvases (radio above, pipes below), CSS 3D tilt, separation slider
      radioLayer.ts         nodes, links, active routes (cyan), rerouted paths (aquamarine), packets
      pipeLayer.ts          pipes (ocean blue), segment states, suspected leak (amber), blind (grey hatch)
    screens/
      Story.tsx             6 scenes, arrow keys, skip; drives the same TwinView
      ControlRoom.tsx       layers, break-it tools, incident feed, node inspector, advisor, strategy arena
      ResearchLab.tsx       results.csv → curves with 95% intervals (Apache ECharts), CSV export
    styles/tokens.css       colours and fonts from plan.md §6
experiments/
  sweep.py                  6 failure levels × 3 modes × 4 strategies × 20 seeds → results/results.csv
engine/hydramesh/
  hydraulics.py             HydraulicModel (contract §7a)
```

## Order of work

| Hours | Build | Done when |
|---|---|---|
| 0–4 | Vite app, tokens, `RecordingSource`, store, `TwinView` drawing `contract/samples/corridor_cut.jsonl` | Sample city visible; packets move along paths; playback bar scrubs time |
| 4–9 | `LiveSource` (WebSocket), Control Room break-it tools sending commands, incident feed | Killing a node in the UI kills it in the engine (checkpoint 9) |
| 9–13 | `hydraulics.py` (demand curve, leak decay along pipe graph, noise), leak + demand-spike injection in UI | Engine uses the real model; pipe layer shows pressure drops |
| 13–17 | Alert states drawn (direct red, suspected amber + evidence, blind hatch), node inspector, layer separation slider | A suspected leak with evidence shows live |
| 17–20 | `sweep.py` calling only `run_scenario`; Research Lab charts; advisor UI ("repair this relay: +x%") | Curves from real runs on screen |
| 20–24 | Story scenes (GSAP), presenter keys, polish, rehearse | Story plays end to end, then hands over to Control Room |

## Rules specific to this branch

- **Everything works from a recording.** `RecordingSource` is the fallback on stage if the engine crashes.
- Ignore unknown event types (the engine may add some in minor versions).
- Show `truth_leak` only when "Reveal truth" is on, or in replay.
- Never show a confidence percentage; show `evidence.strength` and the list of supporting sensors.
- `blind` segments are never drawn as healthy.
- Must run at 60 fps on Intel Iris Xe: draw on canvas, batch draws, cap packets on screen (~200), no blur filters.
- No runtime CDN: fonts and libraries are bundled.
- `hydraulics.py`: deterministic for (seed, t); its `readings()` is the only place leaks affect pressure.
- `sweep.py` imports only `hydramesh.api`. If you need more from the engine, request it in `status/ui.md`.

## What Priyanshu needs from this branch, and when

| By hour | Deliver |
|---|---|
| 9 | Commands sent exactly as contract §4 (with `cmd_id`) |
| 11 | `hydraulics.py` merged to `main` (the engine stub is replaced by it) |
| 17 | `sweep.py` running so the engine's fast mode gets real load |
