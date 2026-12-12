# Mesh contract, v2.0

This file is the **only** agreement between the two branches. If something is written here, both sides can rely on it.
If it isn't written here, neither side may assume it.

**v2.0 replaces v1.0.** v1.0 split the work into a Python engine and a React UI. Abdul has since built a complete,
tested TypeScript simulation and app (`hydramesh` branch, commit `8b6f61d`). v2.0 makes that app the base and
drops the Python server. There is now **one app with two city scenarios** on a shared self-healing core:

| Scenario | City service | What an "event" is | Deadline | Owner |
|---|---|---|---|---|
| **HydraMesh** (`water`) | Water-pipe pressure sensors, Basavanagudi | A leak | 5 s | Abdul |
| **StreetMesh** (`street`) | In-ground parking sensors, Commercial Street area | A bay changing state (car arrives or leaves) | 30 s | Priyanshu |

Both scenarios use the same mesh, the same healing ladder, the same strategies, the same metrics, the same
failure sweep and the same screens. That is the pitch: **one healing core, two city services, measured the same way.**

Changing this file: see [section 9](#9-changing-the-contract). TypeScript types: [`types.ts`](types.ts).

---

## 1. Layout and ownership

Everything lives in `ui/` (Vite, React 19, TypeScript, Three.js). No server, no Python and no network at runtime.

```
ui/sim/core/     mesh types, routing, spare search, radio timing, advisor, metrics helpers   Abdul
ui/sim/water/    HydraMesh: pipes, pressure model, inference, water engine, water sweep    Abdul
ui/sim/street/   StreetMesh: bays, cars, link shadowing, street summaries, street engine   Priyanshu
ui/src/shell/    header, scenario switch, timeline, metric strip, tools, panels, Lab, story player   Abdul
ui/src/water/    water scene layers, water inspector, water chapters                       Abdul
ui/src/street/   street scene layers, street inspector, street chapters                    Priyanshu
ui/tests/        water and core tests (Abdul); street*.test.ts (Priyanshu)
ui/recordings/   judge.json (water, Abdul); street.json (street, Priyanshu)
```

- Each side edits only its own folders. Shared folders (`ui/sim/core/`, `ui/src/shell/`) belong to Abdul. Priyanshu
  asks for changes to them through his status file, or in a PR that Abdul approves.
- `ui/package.json` and the build config belong to Abdul. Priyanshu adds no dependencies without asking.

---

## 2. The mesh

The shared core never knows which scenario it is running.

```ts
type MeshSite = { id: number; x: number; z: number; zone: number; kind: "sensor" | "gateway" };
type Mesh = { sites: MeshSite[]; radio: number[][]; sensors: number[]; gateways: number[] };
```

- IDs are dense integers `0..n-1`. Sensors come first and gateways last. `sites[i].id === i`.
- `radio[i]` lists radio neighbours, and links are symmetric. Every sensor is also a relay.
- `zone` is the shared-risk group: one street or corridor that a single trench, flood or resurfacing job can take out together.
- `x` and `z` are scene units on the ground plane (`y` is up). Each scenario states its scale in its README.
- Display names come from the scenario's `label(id)`, e.g. `S036` or `GW West` for water and `B-07` or `GW Lamp 2` for street. The core never formats names.
- Same seed means the same mesh, every time.

---

## 3. Shared core API (Abdul owns, both call)

These are generalised from `sim/routing.ts` in `8b6f61d`. The behaviour stays the same and the hard-coded ids `120`/`121` go away.

| Function | Does |
|---|---|
| `advertise(mesh, blocked)` | Gateway flood → for every site, the shortest path to a gateway (`[]` if none). The path starts at the site and ends at a gateway. |
| `spare(mesh, path, down, { diverse, groups })` | Pre-computed backup path that avoids the primary's relays. When `diverse` is set, it also charges for the same zone (+5) and for learned co-failure groups (+8). |
| `send(path, seed, epoch, loss, onAir, start)` | Hop-by-hop delivery with 3 tries, a 74 ms hop and a 120 ms ACK penalty. `loss(u, v)` returns the loss probability of the link, so the scenario decides what makes a link bad: water uses trench fade, street uses parked cars. |
| `coverage(mesh, paths, near)` | Sites that are watched: connected, or within `near(i)` of a connected sensor. |
| `recommend(mesh, failed, near)` | Ranks failed sites by how much coverage restoring each one would add back. |
| `noise(...keys)`, `range(n)` | Deterministic hash and range helpers. All randomness must come from `noise`, so runs repeat exactly. |

### Strategies (both scenarios)

`"Reactive" | "Disjoint" | "Diverse" | "Full"`. `Full` is the complete method. The UI shows it as the scenario's name
(**HydraMesh** or **StreetMesh**); data and CSV files store `Full`.

| Strategy | Spare routes | Zone-diverse | Learned co-failure | Pre-heal from permits | Silent-zone inference |
|---|---|---|---|---|---|
| Reactive | no (rediscover on failure) | – | – | – | – |
| Disjoint | yes | no | no | no | no |
| Diverse | yes | yes | no | no | no |
| Full | yes | yes | yes | yes | yes |

### Healing ladder (the same rungs in both scenarios)

`0` normal → `1` pre-heal (a permit is known) → `2` stored spare → `3` rediscovery flood → `4` inference from neighbours → `5` declared blind.
A scenario may skip a rung, but it may not add one or renumber them.

---

## 4. Scenario module (each side implements one)

Each scenario exports one object that satisfies `Scenario` in `types.ts`. Shell code talks to a scenario only through this object.

```ts
interface Scenario<F extends BaseFrame> {
  id: "water" | "street";
  name: "HydraMesh" | "StreetMesh";
  subject: string;            // "leak" | "bay change": used in copy, e.g. "leaks known on time"
  deadline: number;           // seconds: water 5, street 30
  label(id: number): string;
  mesh(seed: number): Mesh;
  signature(mesh: Mesh): Action[];                       // the scripted judge incident
  simulate(seed: number, mode: Strategy, actions: Action[], mesh?: Mesh): Run<F>;
  stats(frame: F): Stats;
  losses(mesh: Mesh, seed: number, pattern: Pattern, pct: number): number[];
  sweep(first: number, count: number, patterns?: readonly Pattern[], progress?: (p: number) => void): Sample[];
}
```

### Actions

Both scenarios support `cut`, `restore`, `permit`, `fade`, `trench`, `wait` and `reset`, with the meanings they have in
`8b6f61d`. `trench` is an outage plus an event at `source`. Extra kinds:

- **water:** `leak` (an event at `source` with no outage) and `dip` (a demand dip across the district, which must not raise an alarm).
- **street:** `rush` (moves the clock to the evening peak, when more cars are parked and links fade) and `night` (moves it to 03:00), each a `seconds` jump;
  `arrive` and `leave` (cars on the bays listed in `ids`; each car is one event).

### Frames

`simulate` returns `Run<F> = { seed, mode, frames: F[] }`. Frame 0 is the healthy state, and each action after that adds one frame.
Every frame has the `BaseFrame` fields from `types.ts`: `t`, `action`, `down`, `permits`, `fading`, `learned`,
`routes`, `backup`, `active`, `events`, `watched`, `bytes`, `tx`, `buffer`, `recovery`, `trials`.

- **WaterFrame** adds `pressure: number[]` and `alarm`. These are the same as in `8b6f61d`.
- **StreetFrame** adds `clock` (hour, 0–24) and `bays: BayView[]`, where `BayView = { id, shown: "free" | "taken" | "unknown", age }`.
  `shown` is what the street sign displays. It is built only from reports that were actually delivered.

### Trials and scoring

`Trial = { source, t, real, verdict, ok }`. `real` replaces `leak` from `8b6f61d`: it says whether the event truly happened.
`verdict.type` is `Direct | Inferred | Unknown | Clear`, the same as `Alarm` today. `ok` means the right location was known within `deadline`.

### Stats (one row of metrics; both scenarios fill every field, `null` = not applicable)

| Field | Meaning |
|---|---|
| `awareness` | % of real events known correctly within the deadline, **counting events at dead sensors**. This is the headline metric. |
| `direct` / `inferred` | Split of `awareness` by how the event was known. |
| `coverage` | % of sensor sites that are watched. |
| `falseSafe` | Count of sites shown as safe that were not. Street: full bays shown as free. Water: blind sites drawn as watched. **Must be 0 for `Full`.** |
| `falseAlarms` | Alerts at the wrong place, or when no event happened. |
| `precision` / `recall` | Precision and recall of inference only. `null` if there was none. |
| `recovery` | Seconds until the slowest broken route that recovered came back. |
| `bytes` / `tx` | Control bytes and radio transmissions. |
| `missed` | Real events not known in time. |

`Sample = Stats & { scenario, seed, pattern, loss, mode }`. `Pattern` is `"Scattered" | "Corridor" | "Targeted"`. `loss` is `0, 10, 20, 30, 40, 50`.

### Results CSV (Research Lab export; both scenarios in one file)

```
scenario,mode,pattern,loss,seed,awareness,direct,inferred,coverage,falseSafe,falseAlarms,precision,recall,recovery,bytes,tx,missed
```

An empty cell means `null`. Percentages are 0–100 here, because that is what the 1,440-row sweep already stores.

---

## 5. Shell ↔ scenario view (Abdul publishes the exact API as v2.1)

The shell owns the camera, the district base, the header, the timeline, the metric strip, the tools palette, the panel frame, the
Research Lab and the story player. A scenario plugs in:

1. **Scene layers:** Three.js objects added to a group the shell provides. A scenario builds them once per mesh and updates them per frame.
2. **Lenses:** its own list of lens names. Water uses `Radio, Pipes, Twin, Risk, Blind`; street uses `Radio, Bays, Twin, Risk, Blind`.
3. **Inspector:** a React component for the selected site, drawn inside the shell's panel frame.
4. **Chapters:** the story chapters (same JSON shape as `src/chapters.json`) and its recording.

Until v2.1 is merged, the street view lives behind the shell's scenario switch as a stub that shows only the mesh and the metric strip.

---

## 6. Honesty rules (both scenarios, enforced by tests)

1. **Inference never reads ground truth.** Water `infer()` receives only the mesh and delivered readings. Street
   estimation receives only delivered bay reports and the mesh. A test in each scenario fails if the estimator imports truth.
2. **Unknown is never shown as safe.** A blind pipe is never drawn as watched. A bay the network cannot see shows
   `unknown`, never `free`. `falseSafe` for `Full` must be 0, and a test asserts it.
3. **Misses count.** Events at dead sensors are in the denominator of `awareness`.
4. **Every number on screen comes from a run of this simulator,** or it is labelled `model assumption` or `sample`. No confidence percentages; use fit or residual.
5. **This is a synthetic teaching model.** Say so on the first screen of each scenario.

---

## 7. UI quality bar ("no vibe-coded UI")

Both sides hold every screen to this. A PR that breaks it is sent back.

- **One system.** Colours `#050C15 #42E8FF #247BFF #3DE6AD #FFB454 #FF535F`; fonts Space Grotesk (display), Manrope (text),
  IBM Plex Mono (numbers and ids, tabular). No new colours, fonts, shadows or radii without updating this list.
- **The two scenarios look like one product.** The same shell, panels, metric strip, chart and controls. Only scene layers,
  lens names, inspector content and copy differ.
- **No template filler.** None of these: emoji in the UI; gradient text; glass cards stacked on glass cards; decorative glows that carry no state;
  "AI-powered" or similar badges; stock icons used as decoration; placeholder or invented numbers; marketing adjectives ("seamless",
  "revolutionary", "cutting-edge"); centred hero followed by three feature cards.
- **Copy is plain and specific:** sentence case, units on every number, ids in mono. Say what happened ("S036 rerouted
  via Market corridor in 1.2 s"), not how it feels.
- **Motion has a job:** state change, cause and effect, or where something went. Use transform and opacity only, ease-out for entrances, no
  motion on repeated controls, and respect `prefers-reduced-motion`.
- **Nothing important hides under a panel.** With any panel open, the selected site, the active route and the alert label
  stay visible: frame the camera into the free area. Check at 1280×720 and 1920×1080 before every PR.
- **Every state is designed:** loading, empty (no events yet), error (worker failed) and blind are each shown on purpose.

---

## 8. Recordings and offline use

- `ui/recordings/judge.json` (water) and `ui/recordings/street.json` (street) are checked-in runs of each scenario's
  `signature` for all four strategies. The story and first paint use them, so the app opens instantly with no worker.
- A test regenerates each recording and fails if it no longer matches the engine. After any engine change, run `npm run record`.
- The built `dist/index.html` and `share/index.html` must run from `file://` with the network off.

---

## 9. Changing the contract

1. Open a PR that changes **only** files in `contract/`, titled `contract: ...`.
2. The other person approves it. Merge it to `main`. Both branches merge `main` before continuing.
3. Adding an optional field, an action kind or a lens is a **minor** bump (2.0 → 2.1). A rename or removal is **major** and
   needs both people to agree.
4. Never change the contract inside a feature commit.

---

## 10. What v2.0 removes from v1.0

The Python engine, FastAPI, WebSocket/JSONL protocol, `city.json`, string ids (`N001`, `P07`...), `hydraulics.py`
interface and `contract/samples/`. Their ideas survive in the scenario module (section 4) and the recordings (section 8).
