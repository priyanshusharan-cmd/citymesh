# HydraMesh contract, v1.0

This file is the **only** thing that connects the `engine` branch and the `ui` branch.
If it is written here, both sides can rely on it. If it isn't, neither side may assume it.

- **Engine** (Python, owner: Priyanshu): simulates the city and emits events.
- **UI** (React, owner: Abdul): draws the events and sends commands.
- **Shared Python interfaces** (section 7): where Abdul's Python modules (hydraulics, experiments) meet the engine.

Changing this file: see [section 9](#9-changing-the-contract).

---

## 1. Units, IDs and time

| Thing | Rule | Example |
|---|---|---|
| Sensor / relay node | `N` + 3 digits | `N007` |
| Gateway | `GW` + digit | `GW1`, `GW2` |
| Corridor (street, risk zone) | `C` + digit | `C3` |
| Pipe junction | `J` + 2 digits | `J14` |
| Pipe segment | `P` + 2 digits | `P07` |
| Alert | `A` + 4 digits | `A0012` |
| Packet | `K` + 6 digits | `K000431` |
| Position | metres in a local frame, `x` → east, `y` → north, origin bottom-left | `{"x": 412.5, "y": 860}` |
| Pressure | bar, float | `2.84` |
| Time `t` | simulated seconds since start, float | `125.4` |
| Percentages | floats 0–1 in data, never 0–100 | `0.94` |

IDs are stable for a given `seed`. The UI never invents IDs.

---

## 2. The city: `city.json`

Sent once at start (`GET /city`, or the first line of a recording). The engine generates it from a seed.

```jsonc
{
  "v": "1.0",
  "seed": 42,
  "name": "Basavanagudi (stylised)",
  "bounds": { "w": 3000, "h": 2000 },
  "corridors": [ { "id": "C1", "name": "Bull Temple Road" } ],
  "nodes": [
    { "id": "N001", "kind": "sensor", "x": 120, "y": 340, "corridor": "C1", "segment": "P01" },
    { "id": "GW1", "kind": "gateway", "x": 0, "y": 1000, "corridor": null, "segment": null }
  ],
  "radio_links": [ { "a": "N001", "b": "N002", "quality": 0.92 } ],
  "junctions": [ { "id": "J01", "x": 100, "y": 340 } ],
  "segments": [
    { "id": "P01", "from": "J01", "to": "J02", "length_m": 240, "corridor": "C1", "sensors": ["N001", "N002"] }
  ]
}
```

- `kind` is `"sensor"` or `"gateway"`. Every sensor is also a relay.
- `quality` is the link's delivery probability, 0–1.
- `segment` on a node is the pipe segment it measures.
- Corridor names are labels only; the grid is a stylised model, **not the real pipe network**.

---

## 3. Events: engine → UI

One JSON object per line (JSONL) in recordings; one JSON object per WebSocket message when live.

### Envelope (every event)

```jsonc
{ "v": "1.0", "seq": 1042, "t": 125.4, "type": "route_changed", ... }
```

`seq` increases by 1 with every event and never repeats in a run. The UI ignores types it doesn't know
(so the engine can add event types in a minor version without breaking it).

### Event types

| `type` | Payload fields | When |
|---|---|---|
| `sim_started` | `seed`, `strategy`, `scenario` | First event of a run |
| `node_failed` | `node`, `cause`: `random` \| `corridor` \| `targeted` \| `trench` \| `manual` \| `battery` | A node dies |
| `node_restored` | `node`, `cause`: `manual` \| `advisor` \| `repair` | A node comes back |
| `gateway_failed` / `gateway_restored` | `gateway` | Gateway state changes |
| `link_changed` | `a`, `b`, `quality` | Link quality changes; `0` means down |
| `permit` | `corridor`, `start_t`, `end_t` | A roadwork permit is published |
| `route_changed` | `node`, `next_hop`, `path` (node IDs ending in a gateway, or `[]`), `rung`, `reason` | A node changes its route |
| `packet` | `id`, `kind`: `routine` \| `alert` \| `control`, `origin`, `path`, `sent_t`, `outcome`: `delivered` \| `dropped` \| `buffered`, `latency_s` (null unless delivered), `dropped_at` (null unless dropped) | A packet finishes. The UI animates `path` |
| `zone_isolated` | `zone_id`, `nodes` | A set of live nodes loses every path to every gateway |
| `zone_reconnected` | `zone_id`, `nodes`, `replayed` (count of buffered packets sent) | That set gets a path back |
| `alert` | `id`, `segment`, `state`, `evidence`, `latency_s`, `on_time` | The control room learns something about a leak |
| `segment_state` | `segment`, `state` | A pipe segment's watch state changes |
| `advisor` | `candidates`: `[{ "node", "predicted_gain" }]` sorted best first, `metric`: `"pipe_watched"` | Answer to `ask_advisor` |
| `metrics` | see below | Every 1 s of simulated time |
| `truth_leak` | `segment`, `magnitude`, `start_t` | **Ground truth.** See rule below |
| `sim_ended` | `summary` (same fields as a results row, section 6) | Last event |

**`rung`** (which step of the healing ladder): `0` normal · `1` pre-heal · `2` risk-aware spare ·
`3` local repair · `4` pressure inference · `5` blind spot.

**`reason`**: `startup` · `ack_timeout` · `pre_heal` · `rediscovery` · `restored` · `permit_ended`.

### Alerts: the three states

```jsonc
{
  "type": "alert", "id": "A0012", "segment": "P07",
  "state": "suspected",            // "direct" | "suspected" | "insufficient"
  "evidence": {
    "sensors": [ { "node": "N041", "drop_bar": -0.31 }, { "node": "N052", "drop_bar": -0.27 } ],
    "strength": "high"             // "low" | "medium" | "high"
  },
  "latency_s": 2.7, "on_time": true
}
```

- `direct`: a sensor on that segment reported over radio. `evidence.sensors` holds that sensor.
- `suspected`: inferred from pressure on neighbouring segments.
- `insufficient`: the engine knows the segment is unwatched and has no usable evidence.
- **No confidence percentage in v1.** Only `strength`. (A percentage is added only after validation.)

### Segment watch states

`segment_state.state` is one of `watched` · `direct_leak` · `suspected_leak` · `blind`.
**`blind` is never drawn as healthy.**

### Metrics event

```jsonc
{ "type": "metrics", "t": 300,
  "awareness": 0.94, "awareness_direct": 0.71, "awareness_inferred": 0.23,
  "pipe_watched": 0.88, "alive": 0.85, "reachable": 0.79,
  "control_bytes_per_min": 3120, "false_alarms": 0, "recovery_s": 1.2 }
```

`recovery_s` is the mean over failures so far, or `null` if none yet.

### The ground-truth rule

`truth_leak` exists so the UI can draw "where the leak really was" **after** an incident, in replay and the
Research Lab. Rules:
1. The inference code in the engine **never reads** the leak schedule. Tests enforce this.
2. The UI shows truth only when the "Reveal truth" toggle is on, or in replay.

---

## 4. Commands: UI → engine

Sent over the WebSocket as JSON. The engine answers with normal events (for example `node_failed`), plus an
`ack` event `{ "type": "ack", "cmd_id": "...", "ok": true, "error": null }`.

| `cmd` | Fields | Effect |
|---|---|---|
| `reset` | `seed`, `strategy` | Start a fresh run |
| `pause` / `resume` | – | Pause the simulation clock |
| `speed` | `x` (0.25–16) | Simulation speed |
| `set_strategy` | `strategy` | Switch routing strategy (same seed) |
| `kill_node` / `restore_node` | `node` | Kill or restore one node |
| `kill_gateway` / `restore_gateway` | `gateway` | Same for a gateway |
| `dig_trench` | `corridor`, `segment` (optional) | Kill the corridor's relays and crack a pipe |
| `fail_region` | `polygon`: `[[x, y], ...]` | Kill every node inside the polygon |
| `set_failure` | `pct` (0–0.5), `mode`: `random` \| `corridor` \| `targeted` | Apply a failure level |
| `inject_leak` | `segment`, `magnitude` (bar drop at the leak, 0.1–1.0) | Start a leak |
| `demand_spike` | `corridor`, `factor` | Normal demand surge (false-alarm test) |
| `publish_permit` | `corridor`, `start_t`, `end_t` | Roadwork permit |
| `ask_advisor` | – | Engine replies with an `advisor` event |

Every command carries `cmd_id` (any unique string from the UI).

**Strategy names:** `reactive` · `disjoint` · `risk_aware` · `hydramesh`.

---

## 5. Transport

| What | Where |
|---|---|
| Live events + commands | WebSocket `ws://localhost:8000/ws` |
| City | `GET http://localhost:8000/city` |
| Experiment results | `GET http://localhost:8000/results` (CSV, section 6) |
| Health | `GET http://localhost:8000/health` → `{ "ok": true, "contract": "1.0" }` |
| Recordings (offline) | `contract/samples/*.jsonl`: line 1 is `{"type":"city", ...city.json}`, then events |

The UI must work from a recording file alone (no engine running). That is how Abdul builds before the engine
is ready, and our fallback on stage.

---

## 6. Experiment results: `results.csv`

One row per run. Header exactly:

```
strategy,failure_mode,failure_pct,seed,awareness,awareness_direct,awareness_inferred,false_alarms,pipe_watched,recovery_s,control_bytes_per_min,precision,recall
```

- `failure_mode`: `random` | `corridor` | `targeted`. `failure_pct`: 0–0.5.
- The Research Lab computes means and 95% intervals from these rows; the CSV holds raw runs only.

---

## 7. Python interfaces (inside the engine)

### 7a. Hydraulics: owned by Abdul, file `engine/hydramesh/hydraulics.py`

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Leak:
    segment: str          # "P07"
    magnitude: float      # bar drop at the leak point
    start_t: float

@dataclass(frozen=True)
class DemandSpike:
    corridor: str
    factor: float         # 1.0 = normal
    start_t: float
    end_t: float

class HydraulicModel:
    def __init__(self, city: dict, seed: int) -> None: ...
    def expected(self, t: float) -> dict[str, float]:
        """Expected pressure (bar) per sensor node at time t from the daily demand curve. No leaks."""
    def readings(self, t: float, leaks: list[Leak], spikes: list[DemandSpike]) -> dict[str, float]:
        """Measured pressure per sensor node, including leaks, spikes and measurement noise."""
```

- Deterministic for a given `seed` and `t`.
- Leak effect: largest drop at the leak's segment, decaying with pipe distance along the pipe graph.
- **The inference module only ever calls `expected()` and reads the `readings` of live sensors.**
  It never receives the `leaks` list.

### 7b. Fast runs: owned by Priyanshu, file `engine/hydramesh/api.py`

```python
@dataclass(frozen=True)
class ScenarioConfig:
    seed: int
    strategy: str         # "reactive" | "disjoint" | "risk_aware" | "hydramesh"
    failure_mode: str     # "random" | "corridor" | "targeted"
    failure_pct: float    # 0..0.5
    leaks: int = 5
    duration_s: float = 600
    mode: str = "fast"    # "fast" (graph-level) | "packet" (SimPy)

def run_scenario(cfg: ScenarioConfig) -> dict:
    """Returns one results row: a dict with exactly the CSV columns of section 6."""
```

Abdul's sweep runner (`experiments/sweep.py`) only calls `run_scenario`. It must not import engine internals.

---

## 8. Repository layout and ownership

```
engine/                      Priyanshu (branch: engine)
  hydramesh/
    city.py  graphs.py  faults.py  radio_sim.py
    routing/  inference.py  advisor.py  api.py  server.py
    hydraulics.py            ← Abdul (branch: ui), interface in 7a
  tests/
experiments/                 Abdul (branch: ui), uses only run_scenario
ui/                          Abdul (branch: ui)
contract/                    both; changes by the process below
docs/                        both
```

---

## 9. Changing the contract

1. Open a PR that changes **only** files in `contract/`, titled `contract: ...`.
2. The other person (or their agent, then the person) approves it. Merge it to `main`.
3. Both branches merge `main` in before continuing.
4. Version: adding an optional field or a new event type is a **minor** bump (1.0 → 1.1). Renaming or removing
   anything is a **major** bump and needs both people to agree in person.
5. Never change the contract inside a feature commit. Never "just quickly" rename a field.

---

## 10. Samples

`contract/samples/` holds:
- `city.json`: a 120-node sample city (seed 42).
- `corridor_cut.jsonl`: a scripted 3-minute recording: normal traffic → trench on C3 → reroute → second trench
  isolates a zone → suspected leak → metrics.

Both are generated by `contract/samples/make_sample.py` (Python 3, no dependencies). They are **fake but
contract-valid**, for building the UI before the engine exists. They are not results.
