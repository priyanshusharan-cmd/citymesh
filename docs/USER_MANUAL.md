<div align="center">

<img src="assets/street.svg" alt="StreetMesh: a taxi parks and its sensor reports to the gateway" width="100%">

# City Mesh · User manual

**Every control, every number, and a two-minute demo script.**

[Getting started](#1-getting-started) · [Moving around](#2-moving-around-the-map) · [StreetMesh](#3-streetmesh--parking) ·
[HydraMesh](#4-hydramesh--water) · [Demo script](#5-two-minute-demo-script) · [Glossary](#6-glossary) ·
[Troubleshooting](#7-troubleshooting)

</div>

---

## 1. Getting started

| | |
|---|---|
| **You need** | Node 24 and a desktop browser. Chrome works best. |
| **Start it** | `cd ui`, then `npm ci`, then `npm run dev`, and open the address it prints. |
| **Offline copy** | `npm run build`, then open `ui/dist/index.html`. No internet is needed. |
| **Switch city** | Use **StreetMesh** / **HydraMesh** at the top centre of the screen. |

Both screens share one layout, so switching city never moves the controls:

```text
┌───────────────┐ ┌─────────────────┐        [ StreetMesh | HydraMesh ]
│ Controls      │ │ Pop-up panel    │
│  view toggle  │ │ (Chaos, Recent  │
│  timeline     │ │  events or      │                 3D city map
│  ⚡ Chaos      │ │  Details)       │
│  Stats        │ └─────────────────┘
│  Recent events│
└───────────────┘
```

- The **Controls** panel sits at the top left.
- **Pop-ups** (Chaos tools, Recent events, Details) open beside it, level with its top.
- Press **Esc** to close a pop-up.

> Everything you see is a **simulation**. Sensors, radio, traffic and water pressure are modelled in software; no
> physical hardware is involved.

---

## 2. Moving around the map

| Action | Mouse | Trackpad | Keyboard |
|---|---|---|---|
| Move | Drag | Drag | **W A S D** or arrow keys |
| Zoom | Scroll wheel | Pinch | |
| Turn and tilt | Shift-drag or right-drag | Two-finger swipe | **Q** / **E** to turn |
| Select | Click a sensor or bay | Tap | |

The map flies in from above when it loads. In HydraMesh, clicking a sensor glides the camera to it.

---

## 3. StreetMesh · parking

<img src="assets/street-day-normal.jpg" alt="StreetMesh at 1 PM" width="100%">

<img src="assets/sign.svg" alt="The 30-second rule" width="100%">

StreetMesh shows three shopping streets (**1st St, 2nd St, 3rd St**) between two avenues (**1st Ave, 2nd Ave**).
Every parking bay has a sensor in the road, and each street has a sign showing how many bays are available.

### 3.1 The Controls panel

| Control | What it does |
|---|---|
| **City / Network** | *City* shows the street as a driver sees it. *Network* shows the sensors, their radio links and the route each report takes. |
| **▶ / ❚❚** | Starts or pauses the clock (day and night). Cars and the network keep running either way. |
| **1×** | Simulation speed: 1×, 2×, 4×, 8×. |
| **Clock chart** | The curve is how many bays drivers want through the day. Drag the marker to change the time; the evening rush (about 19:30) is the busiest. |
| **⚡ Chaos** | Opens the tools that break and repair the network (below). |
| **Routing strategy** | Which routing method the **big numbers** show. *StreetMesh* is ours. |
| **Recent events** | A live log of what the network did, newest first. |

### 3.2 The three stats

Each card has a big number (the method you picked) and a small grey line underneath: the **same street with the
same cars and the same failures**, run at the same time with an ordinary network called **Basic reroute**. Hover the
**ⓘ** for a reminder. Green means equal or better than the comparison; red means worse.

| Stat | What it means | What good looks like |
|---|---|---|
| **Accuracy** | Share of bays whose sign matches the street right now: free shown free, taken shown taken. *Unknown* counts as wrong. | High. |
| **False free** | Bays taken for more than 30 s that the sign still calls free. This is the worst mistake: it sends a driver to a full bay. | **0**. StreetMesh is built to keep this at zero. |
| **On time** | Share of recent arrivals and departures that reached the sign within 30 s. Shows "–" until enough changes have happened. | High. |

**Routing strategy options**, from simplest to ours:

| Option | Behaviour when a path breaks |
|---|---|
| Basic reroute | Keeps no backup; searches for a new path only after failing. |
| One spare route | Keeps one backup path, which may share the same street. |
| Spare on another street | Keeps a backup path on a different street. |
| **StreetMesh** | All of the above, plus: avoids links weakened by parked cars, moves routes off roadwork early, learns which sensors fail together, and shows *Unknown* after 30 s of silence. |

Switching strategy simply swaps which network is the big number and which is the grey line.

### 3.3 Chaos tools

| Tool | How to use it |
|---|---|
| **Break node** | Select it, then click any sensor or pole on the map to knock it out. |
| **Repair node** | Select it, then click a red (broken) node to bring it back. |
| **All** | Repairs every broken sensor and pole at once, and resets the knockout slider. |
| **District experiment** | Opens the two experiments below. |

**Knock out X% of the city mesh.** Drag the slider to fail that share of all nodes across the whole city (527
sensors plus relay units and uplinks). The big number shows how many sensors can still reach an uplink. The chart
compares **With healing** (routes recalculated around failures, green) against **Fixed routes** (every sensor keeps
its original route, red dashed) from 0% to 50% failure. In the Network view, failed nodes turn red and cut-off
sensors amber.

**Play the district incident.** A scripted story on 1st St, run at whatever time you are on. The panel shows
*Step N of 5 · next in X s*. Press **Stop incident** to end it early.

1. Sets the scene at the current time.
2. A roadwork permit is posted. StreetMesh moves its routes off those sensors before anyone digs.
3. The crew digs and six sensors go dark. After 30 s their bays show *Unknown*.
4. A cable cut takes out five more. Watch basic reroute's **False free** climb while StreetMesh stays at 0.
5. Repairs finish and the signs fill back up.

> 💡 Drag the clock to about **19:30** first: with most bays taken, the difference is much clearer.

### 3.4 Bay details

Click any parking bay (a bay is picked even when a car is parked on it) to open **Details**:

| Field | Meaning |
|---|---|
| Heading | Sensor ID and place, e.g. **3N06** = 3rd St, north side, bay 6. |
| **Occupancy** | The truth on the street: Occupied, Vacant or Closed (roadwork). |
| **Display** | What the sign shows (Available, Occupied or Unknown) and how old its last report is. |
| **Status** | The sensor: Online, Online · weak signal (a car is parked on it), Queued (holding a report until a path opens), No route, Roadwork zone, or Offline. |
| **Route** | The hops its report takes, e.g. `3N06 → 3N05 → GW1`. **GW1** and **GW2** are the lamp-post gateways on 1st Ave and 2nd Ave. |
| **Backup** | A second path kept ready on another street, used at once if the route breaks. |

Buttons: **Break sensor** / **Repair sensor**, **Send a car** (a car drives in and parks in this bay) and
**Car leaves**. *Send a car* reads **Car on its way** when a car has already claimed the bay, or **Bay closed** during
roadwork.

> Why can a vacant bay still show *Occupied*? The sensor saw the car leave, but its report is **Queued** behind a
> broken path. The sign keeps its last report until the new one arrives. A free bay is trusted for only 30 s, while
> an occupied one is trusted longer, because wrongly showing "occupied" is the safe mistake.

---

## 4. HydraMesh · water

<img src="assets/hydra.svg" alt="HydraMesh: trench, backup path, leak inferred, repair" width="100%">

<img src="assets/water-isolation-events.jpg" alt="HydraMesh during the isolation step" width="100%">

HydraMesh shows a water district in Basavanagudi: 120 pressure sensors along the pipes and two gateways, **GW West**
and **GW East**.

### 4.1 The Controls panel

| Control | What it does |
|---|---|
| **Radio / Pipes** | *Radio* shows sensors and radio routes. *Pipes* shows the water network underneath. |
| **Healthy · Trench · Isolation · Repair** | The incident timeline. Click a step to jump to it. New steps appear when you use the Chaos tools. |
| **⚡ Chaos** | Opens the tools below. |
| **Stats** line | *Network online*, or how many nodes are offline. |
| **Alarm button** (amber) | Appears when a leak is detected, e.g. *Inferred · S036 1.885 s*. Click it for the full investigation. |
| **Routing strategy** | Which method the big numbers show; the grey line compares against Basic reroute (or HydraMesh, if you pick Basic reroute). |
| **On time** | Share of leaks the control room learned about within 5 s. |
| **Watched** | Share of the district still covered by a working sensor. |
| **Missed** | Leaks the control room never learned about in time. |
| **Recent events** | Everything the network did so far, newest first. |

### 4.2 Chaos tools

| Tool | How to use it |
|---|---|
| **Break node** | Select it, then click a sensor to knock it out. The network reroutes and a new timeline step appears. |
| **Leak here** | Select it, then click a sensor to start a leak there. |
| **Repair node** | Select it, then click a red sensor to bring it back. |
| **All** | Repairs everything that is broken, fading or under a roadwork permit. |
| **Undo last event** | Steps back one change. |

### 4.3 Sensor details

Click a sensor (with no Chaos tool selected) to open **Details**: choose any sensor from the list, and see its
**Status**, **Pressure**, **Neighbours** (working radio neighbours), **Queued** reports, its **Packet route** to a
gateway, and its **Node history**.

### 4.4 The recorded incident

| Step | What happens | Look for |
|---|---|---|
| **Healthy** | Normal reporting. | Cyan routes to both gateways. |
| **Trench** (10 s) | A road dig cuts five sensors. | Routes switch to backup paths in about 0.6 s; the leak is still reported. |
| **Isolation** (20 s) | Twelve sensors are cut off; the leak site has no path at all. | The leak is still located at **S036** in **1.9 s**, from pressure drops elsewhere. Basic reroute misses it. |
| **Repair** (30 s) | Crews restore the sensors. | Queued reports arrive; the network returns to normal. |

---

## 5. Two-minute demo script

1. **HydraMesh, Healthy.** "120 sensors watch the pipes. Each reading hops sensor to sensor to a gateway."
2. **Click Trench.** "A road dig cuts five sensors. Each one already had a backup path on another street, so the leak is still reported."
3. **Click Isolation, open Recent events.** "Now the leak's own area has no path left. We still locate it from the pressure drop elsewhere in 1.9 s. The ordinary network missed it: On time 100% against 0%."
4. **Switch to StreetMesh and drag the clock to 19:30.** "Same network, now for parking. Every bay has a sensor, and a parked car sits right on top of it."
5. **Chaos → District experiment → Play the district incident.** "Roadwork, then a cable cut. Watch False free: the ordinary network starts promising full bays. Ours stays at zero and says Unknown instead."
6. **Drag the knockout slider to 50%.** "Across the whole city, with half the network down, healing keeps far more sensors heard than fixed routes."

---

## 6. Glossary

| Term | Meaning |
|---|---|
| **Mesh** | Sensors that pass messages through each other instead of each needing its own connection. |
| **Gateway** | The node that collects reports and passes them to the control room or the parking signs. |
| **Hop** | One step from one sensor to the next. |
| **Backup path** | A second route kept ready in advance, on a different street from the main one. |
| **Basic reroute** | The ordinary approach we compare against: no backup, searches only after failing. |
| **Unknown** | What a sign shows when it has not heard from a sensor for 30 s. It is never shown as free. |
| **False free** | A full bay that the sign calls free. |
| **Leak location (inference)** | Finding a leak from the pattern of pressure drops at sensors that can still report. |

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| A blank map | Use desktop Chrome with hardware acceleration on. |
| The numbers show "–" | Nothing has happened yet that the stat can measure. Let it run or start the district incident. |
| The incident seems to do nothing | Watch *Step N of 5 · next in X s* in the panel; each step arrives within about 30 s. |
| "Send a car" is greyed out | The bay is already claimed by a car on its way, or closed for roadwork. |
| The view is lost | Reload the page; the camera flies back in. |

<div align="center">

**[← Back to the README](../README.md)**

</div>
