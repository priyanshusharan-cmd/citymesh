# HydraMesh: the city that refuses to go silent

**Final plan · Team Semantic Error · Hacker Town 2026 · Track 1, PS 3: The Self-Healing Mesh**

---

## In 30 seconds

Under a city, a water network and a radio sensor network share the same streets. Dig one trench and you
break both: the pipe cracks, and the relays that would report the crack go dead.

Most teams will heal the radio network and measure how many packets get through. That fails twice:

1. Some cuts cannot be routed around, and the alert from inside them is lost.
2. Dead sensors send nothing, so packet delivery stays high while the city goes blind.

**HydraMesh heals on two maps.** While a radio path exists, it reroutes onto a path that does not share a
street with the broken one. When no radio path exists, it **listens to the water**: sensors outside the dead
zone feel the pressure drop and point to the leak inside it.

**We measure what the city knows, not what the radio delivers:** the share of real leaks the control room
learns about within 5 seconds, as 0–50% of nodes fail.

> Cut a path, it grows another. Cut the radio, the water still talks.

---

## 1. The problem, read properly

> *When nodes in a large wireless mesh start failing, how should the network heal itself, and how would you
> measure how well it keeps working as more nodes fail?*

| What looks hard | What is actually hard |
|---|---|
| Finding a new route when a node dies | **Failures are correlated.** One trench, one flood, one power cut takes out a whole street. A "backup" route along the same street dies with the first one. |
| Keeping packets flowing | **Some cuts can't be crossed.** If a zone loses every path to both gateways, no routing algorithm can help. |
| Measuring delivery ratio | **Delivery ratio hides blindness.** A dead sensor sends nothing, so it never counts as a lost packet. |
| Detecting the leak | **The cause of the leak and the cause of the silence are the same event.** The network fails exactly where it is needed. |

These four lines are our answer to "understanding of the problem and failure cases" (25 marks).

---

## 2. The solution: a ladder of healing

The network climbs one rung at a time and uses each rung only when the one below is not enough.

```mermaid
flowchart TD
    A["Normal<br/>reports every 30 s, leak alerts jump the queue"] -->|"roadwork permit for my street"| B
    A -->|"3 missed hop ACKs"| C
    B["Rung 1 · Pre-heal<br/>move routes off the street before digging starts"] --> A
    C["Rung 2 · Risk-aware spare<br/>switch to a backup that shares no street<br/>and no learned failure zone"] -->|"spare also dead"| D
    D["Rung 3 · Local repair<br/>path-vector rediscovery, no flooding"] -->|"no path for 60 s"| E
    E["Rung 4 · Listen to the water<br/>infer the leak from surviving pressure sensors"] -->|"evidence too weak"| F
    F["Rung 5 · Admit it<br/>mark the zone a blind spot on the map"]
    D -->|"path found"| A
    E -.->|"radio returns: replay 10-min buffer"| A
```

### The three answers the control room can give

Every pipe segment always shows one of three states. **Unknown is never shown as safe.**

| State | Meaning | Shown as |
|---|---|---|
| **Direct** | A sensor reported the leak over the radio | Red, solid |
| **Suspected** | No radio path; pressure evidence from neighbours points here | Amber, with the evidence listed |
| **Insufficient evidence** | Neither radio nor water can tell us | Grey hatched blind spot |

### How "listening to the water" works (kept simple and honest)

```
   radio-silent zone
          ┌──────────────────────┐
 ●───────●│───────○───────!───────○│───────●───────●
-0.1 bar -0.4 bar│  dead   leak?   dead  │-0.3 bar -0.1 bar
          └──────────────────────┘
```

1. A simple pressure model gives the expected pressure at each sensor for this hour of the day.
2. Surviving sensors send an **anomaly report immediately** when the reading drops well below expectation
   (this is what makes the 5-second deadline possible; the 30 s routine report is too slow).
3. For each silent segment, the engine checks whether the drops on **both sides** fit a leak in that segment
   better than they fit "no leak".
4. **False-alarm guard:** if the whole zone dips together and matches the evening demand curve, it is
   demand, not a leak.
5. The result is evidence strength (sensors that agree, size of drop, distance). We show a percentage only
   once we have validated it on held-out runs. **The inference engine never reads the hidden leak location.**
6. Suspected leaks are advice to an engineer. **They never close a valve automatically.**

---

## 3. What makes this original (30 marks)

| Idea | Why few teams will have it |
|---|---|
| **Twin-graph healing** | Heals across a cut that no routing scheme can cross, by using a second physical network as the messenger. |
| **Risk-aware spares** | The backup avoids streets and **learned failure zones** (relays that died together before), not just the next hop. |
| **Pre-healing** | Roadwork permits move traffic off a street *before* the dig. |
| **Blind-spot map** | The system shows where it is blind instead of pretending. |
| **Relay restoration advisor** ⭐ | After 40% of the city fails: *"If you can repair only one relay, repair this one: +18% pipe watched."* We predict, the judge repairs it, and the simulation checks the prediction. |
| **Counterfactual replay** | Replay the exact same incident (same seed) under the baseline and watch where it goes silent. |

The restoration advisor turns a research demo into a tool a municipal maintenance team would actually use.
It is also cheap to build: for each failed relay, revive it in a copy of the state and re-score coverage.

---

## 4. The city scenario (Basavanagudi, Bengaluru)

Ageing water mains under busy streets that are dug up often.

| Parameter | Value |
|---|---|
| Pressure sensors on street-pole relays | 120 |
| Water main modelled | about 6 km |
| Gateways | 2 |
| Street corridors (risk zones) | 5 |
| Routine report | every 30 s |
| Leak alert deadline | 5 s |
| Isolation buffer | 10 min; late replays count as missed |

The grid is a stylised model of the area for simulation. **We never claim to use the real municipal pipe network.**

### Failure cases and how we cope

| What goes wrong | How we detect it | How HydraMesh copes |
|---|---|---|
| Roadwork cuts a corridor and cracks a pipe | Permit feed, or 3+ nodes in one risk zone silent within 60 s | Pre-move routes; zone-diverse spare; leak alert jumps the queue |
| A zone is cut off from both gateways | No fresh route advert for 60 s | Buffer 10 min; infer from pipe neighbours; mark blind spots |
| Evening demand dip looks like a leak | Zone-wide dip matching the daily curve | Not raised; precision and recall reported |
| Both gateways down | No gateway heartbeats | Nodes buffer; dashboard shows total blindness honestly |
| A roadwork permit was wrong | Pre-healed street never fails | Routes return after the permit window; cost reported as extra control bytes |
| Duplicate alerts via two paths | Same alert ID at both gateways | Gateway dedupe |

---

## 5. How we prove it works (the "measure" half)

### Headline metric

**On-time leak awareness** = real leaks the control room knew about within 5 s ÷ all simulated leaks.
Reported split into **direct** and **suspected**, with false alarms reported separately.

### Supporting metrics

| Metric | Why it matters |
|---|---|
| % of pipe length watched | Turns blindness into a map |
| Recovery time | Classic healing speed |
| Control bytes per minute | Proves healing doesn't flood the air |
| Inference precision / recall | Honesty about false alarms |
| Resilience score | Area under the awareness curve, 0–50% failures: one number per strategy |

### The experiment

| Parameter | Values |
|---|---|
| Node failure | 0, 10, 20, 30, 40, 50% |
| Failure types | Random · whole corridor · targeted relays |
| Strategies | Reactive shortest path (AODV-style) · node-disjoint backup · risk-aware routing · full HydraMesh |
| Seeds | 20 per setting |
| Total runs | 6 × 3 × 4 × 20 = **1,440**, matched seeds across strategies |

The sweeps use a fast graph-level mode (same routing and inference code, no packet-by-packet timing) so all
1,440 runs finish in minutes. The packet-level SimPy mode is used for the live demo and for timing numbers.

### Cases where we expect to lose, and will show

- A zone isolated with no surviving pressure sensor next to it: **blind spot**, not a guess.
- Both gateways down.
- Rapid on/off link flapping.

> A system that admits what it cannot see is more believable than one that always wins.

Expected shape (illustration only; the real curves come from the sweep, including any case where we lose):

```mermaid
xychart-beta
    title "Leaks known within 5 s vs nodes failed (corridor failures, illustrative)"
    x-axis "% nodes failed" [0, 10, 20, 30, 40, 50]
    y-axis "Awareness %" 0 --> 100
    line [99, 85, 66, 48, 33, 22]
    line [99, 90, 76, 60, 44, 31]
    line [99, 93, 84, 72, 58, 45]
    line [99, 96, 90, 81, 70, 58]
```
*(bottom to top: reactive shortest path · node-disjoint · risk-aware · full HydraMesh)*

---

## 6. What the judges see

### The signature visual: two networks, one street

The radio mesh floats above the street; the water pipes run below it. A slider **pulls the two layers apart**
in 3D so anyone instantly sees that they share the same streets and fail together.

```
                RADIO NETWORK
           ◉────────◉────────◉
          ╱  ╲       ╲       │
        ◉      ◉──────◉──────◆ Gateway
        │      │      │
  ━━━━━━━━━ STREET SURFACE ━━━━━━━━━━━
        │      │      │
        ●══════●══════●═════════════
                WATER PIPELINE
```

**How we build it cheaply:** two stacked canvases (radio on top, water below) tilted with a CSS 3D
perspective transform. The separation slider moves them apart on the Z axis. This gives the "city model"
look without a 3D engine. A full Three.js city is a stretch goal only.

### Look and feel

| Element | Choice |
|---|---|
| Background | Midnight `#050C15` |
| Healthy radio | Cyan `#42E8FF` |
| Water | Ocean blue `#247BFF` |
| Rerouted path | Aquamarine `#3DE6AD` |
| Suspected leak | Amber `#FFB454` |
| Failure | Coral `#FF535F` |
| Type | Space Grotesk for headings, Manrope for text, IBM Plex Mono for numbers |

### Three screens

```
┌──────────────────────────────────────────────────────────────────┐
│ HydraMesh      Story   Control Room   Research Lab      ● Local  │
├──────────────┬───────────────────────────────────┬───────────────┤
│ Layers       │                                   │ Incident feed │
│ ☑ Radio      │       TWIN VIEW (tilted 3D)       │ Relay lost    │
│ ☑ Water      │                                   │ Route changed │
│ ☐ Risk zones │        ◉────◉────◉                │ Leak suspected│
│ ☐ Blind spots│        │    ╲    │                │               │
│              │        ◉     ◉───◆                │ Evidence      │
│ Break it     │                                   │ 3 sensors     │
│ ▸ Kill node  │                                   │ agree         │
│ ▸ Dig trench │                                   │               │
│ ▸ Fail 0–50% │                                   │ Fix one relay │
│ ▸ Inject leak│                                   │ → R-17 +18%   │
├──────────────┴───────────────────────────────────┴───────────────┤
│ Awareness 94%   Pipe watched 88%   Recovery 1.2 s   Bytes 3.1k/m │
├──────────────────────────────────────────────────────────────────┤
│ ▶  1×   ────────●──────────────────────────────  00:01:45        │
└──────────────────────────────────────────────────────────────────┘
```

1. **Story** (about 60 s, arrow keys to step, skip button). Six scenes, all drawn by the live renderer:
   1. *A connected city*: 120 sensors light up, packets flow to two gateways.
   2. *One trench, two failures*: a dig cracks the pipe and kills relays. "The same trench that breaks the pipe silences the sensor reporting it."
   3. *The illusion of redundancy*: two "different" routes, one shared street, both die.
   4. *The network heals*: a spare through another corridor draws itself; the leak alert beats the 5 s clock.
   5. *The radio is silent, the water is still talking*: a zone goes dark, the pipe layer glows, amber marks the suspected segment.
   6. *Your turn. Break the network.* The story becomes the Control Room with no reload.
2. **Control Room**: break anything (node, trench, %, targeted, gateway, leak, demand spike), inspect any
   node (routes, queue, pressure, ACKs), use the **restoration advisor**, and switch the **arena** between
   strategies on the same seed.
3. **Research Lab**: the 1,440-run results, curves with error bars, direct vs suspected split, precision and
   recall, CSV export.

---

## 7. Architecture

```mermaid
flowchart TB
    subgraph UI["Frontend · React + TypeScript + Vite"]
        S["Story"] --- CR["Control Room"] --- RL["Research Lab"]
        TV["Twin-view renderer<br/>(canvas + CSS 3D)"]
    end
    UI <-->|"WebSocket events · REST commands"| API
    subgraph BE["Backend · Python"]
        API["FastAPI coordinator"]
        RE["Radio engine<br/>SimPy + NetworkX"]
        HE["Hydraulic model<br/>NumPy"]
        RT["Routing<br/>4 strategies"]
        INF["Inference +<br/>blind spots"]
        ADV["Restoration<br/>advisor"]
        LOG["Event log<br/>JSON / CSV"]
        API --> RE & HE
        RE --> RT
        HE --> INF
        RT --> INF
        INF --> ADV
        RE & INF --> LOG
    end
```

| Layer | Choice | Why |
|---|---|---|
| Simulation | Python, SimPy, NetworkX, NumPy | We know Python; graph algorithms are one line each |
| API | FastAPI + WebSocket | Streams events to the UI live |
| Frontend | React, TypeScript, Vite | Full control over animation (Streamlit can't do the twin view) |
| Motion | GSAP for story scenes; plain canvas for the network | Smooth on integrated graphics |
| Charts | Apache ECharts | Error bars and large series out of the box |
| Tests | Pytest for routing and inference | Edge cases: loops, stale routes, duplicates |
| Run | Everything local, offline, one launch script | No internet risk on stage |

We move from the Streamlit dashboard in our Round 1 deck to React. That is the only change from the deck, and
it is a presentation-quality change, not a change of idea.

---

## 8. The 24-hour build

**Rule: the engine must work without the visuals, and the visuals must work on recorded engine output.**
If either side slips, the other is still demoable.

| Hours | Priyanshu (routing, risk zones, inference) | Abdul (pressure, frontend, experiments) | Checkpoint |
|---|---|---|---|
| 0–4 | City graph, radio graph, pipe graph, seeded faults | React shell, recording playback, twin-view canvases | Corridor cut removes edges from both graphs |
| 4–9 | Reactive baseline, node-disjoint, path-vector + hop ACK | Live map from WebSocket, break-it controls | Baseline delivers alerts on screen |
| 9–13 | Risk-aware spares, learned zones, pre-heal | Pressure model, demand curve, leak and decoy injection | HydraMesh beats baseline on one corridor cut |
| 13–17 | Inference, three states, blind spots | Incident feed, node inspector, layer separation slider | One full cut caught by inference, live |
| 17–20 | Restoration advisor, counterfactual replay | Fast sweep runner, 1,440 runs, Research Lab charts | Curves with error bars exist |
| 20–22 | Story scenes driven by engine | Story scenes: GSAP timing, captions | Story plays end to end |
| 22–24 | Freeze, test, rehearse together | Freeze, test, rehearse together | Two clean demo runs |

Both of us must be able to explain and change every part (a competition rule), so each person reviews the
other's code at hours 9, 17 and 22.

### If time runs short, cut in this order

1. Story mode polish (fall back to the Control Room with presenter notes)
2. Counterfactual replay
3. Learned failure zones (fall back to fixed street tags)
4. Node-disjoint baseline (keep reactive and HydraMesh)
5. Restoration advisor

### Must survive

Risk-aware reroute · one full cut caught by pressure inference · the blind-spot map · an honest awareness curve
against the baseline.

---

## 9. The 5-minute judge demo

| Time | What happens |
|---|---|
| 0:00–1:00 | **Story**: connected city → trench → shared-street trap → heal → "the water is still talking" |
| 1:00–1:40 | Control Room: pull the layers apart; dig a corridor; watch the spare route draw in; alert beats 5 s |
| 1:40–2:30 | Second trench isolates a zone. Arena: baseline goes silent, HydraMesh shows amber with evidence |
| 2:30–3:20 | **Hand a judge the mouse**: "Break anything you like." |
| 3:20–4:00 | Restoration advisor: "Fix one relay? This one, +18% pipe watched." Repair it, check prediction |
| 4:00–5:00 | Research Lab: curves across 1,440 runs, where we win, where we lose, and why |

**Closing line**

> We started by asking how a network survives when its devices fail.
> We ended with a bigger question: how does a city know what is happening when its sensors go silent?

---

## 10. What we will not build

Logins, cloud services, real hardware, map APIs, chatbots, fake municipal data, automatic valve control,
unvalidated confidence percentages, or invented benchmark numbers. The simulation is clearly labelled as a
simulation.

---

## 11. Before the hackathon

- [ ] Confirm with the organisers what can be prepared before Round 2 (design and practice prototypes vs code written onsite).
- [ ] Both members rehearse explaining every rung of the healing ladder and the inference rule without notes.
- [ ] Practise the 5-minute demo twice on the laptop we will present on (integrated graphics).
- [x] Agree on one git identity rule for the repo (see note below).
- [x] Contract v1.0 written: [contract/CONTRACT.md](contract/CONTRACT.md). Both read it and agree before the build.

> **Git note:** commits are made as each person's own GitHub account, with no AI co-author lines. Abdul
> commits as Arsh1255 and Priyanshu as priyanshusharan-cmd. Neither of us claims the other's commits.
