# HydraMesh · field guide for the team

## A 30-second explanation

Imagine a crew digging up a Bengaluru street. They crack a water main and disable the radio relays beside it. A backup route might visit different poles along the very same street. We reserve a route through another corridor. If the local sensor loses all radio contact, surviving instruments elsewhere on the pipe can still report pressure drops. We fit those readings to candidate leak sites and raise a suspected leak only when the evidence is strong enough. We count failures even when no alert was sent.

**The question to ask the judges** is “If we lose the sensor nearest the leak, how will we even know we missed it?”

## Start here

Open `dist/index.html` in desktop Chrome or use `Start HydraMesh.cmd`. No server or internet connection is required after packaging. The opening plays for 1 minute 52 seconds. Turn on Voice for bundled English narration. Sound effects have a separate switch. Use Presenter mode for a silent, manually controlled pitch. Arrows, chapter marks, scrolling and touch swipes navigate the story. The book opens a clickable transcript. Escape leaves the story. The logo reopens it.

The separate `share/index.html` contains the recorded judge run, charts, transcript, camera and comparisons. It has no simulation worker. The MP4 is a narrated backup. There is no live website deployment in the repository.

## Five minutes with the judges

1. **Show the street.** Start in Presenter mode. Jump to The trench and Shared risk. The red hatch marks the five relay sites along Garden corridor. Both ordinary routes from S036 cross the damaged area.
2. **Prove a route can recover.** Enter the Control Room. Click Trench on the bottom timeline and open Algorithm Arena. Switch from Disjoint to HydraMesh. In the fixed seed 42 model the ordinary route took 6.208 s. The reserved detour took 1.218 s. Five seconds is the scenario target. Neither timing is a measured city response.
3. **Prove a route cannot always recover.** Click Isolation. With HydraMesh selected, open Investigation. S036 is alive but has no route. Nearby readings still reach gateways. The best candidate is S036 at 1.885 s. Open the simulation truth disclosure after explaining the inference. At Repair the queued report arrives late. It cannot change a missed deadline.
4. **Give the judge control.** Return to Healthy. Use Break on a glowing relay. The camera follows the change and the caption reports the resulting events. Use Leak on a sensor, Repair on a failed relay, or Undo to move back. Inspect returns to ordinary selection. The compass resets the camera. Drag to orbit and use the wheel to zoom. Changing an earlier frame replaces the later branch.
5. **Try a hard case.** In Failure Studio click Cut gateways. Coverage falls to zero. Trigger a leak and observe the lack of evidence. Restoration evaluates each failed device. Restore one gateway and check the coverage change. Use the circular reset at the timeline's right end to recover the recorded scenario.
6. **Show the evidence.** Research Lab filters the recorded results by failure pattern, metric and loss fraction. In the live edition select a seed row to rebuild that case in the Arena. The starting data uses 20 seeds. Setting the count to 2 runs a faster 144-case demonstration. Export CSV or JSON before reloading if you need to keep results.

### Extra experiments

- Choose Twin Graph and slide the two layers apart. Cyan links are radio paths. Blue lines are pipes. A reserved route is amber. Red identifies failed sites. In the Blind layer magenta marks an unwatched site. A failed site may still be watched through neighbours.
- Select a sensor, choose a street and post a permit before cutting it. Compare the pre-heal event with Reactive. Cut, restore and repeat a zone to see co-failure history build up. Learning affects subsequent reserves.
- In Failure Studio drag a rectangle in Draw outage region mode, fade a relay, introduce a demand dip or advance ten minutes to expire disconnected alerts. Use Restore all to clear cuts, fades and permits. Starting a new seed clears that run's history.
- Click a received pressure reading to focus its sensor. Download the event log to examine timestamps at full precision. A dash means the metric has no applicable observations.

## Explain the implementation

**One source of truth.** Each action runs through the same deterministic TypeScript simulation in four modes. A Web Worker does the calculations away from the interface. A run holds a seed, strategy and ordered frames. Frames contain actions, state, events and cumulative trials. The browser can scrub them instantly. The introductory story always uses a checked recording, so opening it does not overwrite a live experiment.

**Two graphs.** The 120 sensors occupy five synthetic corridors of 24 sites. Internal ID 35 is shown as S036 because display IDs start at one. The two extra radio nodes are gateways. Wireless links include longer and diagonal edges. Pipe links follow corridors with selected cross-connections. Breadth-first search from each pipe site gives distances used by the pressure model. The geometry is an illustrative district, not a GIS survey.

**Repair.** A multi-source breadth-first flood from both gateways constructs shortest hop vectors. Reactive discovers a new route when a vector breaks. Disjoint excludes the original internal relays from a weighted search. Diverse also charges five extra units for each relay on a shared street. Full HydraMesh adds eight for repeated co-failure groups that overlap the primary. These are scenario weights. Repeated incidents sharing at least three devices identify groups. A permit triggers a second flood avoiding marked devices where feasible. A fault uses the already stored spare if it survives. Each route ends at one gateway.

**Radio timing.** A normal attempt takes 74 ms. The model allows three attempts with a 120 ms failed-ACK penalty, 4.5% default loss or 74% on degraded links. Each sender has a busy-until time. An emergency report starts before routine telemetry. An unavailable path incurs a modelled 580 ms timeout, or a fresh discovery costs 3.4 s plus 310 ms per replacement hop. Three missed two-second heartbeats age out old vectors. These assumptions affect comparisons. A different discovery timer can change the winner.

**Water evidence.** The nominal pressure is 3.2 bar. A simulated local drop decays exponentially with pipe hop distance, with seeded noise and a common demand term. A critical reading below 2.5 bar triggers a direct alert. Surviving sites send anomalies without waiting for the 30-second periodic report. If no direct alert arrives, HydraMesh scores all candidate sites using squared differences between predicted and received pressure changes. The estimator receives the graph and delivered readings only. It needs four readings, at least three significant drops and enough separation between the best two candidates. It collects evidence for at least 1.8 s and charges 85 ms for inference. A uniform drop is treated as a demand change. Ambiguity can leave an event unknown. The residual is a fit error in bar², never a confidence percentage.

**How we score it.** An on-time hit requires the correct site and a delay of at most five seconds. Divide hits by all injected leaks, including those at dead sensors. The dashboard also shows direct and inferred hits, incorrect alerts, valid inference precision and recall, estimated control bytes and data transmission attempts. Recovery measures the slowest repaired route among broken routes that recovered. Disconnected sites are captured separately by coverage. Watched coverage counts sites connected directly or within one pipe edge of a connected sensor. It is a proxy, not a promise of detection. The restoration advisor recomputes this exact count with each failed device individually restored.

**Experiment design.** Six loss levels from 0 to 50 percent × three failure patterns × four strategies × twenty seeds give 1,440 runs. Each includes a trench and a demand-only control. Scattered failures use seeded random order, corridor failures use consecutive street groups, and targeted failures prioritise gateway neighbours and high degree. At 50% loss, the recorded 60 runs per strategy yielded 15 on-time detections for Reactive, 17 for Disjoint, 16 for Diverse and 23 for HydraMesh. The lab displays sample standard deviation and an approximate normal interval over independent seed means. Precision and recall omit undefined cases. Run-level averages can differ from pooling every detection.

**Limits to explain honestly.** Graph convergence and timeouts are abstracted. The simulator can inspect the topology for route search and whole-path availability. It is not a deployment of a distributed radio standard. Actions usually span ten simulated seconds. Link activity is an illustration of the event state, not a packet capture. The pressure approximation models one leak per action, without flow conservation, valve dynamics or calibrated field data. Repeated telemetry rounds during large time jumps use estimated counts. Advisor rankings do not include cost or travel time. The live session is in memory and reload resets it. Use exports for evidence.

## File map

| File | Responsibility |
|---|---|
| `README.md` | How to install, run and package. |
| `PLAN.md` | Short handoff and constraints for another agent. |
| `progress.md` | Chronological milestones, fixes and checks. |
| `user.md` | This explanation and presentation guide. |
| `LICENSE` | Original repository license. |
| `THIRD_PARTY.txt` | Licenses and notices for the bundled libraries and fonts. |
| `.gitignore` | Excludes generated builds, media, installed dependencies and temporary captures. |
| `package.json` and `package-lock.json` | Commands, libraries and locked dependency tree. |
| `tsconfig.json` | Strict TypeScript checks. |
| `vite.config.ts` | Produces portable HTML and substitutes a worker-free module for the public build. |
| `index.html` | Browser entry point before bundling. |
| `Start HydraMesh.cmd` | Opens the prepared offline build on Windows. |
| `sim/model.ts` | Data types, seeded random function, topology, failure patterns and judge actions. |
| `sim/routing.ts` | Route floods, spare search, hop delivery, coverage and repair ranking. |
| `sim/pressure.ts` | Forward pressure model and separate candidate estimator. |
| `sim/engine.ts` | Applies each action, prioritizes traffic, buffers and replays reports, records events and scores trials. |
| `sim/research.ts` | Builds the matched experiment matrix. |
| `recordings/judge.json` | Generated traces and benchmark rows for the story and lab. Never hand-edit results. |
| `src/main.tsx` | Application state, panel controls, branching timeline and worker requests. |
| `src/worker.ts` | Background simulation, restoration and sweeping in the judging build. |
| `src/replay-only.ts` | Build-time replacement for the worker in the companion. |
| `src/env.d.ts` | Type declaration for the build mode flag. |
| `src/data.ts` | Reads recordings, formats values and downloads CSV or JSON. |
| `src/City.tsx` | Shared Three.js camera, layered projections, node picking, network drawing and fallback. |
| `src/district.ts` | Instanced buildings, rooftop details, trees, lights and streets. |
| `src/effects.ts` | Shader effects for the work zone and pressure evidence. |
| `src/Live.tsx` | Direct map tools and interruptible event callouts. |
| `src/Lab.tsx` | Interactive SVG curves, summaries, seed controls and exports. |
| `src/Story.tsx` | Chapter playback, captions, transcript and presenter navigation. |
| `src/chapters.json` | Nine chapter titles, narration lines and timings. |
| `src/sound.ts` | Narration playback and synthesized cue envelopes. |
| `src/narration/0.mp3` through `8.mp3` | Local English voice files in chapter order. |
| `src/style.css`, `src/live.css`, `src/story.css` | Base workspace, map interactions and cinematic layouts respectively. |
| `scripts/run.ts` | Headless demonstration for a chosen seed. |
| `scripts/record.ts` | Generates the judge archive from the engine. |
| `scripts/narrate.ps1` | Recreates MP3s from the script with Microsoft Zira Desktop and FFmpeg on Windows. |
| `scripts/film.mjs` | Captures the built story in Chrome and aligns the narration with FFmpeg. |
| `scripts/bundle-check.mjs` | Checks embedded audio and simulator exclusion. |
| `scripts/smoke.mjs` | Opens both HTML files offline, exercises the worker and saves screenshots. |
| `scripts/verify.mjs` | Tests chapter controls, a sweep, experiment replay, repair and mobile restrictions. |
| `scripts/interaction.mjs` | Tests actual map clicks, undo, leak injection, drawing and restoration. |
| `tests/engine.test.ts` | Graph and simulation invariants, failure cases and experiment shape. |
| `tests/recordings.test.ts` | Checks every recorded result, replay deduplication and stability under future actions. |

## Make a change during judging

For a small, explainable experiment, change the shared-corridor penalty in `sim/routing.ts`. Run `npm run sim -- 42` and observe the backup paths. Use `npm run record` to regenerate results if keeping the change, then run `npm test`, `npm run build` and `npm run verify`. The archive regression test intentionally detects stale recordings. If a change affects the story, review its wording and regenerate the audio before presenting.

The team should explain that Codex assisted with implementation, testing, visuals and documentation. Both members should rehearse changing the route weights and explaining the measured trade-off. Check the onsite Round 2 problem and rules before using prepared material.
