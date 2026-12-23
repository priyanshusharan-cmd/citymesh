<img src="docs/assets/citymesh-hero.svg" width="100%" alt="CityMesh: self-healing sensor networks. A 3D city block in daylight where a parking sensor fails and its report switches to a backup route to the lamp-post gateway.">

<p align="center">
  <a href="https://priyanshusharan-cmd.github.io/citymesh/"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-open%20CityMesh-0a8fb0?style=for-the-badge"></a>
  <a href="docs/USER_MANUAL.md"><img alt="User manual" src="https://img.shields.io/badge/user%20manual-read-0f9e72?style=for-the-badge"></a>
  <a href="https://github.com/priyanshusharan-cmd/citymesh/actions/workflows/citymesh.yml"><img alt="Deploy" src="https://github.com/priyanshusharan-cmd/citymesh/actions/workflows/citymesh.yml/badge.svg"></a>
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React%2019-087ea4?logo=react&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-1c2a33?logo=threedotjs&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646cff?logo=vite&logoColor=white">
  <img alt="Runs offline" src="https://img.shields.io/badge/runs-offline-d98a00">
  <img alt="Hacker Town 2026" src="https://img.shields.io/badge/Hacker%20Town%202026-Track%201%20·%20PS%203-55666f">
</p>

<p align="center">
  <a href="#-demo">Demo</a> ·
  <a href="#-the-problem">Problem</a> ·
  <a href="#🅿️-streetmesh--parking">StreetMesh</a> ·
  <a href="#-hydramesh--water">HydraMesh</a> ·
  <a href="#️-how-it-heals">How it heals</a> ·
  <a href="#-results">Results</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-quick-start">Quick start</a> ·
  <a href="docs/USER_MANUAL.md">Manual</a>
</p>

<h3 align="center">A city sensor network that repairs itself, so leaks and free parking are still reported when sensors fail.</h3>

**CityMesh** is a browser-based 3D simulator for urban sensor networks. Break a sensor, watch the report take its backup route, and see what the people relying on the service would see. One self-healing routing engine runs two city services side by side: **StreetMesh** for street parking and **HydraMesh** for water pipes.

<img src="docs/assets/results.svg" width="100%" alt="Results as stat cards: leaks reported on time 100% vs 0%, full bays shown free 0 vs up to 13, city sensors still heard at 20% failure 80% vs 49%.">

<img src="docs/assets/road.svg" width="100%" alt="">

## 🎬 Demo

The two-minute walkthrough follows a parking outage at rush hour and a water leak during roadwork.

https://github.com/user-attachments/assets/c1d67173-23bd-4739-854c-f26699f61311

> **Try it yourself:** the [live demo](https://priyanshusharan-cmd.github.io/citymesh/) opens on StreetMesh at 1 PM. Switch to HydraMesh with the toggle at the top, or open [`#water`](https://priyanshusharan-cmd.github.io/citymesh/#water).

<img src="docs/assets/road.svg" width="100%" alt="">

## 🧩 The problem

City sensors sit in harsh places: under parked cars, inside pipes, next to roadworks. They fail all the time, and an ordinary sensor network reacts badly when they do:

| What goes wrong | What people see |
|---|---|
| A sensor's usual radio route breaks | Reports are lost until the network notices, which can take several missed heartbeats |
| A trench cuts a group of sensors at once | A leak right next to the trench goes unreported |
| A parking sensor goes silent | The sign keeps showing its last reading, so a full bay is advertised as **free** |

CityMesh's answer is to plan for failure before it happens, recover in seconds when it does, and **never show a guess as a fact**.

<img src="docs/assets/road.svg" width="100%" alt="">

## 🅿️ StreetMesh · Parking

> Owned by **Priyanshu Sharan** · [open StreetMesh ↗](https://priyanshusharan-cmd.github.io/citymesh/#street)

Three New York-style streets (1st, 2nd and 3rd St, crossed by 1st and 2nd Ave) with an in-road sensor under every bay. Each sensor reports hop by hop to a lamp-post gateway, and the gateway updates the street's sign.

<a href="https://priyanshusharan-cmd.github.io/citymesh/#street"><img src="docs/assets/street.svg" width="100%" alt="A taxi parks and the bay sensor reports the change, hop by hop, to the parking sign"></a>

### The route and its backup

Click any bay in **Network** view. You'll see its **Route** (the hops its report takes right now) and its **Backup**, a second path worked out in advance on another street. When a hop fails, the sensor switches to the backup immediately instead of searching.

<img src="docs/assets/network.svg" width="100%" alt="Network view: sensor 3N10 fails and the report from 3N06 switches to its backup along the other kerb to gateway GW2">

### The 30-second rule

A wrong "free" sends a driver to a full bay, so StreetMesh never keeps a stale one. If a free bay goes 30 seconds without a report, its sign switches to **Unknown**. An ordinary sign keeps saying **Available**.

<img src="docs/assets/sign.svg" width="100%" alt="A sensor goes silent; after 30 seconds the StreetMesh sign shows Unknown while an ordinary sign still says Available">

### What the three stats mean

| Stat | What it measures | StreetMesh's goal |
|---|---|---|
| **Accuracy** | Share of signs that match the street right now (Unknown counts as wrong) | As high as possible, without guessing |
| **False free** | Bays occupied for over 30 s while the sign still says free | **Always 0** |
| **On time** | Bay changes that reached the sign within 30 s | Stay high when sensors break |

Every card also shows **Basic reroute**: the same street, cars and failures, run at the same time on an ordinary mesh that only reroutes after a route breaks. The comparison is always like for like.

<details>
<summary><b>Things to try in StreetMesh</b></summary>
<br>

1. Drag the clock to **19:30** for the evening rush, when about 9 in 10 bays are wanted.
2. Open **Chaos → Break node** and click a few sensors under **empty** bays.
3. Select one of those bays and press **Send a car**. Within 30 s, StreetMesh shows **Unknown**; Basic reroute's **False free** starts climbing.
4. Press **Chaos → District experiment → Play the district incident** for a scripted roadwork and cable-cut story (about 95 s).
5. Press **Repair node → All** to bring everything back.

</details>

<img src="docs/assets/road.svg" width="100%" alt="">

## 💧 HydraMesh · Water

> Owned by **Abdul Khadar D Jamadar** · [open HydraMesh ↗](https://priyanshusharan-cmd.github.io/citymesh/#water)

120 pressure sensors along the water mains of one district report to two gateways. When roadwork cuts the network, HydraMesh reroutes around the trench, and when sensors are cut off completely it still locates the leak from pressure drops measured elsewhere.

<a href="https://priyanshusharan-cmd.github.io/citymesh/#water"><img src="docs/assets/hydra.svg" width="100%" alt="Pipes view: a trench cuts five sensors, the backup route takes over, and pressure readings locate the leak at S036"></a>

### One incident, four steps

<img src="docs/assets/timeline.svg" width="100%" alt="Incident timeline: Healthy, Trench (backup in 0.6 s), Isolation (leak found at S036 in 1.9 s), Repair">

<details>
<summary><b>Things to try in HydraMesh</b></summary>
<br>

1. Switch the view between **Radio** and **Pipes**.
2. Step through the incident timeline: **Healthy → Trench → Isolation → Repair**.
3. Open **Chaos** and use **Break node** or **Leak here** on any sensor, then **Repair node → All**.
4. Open **Recent events** to read what the network did, step by step.
5. Use **Stats** to compare routing strategies on the same incident.

</details>

<img src="docs/assets/road.svg" width="100%" alt="">

## 🛠️ How it heals

Both services run on the same routing engine. It follows five rules:

<img src="docs/assets/steps.svg" width="100%" alt="Five steps: plan a backup, dodge roadwork, switch fast, hold and retry, never guess free">

| # | Rule | Detail |
|---|---|---|
| 1 | **Plan a backup** | Every sensor keeps a second path to a gateway, chosen to share as few hops as possible with the first, ideally on another street. |
| 2 | **Dodge roadwork** | Posted roadwork permits move routes off the affected sensors *before* digging starts. |
| 3 | **Switch fast** | After three failed attempts to reach the next hop, the sensor switches to its stored backup. No search, no wait. |
| 4 | **Hold and retry** | A sensor with no path queues its report and retries every 5 seconds instead of dropping it. |
| 5 | **Never guess free** | Stale data is shown as **Unknown**. HydraMesh infers leaks from pressure drops elsewhere; it never reads the hidden truth. |

<img src="docs/assets/recovery.svg" width="100%" alt="Before and after a failure: reports bypass the failed relay along the next street to the same gateway">

<img src="docs/assets/road.svg" width="100%" alt="">

## 🌆 Citywide stress test

The **District experiment** knocks out a growing share of the whole city's radio mesh (527 parking sensors plus pole relays and uplink masts) and measures how many sensors can still get a message out.

<img src="docs/assets/curve.svg" width="100%" alt="Chart: with healing, 80% of sensors are still heard at 20% failure and 41% at 50%; with fixed routes, 49% and 11%">

| Nodes knocked out | 0% | 10% | 20% | 30% | 40% | 50% |
|---|---|---|---|---|---|---|
| **With healing** | 100% | 90% | **80%** | 70% | 59% | **41%** |
| Fixed routes | 100% | 72% | **49%** | 34% | 20% | **11%** |

<sub>Values read from the app's own measurement (`ui/src/street/backbone.ts`), not drawn by hand.</sub>

<img src="docs/assets/road.svg" width="100%" alt="">

## 📊 Results

These results come from simulated incidents. Each routing strategy faces the same sequence of events for a given seed.

| Scenario | Failure | CityMesh | Ordinary mesh |
|---|---|---|---|
| StreetMesh · Rush hour | 11 sensors fail at 19:30 | **0** full bays shown as free | up to **13** |
| HydraMesh · Trench | Roadwork cuts five sensors | Backup route in **0.6 s** | waits for missed heartbeats |
| HydraMesh · Isolation | 12 sensors lose both gateways | Leak located at **S036 in 1.9 s** | leak goes unreported |
| Leak reports | Same incident, same seed | **100%** on time | **0%** on time |
| Citywide | 20% of all nodes down | **80%** of sensors heard | **49%** with fixed routes |

> **Honesty rules.** Everything is simulated; there is no real hardware yet. Every number comes from a run, misses are counted, and the leak finder never reads the true leak position. Exact figures vary with the seed and time of day; the pattern does not.

<img src="docs/assets/road.svg" width="100%" alt="">

## 🧱 Architecture

<img src="docs/assets/architecture.svg" width="100%" alt="Parking and water models feed one routing and recovery engine, which sends events to the 3D interface">

```mermaid
flowchart LR
  subgraph Scenarios
    S[StreetMesh<br/>bays, cars, signs]
    W[HydraMesh<br/>pipes, pressure, leaks]
  end
  S --> C
  W --> C
  C[Shared mesh core<br/>links · backup paths · retries] --> E[Events and metrics]
  E --> UI[React + Three.js<br/>3D control room]
```

| Layer | Where | What it does |
|---|---|---|
| Shared core | [`ui/sim/core/`](ui/sim/core/) | Radio links, backup paths, routing strategies, store-and-forward |
| Parking model | [`ui/sim/street/`](ui/sim/street/) | Cars, bay occupancy, sensor reports, sign estimates |
| Water model | [`ui/sim/water/`](ui/sim/water/) | Pipe pressure, leaks, leak inference |
| Interface | [`ui/src/`](ui/src/) | Scenario switch, controls, 3D city and pipes |
| Tests | [`ui/tests/`](ui/tests/) | Routing, recovery and reporting checks |

The simulation runs entirely in the browser, with no server, cloud service or external API.

<img src="docs/assets/road.svg" width="100%" alt="">

## 📸 Screenshots

<img src="docs/assets/street-day-network.jpg" alt="StreetMesh network view in daylight, showing links between parking sensors" width="100%">

| Daytime city | A bay's route and backup |
|---|---|
| <img src="docs/assets/street-day-normal.jpg" alt="StreetMesh city view in daylight"> | <img src="docs/assets/street-day-details.jpg" alt="Bay details with route and backup path"> |
| **Fault tools: 30% of the city knocked out** | **The whole city from above** |
| <img src="docs/assets/street-day-chaos.jpg" alt="Chaos tools with the citywide failure chart"> | <img src="docs/assets/street-day-aerial.jpg" alt="Aerial view of the city"> |
| **During a cable cut** | **HydraMesh pipes view** |
| <img src="docs/assets/street-day-incident.jpg" alt="StreetMesh during the district incident"> | <img src="docs/assets/water-pipes.jpg" alt="HydraMesh pipes view during the trench"> |
| **Evening rush** | **HydraMesh control room** |
| <img src="docs/assets/street-normal.jpg" alt="StreetMesh at 19:30"> | <img src="docs/assets/water-normal.jpg" alt="HydraMesh control room, network healthy"> |

<img src="docs/assets/road.svg" width="100%" alt="">

## 🚀 Quick start

Install **Node.js 24** and use a desktop browser with WebGL.

```bash
git clone https://github.com/priyanshusharan-cmd/citymesh.git
cd citymesh/ui
npm ci
npm run dev
```

Open the local URL printed in the terminal. For an offline copy, run `npm run build` and open `ui/dist/index.html`.

<details>
<summary><b>Moving around the map</b></summary>
<br>

| Action | Mouse / trackpad | Keyboard |
|---|---|---|
| Move | Drag | W A S D |
| Zoom | Scroll or pinch | |
| Turn and tilt | Shift-drag or two-finger swipe | Q / E |
| Inspect | Click a bay, car or sensor | |

The full guide to every control, stat and panel is in the **[user manual](docs/USER_MANUAL.md)**.

</details>

<details>
<summary><b>Run the checks</b> (from <code>ui/</code>)</summary>
<br>

```bash
npm test        # unit tests: routing, recovery, reporting
npm run build   # type-check and production build
npm run lint    # formatting and lint
npm run verify  # headless browser checks of both screens
```

Every push to `main` that touches `ui/` is tested, built and published by the [CityMesh workflow](https://github.com/priyanshusharan-cmd/citymesh/actions/workflows/citymesh.yml).

</details>

<img src="docs/assets/road.svg" width="100%" alt="">

## 🔭 What's next

- **Real radios.** Test the routing on real low-power radios in a parking lot.
- **Learning from history.** HydraMesh already exports run data (JSON) and event logs (CSV). Logged over months, these could train a model that predicts outage-prone areas and picks better routes. *Not trained yet.*
- **More services.** Streetlights and air-quality sensors could run on the same core.

## 📚 Documentation

| | |
|---|---|
| [**User manual**](docs/USER_MANUAL.md) | Every control in StreetMesh and HydraMesh |
| [**Privacy policy**](docs/PRIVACY_POLICY.md) | What is stored, where it goes and how to delete it |
| [**Terms and conditions**](docs/TERMS_AND_CONDITIONS.md) | The rules, in plain words |

## 👥 Team Semantic Error

<table>
  <tr>
    <td align="center" width="50%">
      <a href="https://github.com/priyanshusharan-cmd"><img src="https://github.com/priyanshusharan-cmd.png" width="88" alt=""><br><b>Priyanshu Sharan</b></a><br>
      Team lead · 3rd year CSE<br>
      <sub>StreetMesh, 3D city and citywide failure tests</sub>
    </td>
    <td align="center" width="50%">
      <a href="https://github.com/Arsh1255"><img src="https://github.com/Arsh1255.png" width="88" alt=""><br><b>Abdul Khadar D Jamadar</b></a><br>
      3rd year CSE<br>
      <sub>HydraMesh, leak location and shared routing engine</sub>
    </td>
  </tr>
</table>

<p align="center">
  <b>BMS College of Engineering, Bangalore</b> · Hacker Town 2026 · Track 1 · PS 3: The Self-Healing Mesh<br>
  <sub><a href="LICENSE">MIT License</a></sub>
</p>

<img src="docs/assets/road.svg" width="100%" alt="">
