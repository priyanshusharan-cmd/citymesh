

https://github.com/user-attachments/assets/c1d67173-23bd-4739-854c-f26699f61311

<div align="center">

<img src="docs/assets/street.svg" alt="City Mesh: a taxi parks, its bay sensor reports hop by hop to the lamp-post gateway, and the sign updates" width="100%">

<br>

![Track 1](https://img.shields.io/badge/Track-1-42e8ff?style=for-the-badge&labelColor=050c15)
![PS 3](https://img.shields.io/badge/PS%203-The%20Self--Healing%20Mesh-3de6ad?style=for-the-badge&labelColor=050c15)
![Offline](https://img.shields.io/badge/Runs-fully%20offline-ffb454?style=for-the-badge&labelColor=050c15)
![Tests](https://img.shields.io/badge/tests-23%20passing-3de6ad?style=for-the-badge&labelColor=050c15)

**[Watch the demo](#-demo)** · **[User manual](docs/USER_MANUAL.md)** · **[Run it](#-run-it-in-2-minutes)** · **[How it works](#-how-it-heals)** · **[Results](#-results)**

</div>

---

## 🎬 Demo

<!--
  Drag and drop the demo video file onto this line in GitHub's web editor.
  GitHub uploads it and pastes a link here; it plays inline on the README.
-->

> **🎥 Demo video goes here.** Two minutes: a road dig cuts the water network, the leak is still found; a cable cut
> hits the parking network at rush hour, and the signs never send a driver to a full bay.

---

## 🌆 The idea in 30 seconds

Under a city, the water pipes and the radio sensors that watch them share the same streets. Dig one trench and you
break both: the pipe cracks, and the sensors that would report the crack go silent. The same happens to parking
sensors when a cable is cut, and a parked car sitting right on top of a sensor weakens its radio.

Most networks find a new path only **after** something fails, keep no backup, and measure "messages delivered",
which looks fine even while whole streets have gone dark.

**City Mesh heals itself, and it never pretends.** Every sensor keeps a backup path **on a different street**. When
there is no path left, the water network still finds the leak from pressure changes elsewhere in the pipes, and the
parking signs say **Unknown** instead of promising a bay that is not there.

> *Cut a path, it grows another. Cut the radio, the water still talks.*

---

## 🏙️ Two city services, one network

<table>
<tr>
<td width="50%" valign="top">

### 💧 HydraMesh · water pipes
**Basavanagudi, Bengaluru** · 120 pressure sensors · 2 gateways

Finds leaks even when the sensors next to them are cut off, by reading the pressure drop through the rest of the
pipe network.

<img src="docs/assets/water-isolation-events.jpg" alt="HydraMesh: 12 sensors cut off, the leak is still located at S036 in 1.9 seconds" width="100%">
<sub>12 sensors cut off: the leak is still located at S036 in 1.9 s.</sub>

</td>
<td width="50%" valign="top">

### 🅿️ StreetMesh · parking
**3 streets, 96 bay sensors** inside a 527-sensor city network

Keeps parking signs honest: a bay is shown free only when a fresh report says so.

<img src="docs/assets/street-day-normal.jpg" alt="StreetMesh at 1 PM: every parking sign matches the street" width="100%">
<sub>1 PM: every sign matches the street.</sub>

</td>
</tr>
</table>

<details>
<summary><b>More screenshots</b></summary>
<br>

| Daytime city, Network view | A bay's details: route and backup |
|---|---|
| <img src="docs/assets/street-day-network.jpg" alt="StreetMesh network view in daylight"> | <img src="docs/assets/street-day-details.jpg" alt="Bay details with route and backup path"> |
| **Fault tools: 30% of the city knocked out** | **The whole city from above** |
| <img src="docs/assets/street-day-chaos.jpg" alt="Chaos tools with the citywide failure chart"> | <img src="docs/assets/street-day-aerial.jpg" alt="Aerial view of the city"> |
| **During a cable cut** | **HydraMesh pipes view: trench and leak** |
| <img src="docs/assets/street-day-incident.jpg" alt="StreetMesh during the district incident"> | <img src="docs/assets/water-pipes.jpg" alt="HydraMesh pipes view during the trench"> |
| **Evening rush** | **HydraMesh, network healthy** |
| <img src="docs/assets/street-normal.jpg" alt="StreetMesh at 19:30"> | <img src="docs/assets/water-normal.jpg" alt="HydraMesh control room"> |

</details>

---

## 🛠️ How it heals

<img src="docs/assets/hydra.svg" alt="HydraMesh: a trench cuts sensors, the leak is still reported on a backup path, the area is cut off and the leak is located from pressure drops, then crews repair" width="100%">

| Step | What happens | Why it matters |
|:---:|---|---|
| **1 · Report** | Each reading hops from sensor to sensor to a gateway, and every hop confirms receipt. | Short-range, low-power radios still cover the whole city. |
| **2 · Move early** | When a roadwork permit is posted, routes move off that street **before** digging starts. | The network is ready before anything breaks. |
| **3 · Switch** | After three failed hops, the sensor switches to its stored backup path on **another street**. | A backup on the same street would fail with the main path. |
| **4 · Hold** | With no path at all, the sensor keeps the reading and retries every 5 s. | Readings arrive late instead of being lost. |
| **5 · Never fake it** | Water: locate the leak from pressure drops elsewhere. Parking: after 30 s of silence, show **Unknown**, never **Available**. | A silent sensor is never shown as safe. |

<img src="docs/assets/sign.svg" alt="The 30-second rule: a silent sensor makes the StreetMesh sign say Unknown, while an ordinary sign keeps saying Available" width="100%">

---

## 📊 Results

<img src="docs/assets/results.svg" alt="Leaks reported within 5 s: 100% vs 0%. Full bays shown free: 0 vs up to 13. Sensors heard with 20% failed: 79% vs 50%." width="100%">

| Test | What we did | Result |
|---|---|---|
| Road dig cuts 5 water sensors | Dig starts at 10 s | Switched to the backup path in 0.6 s; leak reported |
| Area of 12 sensors cut off | No path to any gateway | Leak still located from pressure in **1.9 s** |
| Parking at rush hour | 11 sensors broken at 19:30 | **0** full bays shown free (ordinary network: up to 13) |
| Half the city network fails | 50% of all nodes down | 46% of sensors still heard, well above fixed paths |

> **Honest by design.** Every number comes from our own simulation, replaying the same seeded events for each
> routing method. There is no physical hardware yet, and the app says so.

---

## 🧭 Architecture

```mermaid
flowchart LR
    S["📡 Sensors<br/>water pressure · parking bay"] -->|"low-power radio,<br/>hop by hop"| N["🔁 Neighbouring sensors<br/>main + backup path"]
    N --> G["🗼 Gateway<br/>on a lamp post"]
    G -->|reports| E["⚙️ Network engine<br/>routing · backups · leak finding"]
    E --> C["🖥️ 3D control room<br/>signs · live stats · events"]
    F["⚡ Fault tools"] -. "break nodes,<br/>start leaks" .-> N
```

| Layer | Choice | Why |
|---|---|---|
| Devices | Water pressure and parking bay sensors (simulated) | Low power, short range |
| Network | Multi-hop radio mesh with confirmed hops | Repairs itself, no central server |
| Engine | TypeScript simulation in a Web Worker | Seeded, repeatable, runs offline |
| Control room | React 19 + Three.js | The whole city and its network in 3D |
| Fairness | One shared core, four routing methods | Every method sees exactly the same events |

---

## 🚀 Run it in 2 minutes

You need **Node 24** and a desktop browser (Chrome recommended).

```bash
cd ui
npm ci
npm run dev
```

Open the address it prints (for example `http://localhost:5173`). Use **StreetMesh / HydraMesh** at the top to switch
city. For an offline build that opens straight from the file system:

```bash
npm run build      # then open ui/dist/index.html
```

📖 **New to the app? Read the [User manual](docs/USER_MANUAL.md)**: every control, every number, and a two-minute
demo script.

<details>
<summary><b>Checks we run before every push</b></summary>

```bash
npm test        # 23 tests: routing, healing, honest signs
npm run build   # type-check and bundle
npm run lint    # formatting
npm run verify  # headless browser checks of both screens
```

</details>

---

## 🗂️ Repository map

```text
ui/
├── sim/
│   ├── core/      shared mesh routing, backup paths, the four routing methods
│   ├── water/     HydraMesh: pipes, pressure model, leak location
│   └── street/    StreetMesh: bays, cars, signs, the 30-second rule
├── src/
│   ├── shell/     app frame, scenario switch, HydraMesh controls
│   ├── water/     HydraMesh 3D district
│   └── street/    StreetMesh 3D city and controls
└── tests/         23 automated tests
docs/              user manual, images, team handoff
contract/          the agreement between the two halves of the app
```

---

## 👥 Team Semantic Error

<table>
<tr>
<td align="center" width="50%">
<b>Priyanshu Sharan</b><br>
<sub>Team lead · 3rd year, CSE</sub><br><br>
🅿️ <b>StreetMesh</b><br>
<sub>parking network, 3D city, citywide failure test</sub>
</td>
<td align="center" width="50%">
<b>Abdul Khadar D Jamadar</b><br>
<sub>3rd year, CSE</sub><br><br>
💧 <b>HydraMesh</b><br>
<sub>water network, leak location, shared network core</sub>
</td>
</tr>
</table>

<div align="center">

**BMS College of Engineering, Bangalore** · Comminent presents Hacker Town · IEEE Week 2026

<sub>Planning notes: <a href="plan.md">plan.md</a> · <a href="contract/CONTRACT.md">contract</a> · <a href="AGENTS.md">team rules</a></sub>

</div>
