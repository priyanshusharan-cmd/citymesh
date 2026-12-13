<img src="docs/assets/mesh.svg" width="100%" alt="CityMesh. Cars pass above a sensor network that reroutes around a failure.">

<p align="center">
  <strong><a href="https://priyanshusharan-cmd.github.io/hackertown-2026/">Launch CityMesh ↗</a></strong> ·
  <a href="#demo">Watch the demo</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#results">Results</a> ·
  <a href="docs/USER_MANUAL.md">User manual</a>
</p>

**CityMesh** is a browser-based 3D simulator for urban sensor networks. Break a connection, trace the backup route and see how the outage affects people using the service. The first two simulations cover parking and water supply.

## Demo

The two-minute walkthrough follows a parking outage at rush hour and a water leak during roadwork.

https://github.com/user-attachments/assets/c1d67173-23bd-4739-854c-f26699f61311

## Explore the simulations

### [StreetMesh](https://priyanshusharan-cmd.github.io/hackertown-2026/#street) · Parking

A parked car can weaken the radio signal from the sensor beneath it. Select a bay in **Network** view to trace its route to a gateway. Use **Chaos** to break the sensor. If a free reading goes more than 30 seconds without an update, the sign marks the bay **Unknown**.

<a href="https://priyanshusharan-cmd.github.io/hackertown-2026/#street"><img src="docs/assets/street.svg" width="100%" alt="A taxi parks and the bay sensor reports the change to the parking sign"></a>

### [HydraMesh](https://priyanshusharan-cmd.github.io/hackertown-2026/#water) · Water

A trench can break a pipe and cut off the sensors closest to the leak. Choose **Isolation** to disconnect 12 sensors, then open **Recent events** to see how pressure readings from the rest of the network help locate the leak.

<a href="https://priyanshusharan-cmd.github.io/hackertown-2026/#water"><img src="docs/assets/hydra.svg" width="100%" alt="A trench interrupts the network and pressure readings help locate the leak"></a>

<details>
<summary><b>More screenshots</b></summary>
<br>

<img src="docs/assets/street-day-network.jpg" alt="StreetMesh network view showing links between parking sensors along each street" width="100%">

| Daytime city | A bay's details: route and backup |
|---|---|
| <img src="docs/assets/street-day-normal.jpg" alt="StreetMesh city view in daylight"> | <img src="docs/assets/street-day-details.jpg" alt="Bay details with route and backup path"> |
| **Fault tools: 30% of the city knocked out** | **The whole city from above** |
| <img src="docs/assets/street-day-chaos.jpg" alt="Chaos tools with the citywide failure chart"> | <img src="docs/assets/street-day-aerial.jpg" alt="Aerial view of the city"> |
| **During a cable cut** | **HydraMesh pipes view: trench and leak** |
| <img src="docs/assets/street-day-incident.jpg" alt="StreetMesh during the district incident"> | <img src="docs/assets/water-pipes.jpg" alt="HydraMesh pipes view during the trench"> |
| **Evening rush** | **HydraMesh, network healthy** |
| <img src="docs/assets/street-normal.jpg" alt="StreetMesh at 19:30"> | <img src="docs/assets/water-normal.jpg" alt="HydraMesh control room"> |

</details>

## Architecture

<img src="docs/assets/architecture.svg" width="100%" alt="Parking and water models use the same routing and recovery logic. React and Three.js display the results.">

Each scenario supplies its own sensor readings and failures. The shared TypeScript engine tracks delivery across the mesh. The map shows the selected route, while the event log records what reached the gateway.

## Quick start

Install **Node.js 24** and use a desktop browser with WebGL support.

```bash
git clone https://github.com/priyanshusharan-cmd/hackertown-2026.git
cd hackertown-2026/ui
npm ci
npm run dev
```

Open the local URL printed in the terminal. Switch between **StreetMesh** and **HydraMesh** at the top of the map.

For an offline copy, run `npm run build` from `ui/` and open `ui/dist/index.html` in your browser. The [user manual](docs/USER_MANUAL.md) covers the controls, metrics and demo script.

## How the network recovers

<img src="docs/assets/recovery.svg" width="100%" alt="A failed relay redirects reports along the next street to the same gateway.">

The circles are sensors. The square is the gateway. Follow the teal line to see how reports bypass the failed relay.

1. **Prepare a backup.** Sensors relay readings to a gateway and look for a second route along another street. Scheduled roadwork lets them switch before digging begins.
2. **Reroute on failure.** After three failed attempts to reach the next sensor, a node switches to its backup if one is available.
3. **Retry during isolation.** A disconnected sensor queues readings and retries every five seconds. Meanwhile, StreetMesh expires stale reports and HydraMesh checks pressure changes elsewhere.

## Results

These results come from simulated incidents. Each routing strategy faces the same sequence of events for a given seed.

| Scenario | Failure | Observed result |
| --- | --- | --- |
| StreetMesh · Rush hour | 11 sensors fail at 19:30 | **0** occupied bays still advertised as free after 30 seconds, compared with up to 13 under basic rerouting |
| HydraMesh · Trench | Roadwork cuts five sensors | The network switches to a backup route in **0.6 seconds** |
| HydraMesh · Isolation | 12 sensors lose contact with both gateways | Pressure readings locate the leak at **S036 in 1.9 seconds** |

## Developer guide

The [CityMesh deployment](https://github.com/priyanshusharan-cmd/hackertown-2026/actions/workflows/citymesh.yml) tests and builds changes to `ui/` on `main`, then publishes `ui/dist`. The hosted version runs the simulation in your browser.

| Directory | Contents |
| --- | --- |
| [Shared routing](ui/sim/core/) | Radio links, backup paths and routing strategies |
| [Parking](ui/sim/street/) | Bay occupancy, sensor reports and sign accuracy |
| [Water](ui/sim/water/) | Pipe pressure, leaks and fault detection |
| [Interface](ui/src/) | Scenario controls and 3D maps |
| [Tests](ui/tests/) | Routing, recovery and reporting checks |

<details>
<summary>Run the checks from <code>ui/</code></summary>

```bash
npm test
npm run build
npm run lint
npm run verify
```

</details>

## Team Semantic Error

| Contributor | Focus |
| --- | --- |
| [Priyanshu Sharan](https://github.com/priyanshusharan-cmd) · Team lead | StreetMesh, 3D city and citywide failure tests |
| [Abdul Khadar D Jamadar](https://github.com/Arsh1255) | HydraMesh, leak location and shared routing engine |

BMS College of Engineering · Hacker Town 2026 · Track 1 · PS 3 · [MIT License](LICENSE)
