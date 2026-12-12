# Branch `engine`: Priyanshu + Claude Code

**Goal:** a Python engine that simulates the twin networks, heals the radio mesh, infers leaks from pressure,
and speaks the contract (events out, commands in, `run_scenario` for sweeps).

Read first: `AGENTS.md` → `contract/CONTRACT.md` → this file → `status/ui.md`.

## Folder

```
engine/
  requirements.txt          simpy networkx numpy fastapi uvicorn pytest
  hydramesh/
    city.py                 seeded city → city.json (contract §2); same shape as contract/samples/city.json
    graphs.py               radio graph + pipe graph (NetworkX), cut points
    faults.py               random / corridor / targeted / trench / region failures, seeded
    radio_sim.py            SimPy packet mode: hop ACK, retries, queues (alert first), 10-min buffer
    routing/
      reactive.py           baseline 1: AODV-style rediscovery after failure
      disjoint.py           baseline 2: node-disjoint primary + backup
      risk_aware.py         spares avoiding shared corridors + learned failure zones
      hydramesh.py          risk_aware + pre-heal from permits + inference hand-off
    risk_zones.py           learn zones from co-failure history (fallback: corridor tags)
    inference.py            three alert states from pressure; NEVER sees leaks
    advisor.py              "repair one relay": revive each failed relay in a copy, re-score pipe_watched
    events.py               build contract events, seq counter, JSONL writer
    api.py                  ScenarioConfig + run_scenario (fast graph-level mode)
    server.py               FastAPI: /ws, /city, /results, /health
    hydraulics.py           ← Abdul's file. Use only the §7a interface. Until it lands, use a stub
  tests/
```

## Order of work

| Hours | Build | Done when |
|---|---|---|
| 0–4 | `city.py`, `graphs.py`, `faults.py`, `events.py` | `python -m hydramesh.city` writes a valid `city.json`; a corridor cut removes nodes from both graphs (test) |
| 4–9 | `reactive.py`, `disjoint.py`, `radio_sim.py` (hop ACK, retries), `server.py` with `/ws` + `kill_node` + `dig_trench` | UI shows live reroutes from the real engine (checkpoint 9) |
| 9–13 | `risk_aware.py`, `risk_zones.py`, pre-heal on `permit` | HydraMesh keeps a path on a corridor cut where `disjoint` loses it (test with fixed seed) |
| 13–17 | `inference.py`: anomaly reports, segment fit, demand-dip guard, three states, blind spots | One isolated zone produces a `suspected` alert; a demand spike produces none (tests) |
| 17–20 | `api.py` fast mode, `advisor.py`, counterfactual (same seed, other strategy) | `run_scenario` returns a full results row in < 0.5 s; advisor answers `ask_advisor` |
| 20–24 | Story-scene triggers, bug fixes, rehearse | Two clean demo runs |

## Rules specific to this branch

- **Inference isolation test:** `tests/test_inference_isolation.py` asserts `inference.py` does not import or
  receive leak schedules (inspect signatures; feed it only `expected()` + live readings).
- Until `hydraulics.py` lands from the `ui` branch, use `tests/stub_hydraulics.py` with the same interface.
- Use the same seed → same run. All randomness through one `random.Random(seed)` / `numpy.random.default_rng(seed)`.
- Emit `metrics` every simulated second. Emit `route_changed` with the right `rung` so the UI can show the healing ladder.
- Healing ladder (must match plan.md §2): 3 missed ACKs → spare (rung 2) → rediscovery (rung 3) → no path for
  60 s → isolated zone + inference (rung 4) → blind (rung 5). Permit → pre-heal (rung 1).

## What Abdul needs from this branch, and when

| By hour | Deliver |
|---|---|
| 4 | Real `city.json` from `/city` and an events stream on `/ws` (even if only startup routes + metrics) |
| 9 | All commands in contract §4 at least acknowledged; `kill_node`, `dig_trench`, `set_failure`, `reset` working |
| 13 | `alert` events with all three states |
| 17 | `run_scenario` stable, so his sweep runner can call it |
